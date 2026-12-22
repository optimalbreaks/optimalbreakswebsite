import { NextRequest, NextResponse } from 'next/server'
import { getRouteUser } from '@/lib/admin-auth'
import { createServiceSupabase } from '@/lib/supabase-admin'
import { parkineoLang } from '@/lib/parkineo'
import {
  PARKINEO_CONTEST_STATE_FALLBACK,
  PARKINEO_LISTEN_MIN_SECONDS,
  PARKINEO_TRACK_BUCKET,
  durationVerdict,
  parkineoTrackDurationSeconds,
  parkineoTrackExtFromName,
  parkineoTrackExtFromPath,
  parkineoTrackMagicOk,
  parkineoTrackMaxBytes,
  parkineoTrackMessage,
  parkineoTrackPath,
  parkineoTrackPathOwned,
  parkineoTrackSlug,
  parseParkineoRating,
  type ParkineoContestState,
  type ParkineoTrackErrorCode,
  type ParkineoTrackExt,
  type ParkineoTrackLang,
} from '@/lib/parkineo-tracks'
import { loadParkineoContestStateLive, loadParkineoJuryMap, loadParkineoTrackPoints } from '@/lib/parkineo-contest-board'
import { revalidateParkineo } from '@/lib/revalidate-public'
import { MIN_SAVES_TO_UNLOCK, SAVES_GATE_WINDOW_DAYS, savesGateWindowStartIso } from '@/lib/saves-gate'
import { loadOwnGateSaveIds } from '@/lib/artist-self-credit'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MINE_COLUMNS =
  'id, slug, artist_name, title, duration_seconds, status, reject_reason, published_at, cycle, contest_phase, created_at'

function fail(lang: ParkineoTrackLang, code: ParkineoTrackErrorCode, status: number) {
  return NextResponse.json({ error: parkineoTrackMessage(code, lang), code }, { status })
}

async function readContestState(): Promise<ParkineoContestState> {
  try {
    return await loadParkineoContestStateLive()
  } catch {
    return PARKINEO_CONTEST_STATE_FALLBACK
  }
}

async function contestGate(
  svc: ReturnType<typeof createServiceSupabase>,
  userId: string,
  lang: ParkineoTrackLang,
): Promise<NextResponse | null> {
  const state = await readContestState()
  if (!state.submissions_open) return fail(lang, 'phase_closed', 403)
  if (state.phase > 1) {
    const { data: advanced } = await svc
      .from('parkineo_contest_advances')
      .select('user_id')
      .eq('user_id', userId)
      .eq('phase', state.phase)
      .maybeSingle()
    if (!advanced) return fail(lang, 'not_advanced', 403)
  }
  const { data } = await svc
    .from('parkineo_tracks')
    .select('id')
    .eq('user_id', userId)
    .eq('contest_phase', state.phase)
    .in('status', ['pending', 'published'])
    .limit(1)
  if (data && data.length > 0) return fail(lang, 'entry_exists', 409)
  return null
}

function normalizeOwnedPath(userId: string, raw: string): string | null {
  const clean = raw.trim().replace(/^\/+/, '')
  const marker = `${userId}/`
  const idx = clean.toLowerCase().lastIndexOf(marker.toLowerCase())
  if (idx < 0) return null
  const path = clean.slice(idx)
  return parkineoTrackPathOwned(userId, path) ? path : null
}

// GET /api/parkineo/tracks — temas de la cuenta y las marcas que ha puesto
export async function GET() {
  const auth = await getRouteUser()
  if (!auth.ok) return auth.response

  const svc = createServiceSupabase()
  const [{ data, error }, { data: votes, error: voteError }, { data: listens }] = await Promise.all([
    svc
      .from('parkineo_tracks')
      .select(MINE_COLUMNS)
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(50),
    svc.from('parkineo_track_votes').select('track_id, rating').eq('user_id', auth.userId),
    // Segundos escuchados de cada tema: la tabla abre las estrellas al llegar al mínimo.
    svc.from('parkineo_track_listens').select('track_id, seconds').eq('user_id', auth.userId).limit(500),
  ])
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (voteError) return NextResponse.json({ error: voteError.message }, { status: 500 })
  const state = await readContestState()
  let advanced = state.phase === 1
  if (state.phase > 1) {
    const { data: row } = await svc
      .from('parkineo_contest_advances')
      .select('user_id')
      .eq('user_id', auth.userId)
      .eq('phase', state.phase)
      .maybeSingle()
    advanced = Boolean(row)
  }
  const jury = await loadParkineoJuryMap()
  const ratings: Record<string, number> = {}
  for (const row of votes || []) {
    const rating = parseParkineoRating(row.rating)
    if (rating) ratings[row.track_id] = rating
  }
  const listened: Record<string, number> = {}
  for (const row of listens || []) listened[row.track_id] = row.seconds
  // Quien tiene un tema publicado en el concurso no vota, salvo que sea jurado.
  const contestant = !jury[auth.userId] && (data || []).some((row) => row.status === 'published' && row.contest_phase != null)
  return NextResponse.json({
    data: data || [],
    votes: Object.keys(ratings),
    ratings,
    contest: { ...state, advanced },
    voteSeat: jury[auth.userId] || null,
    contestant,
    listened,
    listenMin: PARKINEO_LISTEN_MIN_SECONDS,
  })
}

// POST /api/parkineo/tracks — preparar subida, confirmar el MP3 o marcar un tema
export async function POST(request: NextRequest) {
  const auth = await getRouteUser()
  if (!auth.ok) return auth.response

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const action = body.action === 'commit' ? 'commit' : body.action === 'vote' ? 'vote' : 'prepare'
  if (action === 'vote') return toggleVote(auth.userId, body)
  if (action === 'commit') return commitTrack(auth.userId, body)
  return prepareUpload(auth.userId, body)
}

async function prepareUpload(userId: string, body: Record<string, unknown>) {
  const lang = parkineoLang(body.lang)
  const artistName = String(body.artist_name || '').trim()
  const title = String(body.title || '').trim()
  const bytes = Number(body.bytes)
  const ext = parkineoTrackExtFromName(String(body.ext || body.filename || ''))
  if (body.confirm !== true) return fail(lang, 'confirm', 400)
  if (artistName.length < 2 || artistName.length > 60) return fail(lang, 'name', 400)
  if (title.length < 2 || title.length > 120) return fail(lang, 'title', 400)
  if (!ext) return fail(lang, 'not_mp3', 400)
  if (!Number.isFinite(bytes) || bytes <= 0) return fail(lang, 'file', 400)
  if (bytes > parkineoTrackMaxBytes(ext)) return fail(lang, 'too_big', 400)
  const svc = createServiceSupabase()
  const blocked = await contestGate(svc, userId, lang)
  if (blocked) return blocked
  const { data: pending } = await svc
    .from('parkineo_tracks')
    .select('id')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .maybeSingle()
  if (pending) return fail(lang, 'pending_exists', 409)

  const id = crypto.randomUUID()
  const path = parkineoTrackPath(userId, id, ext)
  const { data, error } = await svc.storage.from(PARKINEO_TRACK_BUCKET).createSignedUploadUrl(path)
  if (error || !data?.signedUrl || !data.token) {
    return NextResponse.json({ error: error?.message || 'No se ha podido abrir la subida' }, { status: 502 })
  }
  const signedUrl = data.signedUrl.startsWith('http')
    ? data.signedUrl
    : `${process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '')}/storage/v1${data.signedUrl}`
  return NextResponse.json({ path: data.path || path, token: data.token, signedUrl })
}

async function commitTrack(userId: string, body: Record<string, unknown>) {
  const lang = parkineoLang(body.lang)
  const artistName = String(body.artist_name || '').trim()
  const title = String(body.title || '').trim()
  const path = normalizeOwnedPath(userId, String(body.path || ''))
  if (body.confirm !== true) return fail(lang, 'confirm', 400)
  if (artistName.length < 2 || artistName.length > 60) return fail(lang, 'name', 400)
  if (title.length < 2 || title.length > 120) return fail(lang, 'title', 400)
  if (!path) return fail(lang, 'file', 400)
  const svc = createServiceSupabase()
  const blocked = await contestGate(svc, userId, lang)
  if (blocked) {
    await svc.storage.from(PARKINEO_TRACK_BUCKET).remove([path])
    return blocked
  }
  const { data: pending } = await svc
    .from('parkineo_tracks')
    .select('id')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .maybeSingle()
  if (pending) return fail(lang, 'pending_exists', 409)

  const ext = parkineoTrackExtFromPath(path)
  if (!ext) return fail(lang, 'not_mp3', 400)
  const probed = await probeStoredTrack(svc, path, ext)
  if (!probed.ok) {
    if (probed.remove) await svc.storage.from(PARKINEO_TRACK_BUCKET).remove([path])
    return fail(lang, probed.code, 400)
  }
  const seconds = probed.seconds
  const verdict = durationVerdict(seconds)
  if (verdict) {
    await svc.storage.from(PARKINEO_TRACK_BUCKET).remove([path])
    return fail(lang, verdict, 400)
  }

  const id = path.split('/')[1]?.replace(/\.(mp3|wav|m4a)$/i, '') || crypto.randomUUID()
  const slug = await uniqueSlug(svc, parkineoTrackSlug(artistName, title))
  const { data: row, error } = await svc
    .from('parkineo_tracks')
    .insert({
      id,
      user_id: userId,
      artist_name: artistName,
      title,
      storage_path: path,
      duration_seconds: seconds as number,
      slug,
      status: 'pending',
      contest_phase: (await readContestState()).phase,
    })
    .select(MINE_COLUMNS)
    .single()

  if (error) {
    await svc.storage.from(PARKINEO_TRACK_BUCKET).remove([path])
    if (error.code === '23505') {
      if (/parkineo_tracks_one_pending/i.test(error.message)) return fail(lang, 'pending_exists', 409)
      if (/parkineo_tracks_one_live_per_user_phase/i.test(error.message)) return fail(lang, 'entry_exists', 409)
      return fail(lang, 'file', 409)
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ data: row })
}

function listenRequired(seconds: number) {
  return NextResponse.json(
    {
      error: `Escucha al menos ${PARKINEO_LISTEN_MIN_SECONDS} segundos de este tema para puntuarlo`,
      code: 'listen_required',
      seconds,
      min: PARKINEO_LISTEN_MIN_SECONDS,
    },
    { status: 403 },
  )
}

async function toggleVote(userId: string, body: Record<string, unknown>) {
  const id = String(body.id || '').trim()
  const rating = parseParkineoRating(body.rating)
  if (!id) return NextResponse.json({ error: 'Falta el tema' }, { status: 400 })
  if (rating === null) return NextResponse.json({ error: 'La nota va de media en media, de 0,5 a 5', code: 'bad_rating' }, { status: 400 })
  const state = await readContestState()
  if (!state.voting_open) {
    return NextResponse.json({ error: 'La votación de esta fase está cerrada', code: 'contest_closed' }, { status: 403 })
  }
  const svc = createServiceSupabase()
  const { data: track } = await svc
    .from('parkineo_tracks')
    .select('id, contest_phase, user_id')
    .eq('id', id)
    .eq('status', 'published')
    .maybeSingle()
  if (!track) return NextResponse.json({ error: 'No está publicado' }, { status: 404 })
  if (track.contest_phase !== state.phase) {
    return NextResponse.json({ error: 'Ese tema no está en la fase actual', code: 'contest_closed' }, { status: 403 })
  }

  if (track.user_id === userId) {
    return NextResponse.json({ error: 'No puedes votar tu propio tema', code: 'self_vote' }, { status: 403 })
  }
  const jury = await loadParkineoJuryMap()
  if (!jury[userId]) {
    const { data: entered } = await svc
      .from('parkineo_tracks')
      .select('id')
      .eq('user_id', userId)
      .eq('status', 'published')
      .gte('contest_phase', 1)
      .limit(1)
    if (entered && entered.length > 0) {
      return NextResponse.json({ error: 'Quien concursa no vota', code: 'contestant_vote' }, { status: 403 })
    }
  }
  // Bloqueo de 20 temas en 30 días (src/lib/saves-gate.ts): sin el mínimo no se
  // pone ni se cambia una nota. Sin exentos (jurado incluido). Las notas ya dadas se
  // quedan y siguen contando. Si el recuento falla, no se bloquea.
  // Ficha reclamada: sus «+» a temas que la acreditan no cuentan (loadOwnGateSaveIds).
  const savesSince = savesGateWindowStartIso()
  const [{ count: rawSaves, error: savesError }, ownSaves] = await Promise.all([
    svc
      .from('saved_chart_tracks')
      .select('track_id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', savesSince),
    loadOwnGateSaveIds(svc, savesSince, userId).catch(() => new Set<string>()),
  ])
  const saves = typeof rawSaves === 'number' ? Math.max(0, rawSaves - ownSaves.size) : null
  if (!savesError && saves !== null && saves < MIN_SAVES_TO_UNLOCK) {
    return NextResponse.json(
      { error: `Guarda ${MIN_SAVES_TO_UNLOCK} temas en los últimos ${SAVES_GATE_WINDOW_DAYS} días para votar`, code: 'saves_required', saves, min: MIN_SAVES_TO_UNLOCK },
      { status: 403 },
    )
  }

  // Escucha previa (22 dic 2026, migraciones 126 y 127): para poner o cambiar una nota
  // hay que haber escuchado ese tema en la web 30 segundos. Jurado incluido. Quitar la
  // nota no lo pide. Las notas anteriores a la regla se quedan y siguen contando.
  // Si la lectura falla no se bloquea aquí: el trigger de la tabla decide.
  if (rating > 0) {
    const { data: listen, error: listenError } = await svc
      .from('parkineo_track_listens')
      .select('seconds')
      .eq('user_id', userId)
      .eq('track_id', id)
      .maybeSingle()
    const heard = listen?.seconds || 0
    if (!listenError && heard < PARKINEO_LISTEN_MIN_SECONDS) return listenRequired(heard)
  }

  const { data: existing } = await svc
    .from('parkineo_track_votes')
    .select('id')
    .eq('user_id', userId)
    .eq('track_id', id)
    .maybeSingle()
  // La respuesta lleva los puntos vivos del tema: la tabla los pinta sin esperar a la caché.
  const done = async (marked: boolean) => {
    revalidateParkineo()
    const points = await loadParkineoTrackPoints(id, track.user_id).catch(() => null)
    return NextResponse.json({ marked, rating, points })
  }
  if (rating === 0) {
    if (existing) {
      const { error } = await svc.from('parkineo_track_votes').delete().eq('id', existing.id)
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return done(false)
  }
  if (existing) {
    const { error } = await svc.from('parkineo_track_votes').update({ rating }).eq('id', existing.id)
    if (error && /parkineo_listen_required/.test(error.message)) return listenRequired(0)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return done(true)
  }
  const { error } = await svc.from('parkineo_track_votes').insert({ user_id: userId, track_id: id, rating })
  if (error) {
    if (/parkineo_listen_required/.test(error.message)) return listenRequired(0)
    if (error.code === '23505') {
      const { error: upError } = await svc
        .from('parkineo_track_votes')
        .update({ rating })
        .eq('user_id', userId)
        .eq('track_id', id)
      if (upError) return NextResponse.json({ error: upError.message }, { status: 500 })
      return done(true)
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return done(true)
}

async function signedTrackUrl(
  svc: ReturnType<typeof createServiceSupabase>,
  path: string,
): Promise<string | null> {
  const { data, error } = await svc.storage.from(PARKINEO_TRACK_BUCKET).createSignedUrl(path, 60)
  if (error || !data?.signedUrl) return null
  if (data.signedUrl.startsWith('http')) return data.signedUrl
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '')}/storage/v1${data.signedUrl}`
}

async function fetchTrackRange(url: string, range?: string): Promise<{ buf: Uint8Array; size: number } | null> {
  const res = await fetch(url, range ? { headers: { Range: range } } : undefined)
  if (!res.ok && res.status !== 206) return null
  const declared = Number(res.headers.get('content-length') || 0)
  if (range && res.status !== 206 && declared > 8 * 1024 * 1024) return null
  const buf = new Uint8Array(await res.arrayBuffer())
  if (range && buf.length > 8 * 1024 * 1024) return null
  const total = Number(res.headers.get('content-range')?.split('/')[1] || res.headers.get('content-length') || buf.length)
  return { buf, size: Number.isFinite(total) && total > 0 ? total : buf.length }
}

async function probeStoredTrack(
  svc: ReturnType<typeof createServiceSupabase>,
  path: string,
  ext: ParkineoTrackExt,
): Promise<{ ok: true; seconds: number | null } | { ok: false; code: ParkineoTrackErrorCode; remove: boolean }> {
  const url = await signedTrackUrl(svc, path)
  if (!url) return { ok: false, code: 'unreachable', remove: false }

  if (ext === 'mp3') {
    const file = await fetchTrackRange(url)
    if (!file) return { ok: false, code: 'unreachable', remove: false }
    if (file.size > parkineoTrackMaxBytes(ext) || file.buf.length > parkineoTrackMaxBytes(ext)) {
      return { ok: false, code: 'too_big', remove: true }
    }
    if (!parkineoTrackMagicOk(ext, file.buf)) return { ok: false, code: 'not_mp3', remove: true }
    return { ok: true, seconds: parkineoTrackDurationSeconds(ext, file.buf, file.size) }
  }

  const head = await fetchTrackRange(url, 'bytes=0-262143')
  if (!head) return { ok: false, code: 'unreachable', remove: false }
  if (head.size > parkineoTrackMaxBytes(ext)) return { ok: false, code: 'too_big', remove: true }
  if (!parkineoTrackMagicOk(ext, head.buf)) return { ok: false, code: 'not_mp3', remove: true }
  let seconds = parkineoTrackDurationSeconds(ext, head.buf, head.size)
  if (seconds == null && ext === 'm4a' && head.size > head.buf.length) {
    const tailStart = Math.max(0, head.size - 2 * 1024 * 1024)
    const tail = await fetchTrackRange(url, `bytes=${tailStart}-${head.size - 1}`)
    if (tail) seconds = parkineoTrackDurationSeconds(ext, tail.buf, head.size)
  }
  return { ok: true, seconds }
}

async function uniqueSlug(
  svc: ReturnType<typeof createServiceSupabase>,
  base: string,
): Promise<string> {
  const root = base || 'tema'
  for (let i = 0; i < 20; i++) {
    const slug = i === 0 ? root : `${root}-${i + 1}`
    const { data } = await svc.from('parkineo_tracks').select('id').eq('slug', slug).maybeSingle()
    if (!data) return slug
  }
  return `${root}-${Date.now().toString(36)}`
}
