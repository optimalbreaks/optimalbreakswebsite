import { NextRequest, NextResponse } from 'next/server'
import { getRouteUser } from '@/lib/admin-auth'
import { createServiceSupabase } from '@/lib/supabase-admin'
import { parkineoLang } from '@/lib/parkineo'
import {
  PARKINEO_CONTEST_STATE_FALLBACK,
  PARKINEO_TRACK_BUCKET,
  PARKINEO_TRACK_MAX_BYTES,
  durationVerdict,
  mp3DurationSeconds,
  parkineoTrackMessage,
  parkineoTrackPath,
  parkineoTrackPathOwned,
  parkineoTrackSlug,
  parseParkineoRating,
  type ParkineoContestState,
  type ParkineoTrackErrorCode,
  type ParkineoTrackLang,
} from '@/lib/parkineo-tracks'
import { loadParkineoContestStateLive, loadParkineoJuryMap, loadParkineoTrackPoints } from '@/lib/parkineo-contest-board'
import { revalidateParkineo } from '@/lib/revalidate-public'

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
  const [{ data, error }, { data: votes, error: voteError }] = await Promise.all([
    svc
      .from('parkineo_tracks')
      .select(MINE_COLUMNS)
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(50),
    svc.from('parkineo_track_votes').select('track_id, rating').eq('user_id', auth.userId),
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
  return NextResponse.json({
    data: data || [],
    votes: Object.keys(ratings),
    ratings,
    contest: { ...state, advanced },
    voteSeat: jury[auth.userId] || null,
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
  if (body.confirm !== true) return fail(lang, 'confirm', 400)
  if (artistName.length < 2 || artistName.length > 60) return fail(lang, 'name', 400)
  if (title.length < 2 || title.length > 120) return fail(lang, 'title', 400)
  if (!Number.isFinite(bytes) || bytes <= 0) return fail(lang, 'file', 400)
  if (bytes > PARKINEO_TRACK_MAX_BYTES) return fail(lang, 'too_big', 400)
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
  const path = parkineoTrackPath(userId, id)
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

  const { data: file, error: downError } = await svc.storage.from(PARKINEO_TRACK_BUCKET).download(path)
  if (downError || !file) {
    return fail(lang, 'unreachable', 400)
  }
  if (file.size > PARKINEO_TRACK_MAX_BYTES) {
    await svc.storage.from(PARKINEO_TRACK_BUCKET).remove([path])
    return fail(lang, 'too_big', 400)
  }
  const buf = new Uint8Array(await file.arrayBuffer())
  const seconds = mp3DurationSeconds(buf)
  const verdict = durationVerdict(seconds)
  if (verdict) {
    await svc.storage.from(PARKINEO_TRACK_BUCKET).remove([path])
    return fail(lang, verdict, 400)
  }

  const id = path.split('/')[1]?.replace(/\.mp3$/i, '') || crypto.randomUUID()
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
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return done(true)
  }
  const { error } = await svc.from('parkineo_track_votes').insert({ user_id: userId, track_id: id, rating })
  if (error) {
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
