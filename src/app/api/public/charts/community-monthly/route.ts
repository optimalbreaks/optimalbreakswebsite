// ============================================
// OPTIMAL BREAKS — Top de la comunidad (all-time)
// ----------------------------------------------
// Devuelve el ranking acumulado de canciones más añadidas a "Mis Tracks"
// (tabla `saved_chart_tracks`) por toda la comunidad, sin ventana temporal.
// Reutiliza la lógica de claves canónicas del endpoint admin
// (`/api/admin/tracks`) para que las cuatro fuentes de origen
// (chart_tracks, chart_featured_tracks, chart_vinyl_tracks y los saves
// estilo `beatport_top` con metadatos en snapshot) se agreguen como la
// misma canción si comparten URL canónica.
//
// Uso: GET /api/public/charts/community-monthly[?limit=N][&view=artists][&cached=1][&since=YYYY-MM-DD&until=YYYY-MM-DD][&days=90]
//
//   - limit: opcional, 5–300 (default 40) — solo afecta top_tracks. Con los tops congelados, 100 como mucho.
//   - since/until: solo cuentan los «+» de esas fechas (Madrid, ambos días
//     incluidos), con las mismas reglas. Lo usa el artículo quincenal del blog
//     (`generar-blog-agente.mjs --quincena`). Sin ellos, all-time.
//   - days=90: ventana móvil de los últimos 90 días de Madrid (hoy incluido).
//     Lo pide la pestaña «Actual» de `/topoptimal`. Las flechas comparan con la
//     misma ventana de 90 días tal como estaba hace 7. No entra en la foto congelada.
//   - cached=1: la CDN guarda la respuesta 5 min. Lo usan el Top 10 de la home y la
//     precarga de la pestaña de Top Optimal que no se está viendo.
//   - view=artists: solo el top 10 de artistas (home). Mismas reglas de crédito,
//     pero no arma la lista de temas, ni plays, ni países, y pide columnas
//     finas. Con cached=1 la CDN lo guarda 5 min.
//   - top_artists: top 50 por créditos de save (la UI enseña 10 y «Cargar más»).
//     Cada fila lleva movimiento reconstruido desde `created_at`:
//     previous_rank = puesto que tenía hace 7 días exactos, a esta misma
//     hora (null = no estaba en el top 50 entonces). Ventana móvil: mide
//     siempre lo mismo y no se reinicia el lunes (8 oct 2026).
//     weeks_in_top10 (semanas ISO seguidas en este tablero),
//     weeks_at_1, image_url (retrato resuelto) y country. No hay tabla de snapshots.
//     Un save de un usuario fichado, con claim aprobado o marcado como
//     familiar no acredita ESE nombre en el tablero (sí el de colaboradores)
//     y tampoco sube el Top 100 de temas. Sus «+» en temas de otros artistas
//     sí cuentan. Si además hay `editorial_label_marks`, un save de ese
//     sello no acredita a nadie en el tablero de artistas; el Top de temas
//     no lo quita. Ver `artist-self-credit.ts`.
//   - top_countries: podio (3) de países por nacionalidad de TODOS los
//     artistas con créditos de save — artistas con ≥1 save y suma de saves.
//
// Nota histórica: el endpoint y el archivo mantienen el slug
// `community-monthly` por compatibilidad — antes este top era mensual y
// se cambió a all-time tras detectar que la ventana de mes calendario
// secaba el ranking en cuanto la base de usuarios «agotaba» el catálogo
// del mes (ver decisión en chat). El selector de mes y el histograma
// `available_months` desaparecieron con ese cambio.
//
// Bypassa RLS vía service-role porque `saved_chart_tracks` solo permite
// leer los propios y aquí necesitamos ver los de toda la comunidad.
// ============================================

import { NextRequest, NextResponse } from 'next/server'
import { createServiceSupabase } from '@/lib/supabase-admin'
import { frozenSnapshot, getActivePageFreeze } from '@/lib/public-freeze'
import { fetchAllPagesByCursor, sortByCreatedAt } from '@/lib/supabase-paginate'
import {
  buildFullArtistSlugMap,
  canonicalArtistBoardCredit,
  normalizeArtistKey,
  splitArtistDisplayLine,
} from '@/lib/artist-slug-map'
import { displayArtistImageUrl } from '@/lib/artist-public-portrait'
import { countryIsoCodesFromCode } from '@/lib/seo'
import {
  isArtistSelfCreditSave,
  loadLabelCreditSkipMap,
  loadSelfCreditSkipMap,
  playCountsExcludingSelfCredit,
  shouldSkipArtistSelfCredit,
  shouldSkipLabelSave,
  splitArtistCreditsForRanking,
} from '@/lib/artist-self-credit'
import { extractRemixerNames } from '@/lib/remixer-credits'

const TOP_ARTISTS_LIMIT = 50
const ARTIST_TOP_TRACKS = 3
/** Ventana de las flechas del tablero de artistas: 7 días exactos. */
const MOVEMENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
/** PostgREST corta en 1000 filas; `.in('id', …)` largo tumba o recorta el GET. */
const IN_CHUNK = 200

type ArtistAgg = {
  name: string
  save_count: number
  _users: Set<string>
  _tracks: Set<string>
}

type ArtistCredit = {
  key: string
  name: string
  userId: string
  trackKey: string
  createdMs: number
}

function ymdUtc(d: Date): string {
  const yy = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

/** Lunes ISO (UTC) de la semana que contiene `from`. */
function isoMondayUtc(from: Date): string {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()))
  const day = d.getUTCDay()
  d.setUTCDate(d.getUTCDate() - (day === 0 ? 6 : day - 1))
  return ymdUtc(d)
}

function addDaysYmdUtc(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  dt.setUTCDate(dt.getUTCDate() + days)
  return ymdUtc(dt)
}

function madridTodayYmd(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' })
}

function madridDayOf(createdAt: string): string {
  return new Date(createdAt).toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' })
}

/** `days=90` → 90 días de Madrid, hoy incluido. Fuera de 1–366, se ignora. */
function rollingDaysParam(url: URL): number | null {
  const n = Number(url.searchParams.get('days'))
  if (!Number.isInteger(n) || n < 1 || n > 366) return null
  return n
}

function mondayCutoffMs(mondayYmd: string): number {
  return Date.parse(`${mondayYmd}T00:00:00.000Z`)
}

function bumpArtistInto(map: Map<string, ArtistAgg>, artistName: string, userId: string, trackKey: string) {
  const canon = canonicalArtistBoardCredit(artistName)
  const key = canon.key
  if (!key) return
  let row = map.get(key)
  if (!row) {
    row = {
      name: canon.name,
      save_count: 0,
      _users: new Set(),
      _tracks: new Set(),
    }
    map.set(key, row)
  }
  row.save_count += 1
  row._users.add(userId)
  row._tracks.add(trackKey)
  if (canon.name.length > row.name.length) row.name = canon.name
}

function artistRankMap(agg: Map<string, ArtistAgg>, limit = TOP_ARTISTS_LIMIT): Map<string, number> {
  const ranked = Array.from(agg.entries()).sort(([, a], [, b]) =>
    b.save_count - a.save_count ||
    b._users.size - a._users.size ||
    b._tracks.size - a._tracks.size ||
    a.name.localeCompare(b.name),
  )
  const out = new Map<string, number>()
  for (let i = 0; i < ranked.length && i < limit; i++) {
    out.set(ranked[i][0], i + 1)
  }
  return out
}

/**
 * Ranking del tablero (top 50) tal como estaba en un instante dado:
 * solo cuentan los créditos con `createdAt` anterior a `cutoffMs`.
 * Un crédito sin fecha fiable se trata como anterior al corte (ya estaba).
 */
function artistRankMapAt(credits: ArtistCredit[], cutoffMs: number): Map<string, number> {
  const agg = new Map<string, ArtistAgg>()
  for (const c of credits) {
    if (c.createdMs > 0 && c.createdMs >= cutoffMs) continue
    bumpArtistInto(agg, c.name, c.userId, c.trackKey)
  }
  return artistRankMap(agg)
}

/**
 * Snapshots del top 10 al inicio de cada lunes ISO (créditos con createdAt < lunes 00:00 UTC).
 * El ranking «ahora» no entra aquí: se calcula con todos los saves.
 */
function artistMondaySnapshots(credits: ArtistCredit[], thisMonday: string): Map<string, Map<string, number>> {
  const snapshots = new Map<string, Map<string, number>>()
  const dated = credits.filter((c) => Number.isFinite(c.createdMs) && c.createdMs > 0)
  if (!dated.length) return snapshots
  let minMs = dated[0].createdMs
  for (const c of dated) if (c.createdMs < minMs) minMs = c.createdMs
  const firstMonday = isoMondayUtc(new Date(minMs))
  const sorted = credits
    .map((c) => ({ ...c, createdMs: c.createdMs > 0 ? c.createdMs : minMs }))
    .sort((a, b) => a.createdMs - b.createdMs)
  const agg = new Map<string, ArtistAgg>()
  let i = 0
  for (let monday = firstMonday; monday <= thisMonday; monday = addDaysYmdUtc(monday, 7)) {
    const cutoff = mondayCutoffMs(monday)
    while (i < sorted.length && sorted[i].createdMs < cutoff) {
      const c = sorted[i]
      bumpArtistInto(agg, c.name, c.userId, c.trackKey)
      i++
    }
    snapshots.set(monday, artistRankMap(agg))
  }
  return snapshots
}

/** Tablero de artistas a partir de un recorte de saves ya hidratados. */
function artistRankMapFromSaves(
  rows: SavedRow[],
  byRefKey: Map<string, { artists: string; mix_name: string | null; label: string | null; canonical_key: string }>,
  selfCreditSkip: Awaited<ReturnType<typeof loadSelfCreditSkipMap>>,
  labelCreditSkip: Awaited<ReturnType<typeof loadLabelCreditSkipMap>>,
): Map<string, number> {
  const agg = new Map<string, ArtistAgg>()
  for (const s of rows) {
    const meta = byRefKey.get(`${s.track_source}:${s.track_id}`)
    if (!meta) continue
    if (shouldSkipLabelSave(labelCreditSkip, s.user_id, meta.label)) continue
    const credited = new Map<string, string>()
    for (const artistName of splitArtistCreditsForRanking(meta.artists || '')) {
      const canon = canonicalArtistBoardCredit(artistName)
      if (canon.key && !credited.has(canon.key)) credited.set(canon.key, canon.name)
    }
    for (const remixer of extractRemixerNames(meta.mix_name)) {
      const canon = canonicalArtistBoardCredit(remixer)
      if (canon.key && !credited.has(canon.key)) credited.set(canon.key, canon.name)
    }
    for (const artistName of Array.from(credited.values())) {
      if (shouldSkipArtistSelfCredit(selfCreditSkip, s.user_id, artistName)) continue
      bumpArtistInto(agg, artistName, s.user_id, meta.canonical_key)
    }
  }
  return artistRankMap(agg)
}

function consecutiveWeeks(
  key: string,
  thisMonday: string,
  snapshots: Map<string, Map<string, number>>,
  predicate: (rank: number | undefined) => boolean,
): number {
  let weeks = 0
  for (let monday = thisMonday; snapshots.has(monday); monday = addDaysYmdUtc(monday, -7)) {
    if (!predicate(snapshots.get(monday)?.get(key))) break
    weeks += 1
  }
  return weeks
}

async function selectByIds<T>(
  ids: string[],
  run: (chunk: string[]) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  parallel = false,
): Promise<{ data: T[]; error: { message: string } | null }> {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += IN_CHUNK) chunks.push(ids.slice(i, i + IN_CHUNK))
  const out: T[] = []
  const take = async (chunk: string[]) => {
    const { data, error } = await run(chunk)
    return { data: (Array.isArray(data) ? data : null) as T[] | null, error }
  }
  if (!parallel || chunks.length <= 1) {
    for (const chunk of chunks) {
      const { data, error } = await take(chunk)
      if (error) return { data: out, error }
      if (data?.length) out.push(...data)
    }
    return { data: out, error: null }
  }
  const CONCURRENCY = 4
  for (let i = 0; i < chunks.length; i += CONCURRENCY) {
    const batch = await Promise.all(chunks.slice(i, i + CONCURRENCY).map((chunk) => take(chunk)))
    for (const { data, error } of batch) {
      if (error) return { data: out, error }
      if (data?.length) out.push(...data)
    }
  }
  return { data: out, error: null }
}

/** La home solo necesita créditos (nombre, remix, sello, URL). El snapshot entero no. */
const ARTISTS_SAVE_SELECT =
  'id, user_id, track_source, track_id, canonical_url, created_at, snap_artists:snapshot->artists, snap_mix:snapshot->mix_name, snap_label:snapshot->label, snap_title:snapshot->title, snap_beatport:snapshot->beatport_url, snap_youtube:snapshot->youtube_url'

type ArtistsViewRow = {
  id: string
  user_id: string
  track_source: ChartTrackSource
  track_id: string
  canonical_url: string | null
  created_at: string | null
  snap_artists: unknown
  snap_mix: unknown
  snap_label: unknown
  snap_title: unknown
  snap_beatport: unknown
  snap_youtube: unknown
}

function savedFromArtistsView(row: ArtistsViewRow): SavedRow {
  return {
    id: row.id,
    user_id: row.user_id,
    track_source: row.track_source,
    track_id: row.track_id,
    canonical_url: row.canonical_url,
    created_at: row.created_at,
    snapshot: {
      artists: row.snap_artists ?? '',
      mix_name: row.snap_mix ?? null,
      label: row.snap_label ?? null,
      title: row.snap_title ?? null,
      beatport_url: row.snap_beatport ?? null,
      youtube_url: row.snap_youtube ?? null,
    },
  }
}

type ChartTrackSource = 'chart' | 'featured' | 'vinyl' | 'beatport_top'
type PlaybackKind = 'beatport' | 'bandcamp' | 'youtube'

/** Desde `snapshot.origin` de saves `beatport_top` — emite el API para compartir ficha OB. */
type BeatportShareOrigin = { kind: 'artist' | 'label'; slug: string }

type SavedRow = {
  id: string
  user_id: string
  track_source: ChartTrackSource
  track_id: string
  canonical_url: string | null
  snapshot: Record<string, unknown> | null
  created_at: string | null
}

type ChartRow = {
  id: string
  chart_edition_id: string | null
  title: string
  mix_name: string | null
  artists: unknown
  label: string | null
  release_year: number | null
  release_date: string | null
  bpm: number | null
  music_key: string | null
  artwork_url: string | null
  beatport_url: string | null
  spotify_url: string | null
  tidal_url: string | null
  sample_url: string | null
}
type FeatRow = {
  id: string
  chart_edition_id: string | null
  title: string
  mix_name: string | null
  artists: unknown
  label: string | null
  release_year: number | null
  release_date: string | null
  bpm: number | null
  music_key: string | null
  artwork_url: string | null
  link_url: string | null
  link_label: string | null
  platform: string | null
  spotify_url: string | null
  tidal_url: string | null
  bandcamp_url?: string | null
  sample_url: string | null
  full_audio_url?: string | null
}
type VinylRow = {
  id: string
  title: string
  mix_name: string | null
  artists: unknown
  label: string | null
  year: number | null
  artwork_url: string | null
  discogs_url: string | null
  youtube_url: string | null
}
type EditionRow = { id: string; week_date: string }

function artistsToString(a: unknown): string {
  if (!Array.isArray(a)) return ''
  return a
    .map((x) => (x && typeof x === 'object' ? (x as { name?: string }).name : x))
    .filter(Boolean)
    .join(', ')
}

/** Une créditos sin duplicar (el primer save ya no tapa un collab que llega después). */
function unionArtistCredit(current: string, extra: string): string {
  const seen = new Set<string>()
  const out: string[] = []
  const push = (name: string) => {
    const n = name.trim()
    const key = normalizeArtistKey(n)
    if (!n || !key || seen.has(key)) return
    seen.add(key)
    out.push(n)
  }
  for (const name of splitArtistDisplayLine(current)) push(name)
  for (const name of splitArtistDisplayLine(extra)) push(name)
  return out.join(', ')
}

/**
 * Línea visible del tema: artistas de la fila más el remixer de `mix_name`.
 * Un snapshot del Top 10 a veces guarda solo al dueño de la ficha.
 */
function displayArtistCredit(artists: string, mixName: string | null): string {
  return unionArtistCredit(artists, extractRemixerNames(mixName).join(', '))
}

function normalizeUrl(u: string | null | undefined): string {
  const s = (u || '').trim().toLowerCase()
  if (!s) return ''
  const ytMatch = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([a-z0-9_-]{11})/i)
  if (ytMatch) return `yt:${ytMatch[1]}`
  try {
    const url = new URL(s)
    return `${url.host}${url.pathname.replace(/\/$/, '')}`
  } catch {
    return s.replace(/[?#].*$/, '').replace(/\/$/, '')
  }
}

function youtubeUrlFromCanonicalKey(key: string): string | null {
  if (key.startsWith('yt:')) return `https://www.youtube.com/watch?v=${key.slice(3)}`
  return null
}

interface Aggregate {
  canonical_key: string
  title: string
  mix_name: string | null
  artists: string
  label: string | null
  year: number | null
  release_date: string | null
  bpm: number | null
  music_key: string | null
  artwork_url: string | null
  external_url: string | null
  youtube_url: string | null
  spotify_url: string | null
  tidal_url: string | null
  bandcamp_url: string | null
  playback_kind: PlaybackKind
  sample_url: string | null
  full_audio_url: string | null
  /** `hosted`: exclusiva sin tienda. La búsqueda de Spotify abriría el tema oficial. */
  platform?: string | null
  save_count: number
  unique_users: number
  first_saved_at: string | null
  last_saved_at: string | null
  sources: ChartTrackSource[]
  primary: { source: ChartTrackSource; id: string; week_date: string | null }
  /** Mejor `snapshot.origin` visto entre saves beatport_top del grupo (misma canción). */
  beatport_share_origin: BeatportShareOrigin | null
  _users: Set<string>
}

function beatportShareOriginFromSnapshot(snap: Record<string, unknown> | null | undefined): BeatportShareOrigin | null {
  if (!snap || typeof snap !== 'object') return null
  const o = snap.origin as Record<string, unknown> | undefined
  if (!o || typeof o !== 'object') return null
  const kind = o.kind
  const slug = o.slug
  if (kind !== 'artist' && kind !== 'label') return null
  if (typeof slug !== 'string' || !slug.trim()) return null
  return { kind, slug: slug.trim() }
}

function beatportShareOriginFromSavedRow(s: SavedRow): BeatportShareOrigin | null {
  if (s.track_source !== 'beatport_top') return null
  return beatportShareOriginFromSnapshot((s.snapshot || {}) as Record<string, unknown>)
}

function topParams(url: URL) {
  return {
    // Hasta 300: la cuenta bloqueada (menos de 20 temas, src/lib/saves-gate.ts) puede
    // cargar 100 más y otros 100 si en el Top 100 no encuentra sus 20. El Top 100 pide 100.
    limit: Math.min(300, Math.max(5, Number(url.searchParams.get('limit')) || 40)),
    // `view=artists` (Top 10 de la home): mismo ranking de créditos, sin la lista
    // de temas. `cached=1` lo guarda en CDN. El Top 100 no pasa ninguno de los dos.
    artistsOnly: url.searchParams.get('view') === 'artists',
    // `artists=100`: el generador de la agenda cruza carteles con el Top 100 de artistas.
    artistsLimit: Math.min(
      150,
      Math.max(TOP_ARTISTS_LIMIT, Number(url.searchParams.get('artists')) || TOP_ARTISTS_LIMIT),
    ),
    cdnCache: url.searchParams.get('cached') === '1',
  }
}

const CDN_CACHE_HEADERS = { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=900' }

type FrozenTop = {
  scope: string
  totals: { saves: number; unique_tracks: number; unique_users: number }
  top_tracks: unknown[]
  top_artists: unknown[]
  top_countries: unknown[]
}

/**
 * Tops congelados (`top_freezes`, migración 097): una foto con el máximo
 * (100 temas, 150 artistas) y cada petición se queda con su trozo. Orden y
 * números salen de la misma foto. `since`/`until` (artículos) siempre en vivo.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url)
  const windowed = url.searchParams.has('since') || url.searchParams.has('until') || rollingDaysParam(url) != null
  const freeze = windowed ? null : await getActivePageFreeze()
  if (freeze) {
    try {
      const snap = await frozenSnapshot(freeze, 'community-top', async () => {
        const res = await computeCommunityTop(new URL(`${url.origin}${url.pathname}?limit=100&artists=150`))
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return (await res.json()) as FrozenTop
      })
      const { limit, artistsOnly, artistsLimit, cdnCache } = topParams(url)
      const top = snap.data
      const frozen = { at: snap.capturedAt, until: freeze.until }
      // La foto guarda 100 temas. Quien pide más (la cuenta bloqueada que carga 100 más,
      // src/lib/saves-gate.ts) recibe los 100 de la foto, intactos, y detrás los que siguen
      // en directo sin repetir ninguno. Esa lista no enseña puestos ni recuentos.
      let tracks = top.top_tracks.slice(0, limit)
      if (!artistsOnly && limit > 100 && limit > tracks.length) {
        try {
          const liveRes = await computeCommunityTop(new URL(`${url.origin}${url.pathname}?limit=300`))
          if (liveRes.ok) {
            const live = (await liveRes.json()) as FrozenTop
            const keyOf = (t: unknown) => String((t as { canonical_key?: string } | null)?.canonical_key || '')
            const seen = new Set(tracks.map(keyOf))
            tracks = [...tracks]
            for (const t of live.top_tracks) {
              if (tracks.length >= limit) break
              const key = keyOf(t)
              if (!key || seen.has(key)) continue
              seen.add(key)
              tracks.push(t)
            }
          }
        } catch (err) {
          console.warn('[community-monthly] más allá de la foto', err instanceof Error ? err.message : err)
        }
      }
      const body = artistsOnly
        ? { scope: top.scope, totals: { saves: 0, unique_tracks: 0, unique_users: 0 }, top_tracks: [], top_artists: top.top_artists.slice(0, 10), top_countries: [], frozen }
        : { ...top, top_tracks: tracks, top_artists: top.top_artists.slice(0, artistsLimit), frozen }
      return NextResponse.json(body, cdnCache ? { headers: CDN_CACHE_HEADERS } : undefined)
    } catch (err) {
      console.warn('[community-monthly] foto', err instanceof Error ? err.message : err)
    }
  }
  return computeCommunityTop(url)
}

export async function computeCommunityTop(url: URL): Promise<NextResponse> {
  const { limit, artistsOnly, artistsLimit, cdnCache } = topParams(url)
  const ymdParam = (name: string) => {
    const v = (url.searchParams.get(name) || '').trim()
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null
  }
  const asofRaw = (url.searchParams.get('asof') || '').trim()
  const asofMs = Date.parse(asofRaw)
  const asof = asofRaw.includes('T') && Number.isFinite(asofMs) ? asofMs : null
  const rollingDays = asof == null ? rollingDaysParam(url) : null
  const since = rollingDays ? addDaysYmdUtc(madridTodayYmd(), -(rollingDays - 1)) : ymdParam('since')
  const until = rollingDays ? madridTodayYmd() : ymdParam('until')
  const scope = asof != null ? 'asof' : rollingDays ? 'rolling' : since || until ? 'window' : 'all_time'
  const inWindow = (createdAt: string | null) => {
    if (scope === 'all_time') return true
    if (!createdAt) return false
    if (scope === 'asof') return Date.parse(createdAt) <= (asof as number)
    const day = madridDayOf(createdAt)
    return (!since || day >= since) && (!until || day <= until)
  }
  // Para las flechas de la pestaña «Actual» hace falta la ventana de 90 días de hace
  // 7: se hidratan esos saves de más y el ranking solo cuenta los de ahora.
  const hydrateSince = rollingDays && since ? addDaysYmdUtc(since, -7) : since
  const inHydrateWindow = (createdAt: string | null) => {
    if (!rollingDays) return inWindow(createdAt)
    if (!createdAt || !hydrateSince || !until) return false
    const day = madridDayOf(createdAt)
    return day >= hydrateSince && day <= until
  }
  const inPreviousRollingWindow = (createdAt: string | null) => {
    if (!rollingDays || !createdAt || !since || !until) return false
    const day = madridDayOf(createdAt)
    const prevUntil = addDaysYmdUtc(until, -7)
    const prevSince = addDaysYmdUtc(since, -7)
    return day >= prevSince && day <= prevUntil
  }
  const respond = (body: unknown) =>
    NextResponse.json(
      body,
      cdnCache ? { headers: CDN_CACHE_HEADERS } : undefined,
    )

  let sb: ReturnType<typeof createServiceSupabase>
  try {
    sb = createServiceSupabase()
  } catch {
    return NextResponse.json({ error: 'Servidor no configurado' }, { status: 503 })
  }

  // Lista global de perfiles "privados" (is_tracks_public = false): se
  // excluyen del cómputo del top, igual que en el cálculo de afinidad.
  // Arranca a la vez que los saves: no depende de ellos.
  const privatePromise = sb
    .from('profiles')
    .select('id')
    .eq('is_tracks_public', false)

  // Saves de toda la historia, por cursor de `id` y luego en orden de alta.
  // La home pide solo los campos del crédito.
  const PAGE = 1000
  let savedRaw: SavedRow[]
  try {
    if (artistsOnly) {
      const rows = await fetchAllPagesByCursor<ArtistsViewRow>((after, limit) => {
        let q = sb.from('saved_chart_tracks').select(ARTISTS_SAVE_SELECT)
        if (after) q = q.gt('id', after)
        return q.order('id', { ascending: true }).limit(limit)
      }, PAGE)
      savedRaw = sortByCreatedAt(rows).map(savedFromArtistsView)
    } else {
      const rows = await fetchAllPagesByCursor<SavedRow>((after, limit) => {
        let q = sb
          .from('saved_chart_tracks')
          .select('id, user_id, track_source, track_id, canonical_url, snapshot, created_at')
        if (after) q = q.gt('id', after)
        return q.order('id', { ascending: true }).limit(limit)
      }, PAGE)
      savedRaw = sortByCreatedAt(rows)
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return NextResponse.json({ error: message }, { status: 500 })
  }

  const { data: privateProfiles } = await privatePromise
  const privateSet = new Set(
    ((privateProfiles as { id: string }[] | null) ?? []).map((p) => p.id),
  )
  const saved = savedRaw.filter((s) => !privateSet.has(s.user_id) && inHydrateWindow(s.created_at))
  const savedNow = rollingDays ? saved.filter((s) => inWindow(s.created_at)) : saved

  if (savedNow.length === 0) {
    return respond({
      scope,
      totals: { saves: 0, unique_tracks: 0, unique_users: 0 },
      top_tracks: [],
      top_artists: [],
      top_countries: [],
    })
  }

  const [selfCreditSkip, labelCreditSkip] = await Promise.all([
    loadSelfCreditSkipMap(sb),
    loadLabelCreditSkipMap(sb),
  ])

  const chartIds = Array.from(new Set(saved.filter((s) => s.track_source === 'chart').map((s) => s.track_id)))
  const featIds = Array.from(new Set(saved.filter((s) => s.track_source === 'featured').map((s) => s.track_id)))
  const vinylIds = Array.from(new Set(saved.filter((s) => s.track_source === 'vinyl').map((s) => s.track_id)))

  const chartCols = artistsOnly
    ? 'id, mix_name, artists, label, beatport_url'
    : 'id, chart_edition_id, title, mix_name, artists, label, release_year, release_date, bpm, music_key, artwork_url, beatport_url, spotify_url, tidal_url, sample_url'
  const featCols = artistsOnly
    ? 'id, mix_name, artists, label, link_url'
    : 'id, chart_edition_id, title, mix_name, artists, label, release_year, release_date, bpm, music_key, artwork_url, link_url, link_label, platform, spotify_url, tidal_url, bandcamp_url, sample_url, full_audio_url'
  const vinylCols = artistsOnly
    ? 'id, mix_name, artists, label, discogs_url, youtube_url'
    : 'id, title, mix_name, artists, label, year, artwork_url, discogs_url, youtube_url'
  const [chartRes, featRes, vinylRes] = await Promise.all([
    chartIds.length
      ? selectByIds<ChartRow>(
          chartIds,
          (chunk) => sb.from('chart_tracks').select(chartCols).in('id', chunk),
          artistsOnly,
        )
      : Promise.resolve({ data: [] as ChartRow[], error: null }),
    featIds.length
      ? selectByIds<FeatRow>(
          featIds,
          (chunk) => sb.from('chart_featured_tracks').select(featCols).in('id', chunk),
          artistsOnly,
        )
      : Promise.resolve({ data: [] as FeatRow[], error: null }),
    vinylIds.length
      ? selectByIds<VinylRow>(
          vinylIds,
          (chunk) => sb.from('chart_vinyl_tracks').select(vinylCols).in('id', chunk),
          artistsOnly,
        )
      : Promise.resolve({ data: [] as VinylRow[], error: null }),
  ])
  const lookupErr = chartRes.error || featRes.error || vinylRes.error
  if (lookupErr) return NextResponse.json({ error: lookupErr.message }, { status: 500 })

  // Auto-resolución de huérfanos por canonical_url: para saves cuyo track_id
  // ya no existe pero que tienen URL canónica, buscamos la fila viva por URL
  // y la añadimos a las listas (sin auto-heal aquí, eso lo hace user-tracks).
  const liveChartIds = new Set(((chartRes.data || []) as ChartRow[]).map((r) => r.id))
  const liveFeatIds = new Set(((featRes.data || []) as FeatRow[]).map((r) => r.id))
  const liveVinylIds = new Set(((vinylRes.data || []) as VinylRow[]).map((r) => r.id))
  const orphChart = saved.filter((s) => s.track_source === 'chart' && !liveChartIds.has(s.track_id) && !!s.canonical_url)
  const orphFeat = saved.filter((s) => s.track_source === 'featured' && !liveFeatIds.has(s.track_id) && !!s.canonical_url)
  const orphVinyl = saved.filter((s) => s.track_source === 'vinyl' && !liveVinylIds.has(s.track_id) && !!s.canonical_url)
  if (orphChart.length || orphFeat.length || orphVinyl.length) {
    const [extraChart, extraFeat, extraVinyl] = await Promise.all([
      orphChart.length
        ? selectByIds<ChartRow>(
            orphChart.map((o) => o.canonical_url as string),
            (chunk) => sb.from('chart_tracks').select(chartCols).in('beatport_url', chunk),
            artistsOnly,
          )
        : Promise.resolve({ data: [] as ChartRow[], error: null }),
      orphFeat.length
        ? selectByIds<FeatRow>(
            orphFeat.map((o) => o.canonical_url as string),
            (chunk) => sb.from('chart_featured_tracks').select(featCols).in('link_url', chunk),
            artistsOnly,
          )
        : Promise.resolve({ data: [] as FeatRow[], error: null }),
      orphVinyl.length
        ? selectByIds<VinylRow>(
            orphVinyl.map((o) => o.canonical_url as string),
            (chunk) => sb.from('chart_vinyl_tracks').select(vinylCols).in('discogs_url', chunk),
            artistsOnly,
          )
        : Promise.resolve({ data: [] as VinylRow[], error: null }),
    ])
    type R = { id: string }
    const remap = <T extends R>(rows: T[], pick: (r: T) => string | null | undefined) => {
      const m = new Map<string, T>()
      for (const r of rows) {
        const k = normalizeUrl(pick(r))
        if (k) m.set(k, r)
      }
      return m
    }
    const cIdx = remap<ChartRow>(((extraChart.data || []) as ChartRow[]), (r) => r.beatport_url)
    const fIdx = remap<FeatRow>(((extraFeat.data || []) as FeatRow[]), (r) => r.link_url)
    const vIdx = remap<VinylRow>(((extraVinyl.data || []) as VinylRow[]), (r) => r.discogs_url)
    for (const o of orphChart) {
      const live = cIdx.get(normalizeUrl(o.canonical_url))
      if (live && !liveChartIds.has(live.id)) { (chartRes.data as unknown as ChartRow[]).push(live); liveChartIds.add(live.id) }
      if (live) o.track_id = live.id
    }
    for (const o of orphFeat) {
      const live = fIdx.get(normalizeUrl(o.canonical_url))
      if (live && !liveFeatIds.has(live.id)) { (featRes.data as unknown as FeatRow[]).push(live); liveFeatIds.add(live.id) }
      if (live) o.track_id = live.id
    }
    for (const o of orphVinyl) {
      const live = vIdx.get(normalizeUrl(o.canonical_url))
      if (live && !liveVinylIds.has(live.id)) { (vinylRes.data as unknown as VinylRow[]).push(live); liveVinylIds.add(live.id) }
      if (live) o.track_id = live.id
    }
  }

  // Resolver week_date para los chart/featured (se usa en los enlaces /charts?week=…&play=…).
  const editionIdSet = new Set<string>()
  for (const c of (chartRes.data || []) as ChartRow[]) if (c.chart_edition_id) editionIdSet.add(c.chart_edition_id)
  for (const f of (featRes.data || []) as FeatRow[]) if (f.chart_edition_id) editionIdSet.add(f.chart_edition_id)
  const editionIds = Array.from(editionIdSet)
  const editionRes = editionIds.length
    ? await selectByIds<EditionRow>(editionIds, (chunk) =>
        sb.from('chart_editions').select('id, week_date').in('id', chunk),
      )
    : { data: [] as EditionRow[], error: null }
  const weekByEdition = new Map<string, string>()
  for (const e of ((editionRes.data || []) as EditionRow[])) weekByEdition.set(e.id, e.week_date)

  type Meta = {
    title: string
    mix_name: string | null
    artists: string
    label: string | null
    year: number | null
    release_date: string | null
    bpm: number | null
    music_key: string | null
    artwork_url: string | null
    external_url: string | null
    youtube_url: string | null
    spotify_url: string | null
    tidal_url: string | null
    bandcamp_url: string | null
    sample_url: string | null
    full_audio_url: string | null
    playback_kind: PlaybackKind
    canonical_key: string
    source: ChartTrackSource
    id: string
    week_date: string | null
    platform?: string | null
  }
  const byRefKey = new Map<string, Meta>()

  for (const c of ((chartRes.data || []) as ChartRow[])) {
    const canonical_key = normalizeUrl(c.beatport_url) || `t:chart:${c.id}`
    byRefKey.set(`chart:${c.id}`, {
      title: c.title,
      mix_name: c.mix_name,
      artists: artistsToString(c.artists),
      label: c.label,
      year: c.release_year,
      release_date: c.release_date,
      bpm: c.bpm,
      music_key: c.music_key,
      artwork_url: c.artwork_url,
      external_url: c.beatport_url,
      youtube_url: null,
      spotify_url: c.spotify_url ?? null,
      tidal_url: c.tidal_url ?? null,
      bandcamp_url: null,
      sample_url: c.sample_url,
      full_audio_url: null,
      playback_kind: 'beatport',
      canonical_key,
      source: 'chart',
      id: c.id,
      week_date: c.chart_edition_id ? weekByEdition.get(c.chart_edition_id) || null : null,
    })
  }
  for (const f of ((featRes.data || []) as FeatRow[])) {
    const hosted = f.platform === 'hosted'
    const kind: PlaybackKind = f.platform === 'bandcamp' ? 'bandcamp' : 'beatport'
    const canonical_key = normalizeUrl(f.link_url) || `t:featured:${f.id}`
    byRefKey.set(`featured:${f.id}`, {
      title: f.title,
      mix_name: f.mix_name,
      artists: artistsToString(f.artists),
      label: f.label,
      year: f.release_year,
      release_date: f.release_date,
      bpm: f.bpm,
      music_key: f.music_key,
      artwork_url: f.artwork_url,
      external_url: hosted ? null : f.link_url,
      platform: f.platform,
      youtube_url: null,
      spotify_url: f.spotify_url ?? null,
      tidal_url: f.tidal_url ?? null,
      bandcamp_url: f.bandcamp_url ?? null,
      sample_url: f.sample_url,
      full_audio_url: f.full_audio_url ?? null,
      playback_kind: kind,
      canonical_key,
      source: 'featured',
      id: f.id,
      week_date: f.chart_edition_id ? weekByEdition.get(f.chart_edition_id) || null : null,
    })
  }
  for (const v of ((vinylRes.data || []) as VinylRow[])) {
    const canonical_key = normalizeUrl(v.youtube_url) || `t:vinyl:${v.id}`
    byRefKey.set(`vinyl:${v.id}`, {
      title: v.title,
      mix_name: v.mix_name,
      artists: artistsToString(v.artists),
      label: v.label,
      year: v.year,
      release_date: null,
      bpm: null,
      music_key: null,
      artwork_url: v.artwork_url,
      external_url: v.discogs_url || v.youtube_url,
      youtube_url: (v.youtube_url || '').trim() || null,
      spotify_url: null,
      tidal_url: null,
      bandcamp_url: null,
      sample_url: null,
      full_audio_url: null,
      playback_kind: 'youtube',
      canonical_key,
      source: 'vinyl',
      id: v.id,
      week_date: null,
    })
  }

  // Capa 3 — fallback final por SNAPSHOT: si una save de chart/featured/vinyl
  // sigue sin fila viva tras el rebind por URL pero contiene snapshot,
  // sintetizamos un Meta para que la canción cuente en el ranking. Protege
  // contra DELETE total de las tablas chart_*_tracks.
  for (const s of saved) {
    if (s.track_source === 'beatport_top') continue
    if (byRefKey.has(`${s.track_source}:${s.track_id}`)) continue
    const snap = (s.snapshot || {}) as Record<string, unknown>
    if (!snap || !snap.title) continue
    const snapYoutube = typeof snap.youtube_url === 'string' ? snap.youtube_url.trim() : ''
    const externalUrl = (snap.beatport_url as string | null) || s.canonical_url
    const canonical_key = s.track_source === 'vinyl'
      ? normalizeUrl(snapYoutube || (s.canonical_url as string | null)) || `t:vinyl:${s.track_id}`
      : normalizeUrl(externalUrl as string | null) || `t:${s.track_source}:${s.track_id}`
    const kind: PlaybackKind = s.track_source === 'vinyl' ? 'youtube' : 'beatport'
    byRefKey.set(`${s.track_source}:${s.track_id}`, {
      title: String(snap.title || ''),
      mix_name: (snap.mix_name as string | null) ?? null,
      artists: String(snap.artists || ''),
      label: (snap.label as string | null) ?? null,
      year: typeof snap.year === 'number' ? (snap.year as number) : null,
      release_date:
        typeof snap.release_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test((snap.release_date as string).trim().slice(0, 10))
          ? (snap.release_date as string).trim().slice(0, 10)
          : null,
      bpm: typeof snap.bpm === 'number' ? (snap.bpm as number) : null,
      music_key: (snap.music_key as string | null) ?? null,
      artwork_url: (snap.artwork_url as string | null) ?? null,
      external_url: externalUrl as string | null,
      youtube_url: snapYoutube || youtubeUrlFromCanonicalKey(canonical_key),
      spotify_url: (snap.spotify_url as string | null) ?? null,
      tidal_url: (snap.tidal_url as string | null) ?? null,
      bandcamp_url: (snap.bandcamp_url as string | null) ?? null,
      sample_url: (snap.sample_url as string | null) ?? null,
      full_audio_url: (snap.full_audio_url as string | null) ?? null,
      playback_kind: kind,
      canonical_key,
      source: s.track_source,
      id: s.track_id,
      week_date: null,
    })
  }

  // Saves "beatport_top" guardan los metadatos en el snapshot, no tienen
  // fila propia. Construimos su Meta usando el snapshot.
  for (const s of saved) {
    if (s.track_source !== 'beatport_top') continue
    if (byRefKey.has(`beatport_top:${s.track_id}`)) continue
    const snap = (s.snapshot || {}) as Record<string, unknown>
    const beatport_url = (snap.beatport_url as string | null) || s.canonical_url
    const canonical_key = normalizeUrl(beatport_url) || `t:beatport_top:${s.track_id}`
    byRefKey.set(`beatport_top:${s.track_id}`, {
      title: String(snap.title || ''),
      mix_name: (snap.mix_name as string | null) ?? null,
      artists: String(snap.artists || ''),
      label: (snap.label as string | null) ?? null,
      year: typeof snap.year === 'number' ? (snap.year as number) : null,
      release_date:
        typeof snap.release_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test((snap.release_date as string).trim().slice(0, 10))
          ? (snap.release_date as string).trim().slice(0, 10)
          : null,
      bpm: typeof snap.bpm === 'number' ? (snap.bpm as number) : null,
      music_key: (snap.music_key as string | null) ?? null,
      artwork_url: (snap.artwork_url as string | null) ?? null,
      external_url: beatport_url,
      youtube_url: null,
      spotify_url: (snap.spotify_url as string | null) ?? null,
      tidal_url: (snap.tidal_url as string | null) ?? null,
      bandcamp_url: (snap.bandcamp_url as string | null) ?? null,
      sample_url: (snap.sample_url as string | null) ?? null,
      full_audio_url: null,
      playback_kind: 'beatport',
      canonical_key,
      source: 'beatport_top',
      id: s.track_id,
      week_date: null,
    })
  }

  // Agrega por clave canónica (mismo tema en distintas fuentes/semanas
  // cuenta una sola vez por usuario).
  const aggByKey = new Map<string, Aggregate>()

  const artistAgg = new Map<string, ArtistAgg>()
  const artistCredits: ArtistCredit[] = []

  for (const s of savedNow) {
    const meta = byRefKey.get(`${s.track_source}:${s.track_id}`)
    if (!meta) continue
    const key = meta.canonical_key
    const created = s.created_at || null
    // Fichado, claim o familiar: ese «+» no sube la canción. El crédito de
    // los demás nombres del tema sigue en el tablero de artistas (más abajo).
    const countOnSongChart = !isArtistSelfCreditSave(
      selfCreditSkip,
      s.user_id,
      meta.artists,
      meta.mix_name,
    )
    const existing = countOnSongChart ? aggByKey.get(key) : undefined
    if (!countOnSongChart) {
      // El save no entra en el Top de temas. Si la fila ya existe, sí completa
      // el crédito visible (un «+» propio no debe tapar al collab).
      const row = aggByKey.get(key)
      if (row) {
        row.artists = unionArtistCredit(row.artists, displayArtistCredit(meta.artists, meta.mix_name))
      }
    } else if (!existing) {
      aggByKey.set(key, {
        canonical_key: key,
        title: meta.title,
        mix_name: meta.mix_name,
        artists: displayArtistCredit(meta.artists, meta.mix_name),
        label: meta.label,
        year: meta.year,
        release_date: meta.release_date,
        bpm: meta.bpm,
        music_key: meta.music_key,
        artwork_url: meta.artwork_url,
        external_url: meta.external_url,
        youtube_url: meta.youtube_url || youtubeUrlFromCanonicalKey(key),
        spotify_url: meta.spotify_url,
        tidal_url: meta.tidal_url,
        bandcamp_url: meta.bandcamp_url,
        sample_url: meta.sample_url,
        full_audio_url: meta.full_audio_url,
        platform: meta.platform ?? null,
        playback_kind: meta.playback_kind,
        save_count: 1,
        unique_users: 0,
        first_saved_at: created,
        last_saved_at: created,
        sources: [meta.source],
        primary: { source: meta.source, id: meta.id, week_date: meta.week_date },
        beatport_share_origin: beatportShareOriginFromSavedRow(s),
        _users: new Set([s.user_id]),
      })
    } else {
      existing.save_count += 1
      existing._users.add(s.user_id)
      if (!existing.beatport_share_origin) {
        const oo = beatportShareOriginFromSavedRow(s)
        if (oo) existing.beatport_share_origin = oo
      }
      if (!existing.sources.includes(meta.source)) existing.sources.push(meta.source)
      if (created) {
        if (!existing.first_saved_at || created < existing.first_saved_at) existing.first_saved_at = created
        if (!existing.last_saved_at || created > existing.last_saved_at) existing.last_saved_at = created
      }
      existing.artists = unionArtistCredit(
        existing.artists,
        displayArtistCredit(meta.artists, meta.mix_name),
      )
      if (!existing.mix_name && meta.mix_name) existing.mix_name = meta.mix_name
      if (!existing.label && meta.label) existing.label = meta.label
      if (!existing.artwork_url && meta.artwork_url) existing.artwork_url = meta.artwork_url
      if (!existing.external_url && meta.external_url) existing.external_url = meta.external_url
      if (!existing.youtube_url && meta.youtube_url) existing.youtube_url = meta.youtube_url
      if (!existing.spotify_url && meta.spotify_url) existing.spotify_url = meta.spotify_url
      if (!existing.tidal_url && meta.tidal_url) existing.tidal_url = meta.tidal_url
      if (!existing.bandcamp_url && meta.bandcamp_url) existing.bandcamp_url = meta.bandcamp_url
      if (!existing.bpm && meta.bpm) existing.bpm = meta.bpm
      if (!existing.music_key && meta.music_key) existing.music_key = meta.music_key
      if (!existing.year && meta.year) existing.year = meta.year
      const hasRd = (v: string | null) => !!(v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim().slice(0, 10)))
      if (!hasRd(existing.release_date) && hasRd(meta.release_date)) existing.release_date = meta.release_date
      if (!existing.sample_url && meta.sample_url) existing.sample_url = meta.sample_url
      if (!existing.full_audio_url && meta.full_audio_url) existing.full_audio_url = meta.full_audio_url
      if (meta.platform === 'hosted') existing.platform = 'hosted'
      if (
        (existing.primary.source === 'beatport_top' && meta.source !== 'beatport_top') ||
        (existing.playback_kind === 'youtube' && meta.playback_kind !== 'youtube')
      ) {
        existing.playback_kind = meta.playback_kind
        existing.primary = { source: meta.source, id: meta.id, week_date: meta.week_date }
      }
    }

    if (shouldSkipLabelSave(labelCreditSkip, s.user_id, meta.label)) continue

    const credited = new Map<string, string>()
    for (const artistName of splitArtistCreditsForRanking(meta.artists || '')) {
      const canon = canonicalArtistBoardCredit(artistName)
      if (canon.key && !credited.has(canon.key)) credited.set(canon.key, canon.name)
    }
    for (const remixer of extractRemixerNames(meta.mix_name)) {
      const canon = canonicalArtistBoardCredit(remixer)
      if (canon.key && !credited.has(canon.key)) credited.set(canon.key, canon.name)
    }
    for (const [artistKey, artistName] of Array.from(credited.entries())) {
      if (shouldSkipArtistSelfCredit(selfCreditSkip, s.user_id, artistName)) continue
      bumpArtistInto(artistAgg, artistName, s.user_id, key)
      artistCredits.push({
        key: artistKey,
        name: artistName,
        userId: s.user_id,
        trackKey: key,
        createdMs: created ? Date.parse(created) || 0 : 0,
      })
    }
  }

  const aggregates = Array.from(aggByKey.values())
  aggregates.forEach((a) => { a.unique_users = a._users.size })

  const allKeys = artistsOnly ? [] : aggregates.map((a) => a.canonical_key)
  const playByKey = allKeys.length
    ? await playCountsExcludingSelfCredit(sb, allKeys, (k) => {
        const a = aggByKey.get(k)
        return a ? { artists: a.artists, mixName: a.mix_name } : null
      }, selfCreditSkip, asof != null ? new Date(asof).toISOString() : undefined)
    : new Map<string, number>()

  // Ordenamos por usuarios únicos primero (un mismo usuario no infla el ranking
  // re-guardando la canción en otra fuente), después por save_count, después
  // por reproducciones (desempate cuando empatan en votos), después por save
  // más reciente y finalmente por título alfabético.
  aggregates.sort(
    (a, b) =>
      b.unique_users - a.unique_users ||
      b.save_count - a.save_count ||
      (playByKey.get(b.canonical_key) || 0) - (playByKey.get(a.canonical_key) || 0) ||
      (b.last_saved_at || '').localeCompare(a.last_saved_at || '') ||
      (a.title || '').localeCompare(b.title || ''),
  )

  const trackOut = (a: (typeof aggregates)[number], idx: number) => ({
    rank: idx + 1,
    canonical_key: a.canonical_key,
    title: a.title,
    mix_name: a.mix_name,
    artists: a.artists,
    label: a.label,
    year: a.year,
    release_date: a.release_date,
    bpm: a.bpm,
    music_key: a.music_key,
    artwork_url: a.artwork_url,
    external_url: a.external_url,
    youtube_url: a.youtube_url || youtubeUrlFromCanonicalKey(a.canonical_key),
    spotify_url: a.spotify_url,
    tidal_url: a.tidal_url,
    bandcamp_url: a.bandcamp_url,
    sample_url: a.sample_url,
    full_audio_url: a.full_audio_url,
    platform: a.platform ?? null,
    playback_kind: a.playback_kind,
    save_count: a.save_count,
    unique_users: a.unique_users,
    play_count: playByKey.get(a.canonical_key) || 0,
    first_saved_at: a.first_saved_at,
    last_saved_at: a.last_saved_at,
    sources: a.sources,
    primary: a.primary,
    beatport_share_origin: a.beatport_share_origin,
  })
  const top_tracks = aggregates.slice(0, limit).map(trackOut)
  const trackPos = new Map(aggregates.map((a, i) => [a.canonical_key, i]))

  // Top artistas: créditos de save (aparición en track guardado), luego users, luego tracks.
  const artistRanked = Array.from(artistAgg.entries())
    .map(([key, a]) => ({
      key,
      name: a.name,
      save_count: a.save_count,
      unique_users: a._users.size,
      unique_tracks: a._tracks.size,
    }))
    .sort(
      (a, b) =>
        b.save_count - a.save_count ||
        b.unique_users - a.unique_users ||
        b.unique_tracks - a.unique_tracks ||
        a.name.localeCompare(b.name),
    )
    .slice(0, artistsLimit)

  const now = asof != null ? new Date(asof) : new Date()
  const thisMonday = isoMondayUtc(now)
  // Los lunes ISO solo sirven para «X sem.» (semanas seguidas en el tablero /
  // en el nº 1). Las flechas ya no se apoyan en ellos.
  const mondaySnapshots = artistMondaySnapshots(artistCredits, thisMonday)
  // Movimiento = ventana móvil de 7 días exactos (8 oct 2026): puesto ahora
  // frente al puesto que tenía a esta misma hora hace una semana. La ventana
  // mide siempre lo mismo, a cualquier hora, y no hay salto el lunes. Antes
  // (sep 2026) se comparaba con el lunes ISO anterior: la ventana iba de 7 a
  // 14 días según el día de la semana y nadie podía leer el periodo en la UI.
  const previousRanks = rollingDays
    ? artistRankMapFromSaves(
        saved.filter((s) => inPreviousRollingWindow(s.created_at)),
        byRefKey,
        selfCreditSkip,
        labelCreditSkip,
      )
    : artistRankMapAt(artistCredits, now.getTime() - MOVEMENT_WINDOW_MS)

  let artistSlugMap: Record<string, string> = {}
  const catalogBySlug = new Map<string, { image_url: string | null; country: string | null }>()
  if (artistRanked.length) {
    const { data: artistRows } = await sb
      .from('artists')
      .select('slug, name, name_display, image_url, country')
      .limit(5000)
    const rows =
      (artistRows as {
        slug: string
        name: string | null
        name_display: string | null
        image_url: string | null
        country: string | null
      }[]) || []
    artistSlugMap = buildFullArtistSlugMap(rows)
    for (const row of rows) {
      catalogBySlug.set(row.slug, { image_url: row.image_url, country: row.country })
    }
  }

  const top_artists = artistRanked.map((a, idx) => {
    const key = a.key
    const slug =
      artistSlugMap[key] ||
      artistSlugMap[key.startsWith('the ') ? key.slice(4) : `the ${key}`] ||
      null
    const catalog = slug ? catalogBySlug.get(slug) : undefined
    const rank = idx + 1
    const previous_rank = previousRanks.get(key) ?? null
    const extraTop10 = consecutiveWeeks(key, thisMonday, mondaySnapshots, (r) => r != null && r <= TOP_ARTISTS_LIMIT)
    const extraAt1 = rank === 1
      ? consecutiveWeeks(key, thisMonday, mondaySnapshots, (r) => r === 1)
      : 0
    return {
      rank,
      name: a.name,
      save_count: a.save_count,
      unique_users: a.unique_users,
      unique_tracks: a.unique_tracks,
      slug,
      image_url: displayArtistImageUrl(slug, catalog?.image_url) ?? null,
      country: catalog?.country || null,
      previous_rank,
      weeks_in_top10: extraTop10 + 1,
      weeks_at_1: rank === 1 ? extraAt1 + 1 : 0,
    }
  })

  if (artistsOnly) {
    return respond({
      scope,
      totals: { saves: 0, unique_tracks: 0, unique_users: 0 },
      top_tracks: [],
      top_artists: top_artists.slice(0, 10),
      top_countries: [],
    })
  }

  // Sus 3 temas más votados, con el orden del Top 100 de temas (solo temas que le acreditan tras los saltos).
  const top_artists_with_tracks = top_artists.map((row, i) => {
    const credited = artistAgg.get(artistRanked[i].key)?._tracks ?? new Set<string>()
    const tracks = Array.from(credited)
      .map((k) => trackPos.get(k))
      .filter((p): p is number => p != null)
      .sort((x, y) => x - y)
      .slice(0, ARTIST_TOP_TRACKS)
      .map((p) => trackOut(aggregates[p], p))
    return { ...row, top_tracks: tracks }
  })

  // Podio de países: nacionalidad (artists.country) de TODOS los artistas
  // con créditos de save (no solo el top 50 del tablero). Un país compuesto
  // («AU/UK») acredita a ambos. Solo cuentan artistas con ficha en catálogo
  // y país relleno — sin ficha no hay nacionalidad que sumar.
  type CountryAgg = { save_count: number; _artists: Set<string>; _users: Set<string> }
  const countryAgg = new Map<string, CountryAgg>()
  for (const [key, a] of Array.from(artistAgg.entries())) {
    const slug =
      artistSlugMap[key] ||
      artistSlugMap[key.startsWith('the ') ? key.slice(4) : `the ${key}`] ||
      null
    if (!slug) continue
    const country = catalogBySlug.get(slug)?.country || null
    for (const iso of countryIsoCodesFromCode(country)) {
      let row = countryAgg.get(iso)
      if (!row) {
        row = { save_count: 0, _artists: new Set(), _users: new Set() }
        countryAgg.set(iso, row)
      }
      row.save_count += a.save_count
      row._artists.add(key)
      a._users.forEach((uid) => row._users.add(uid))
    }
  }
  const top_countries = Array.from(countryAgg.entries())
    .map(([iso, cAgg]) => ({
      iso,
      save_count: cAgg.save_count,
      artist_count: cAgg._artists.size,
      unique_users: cAgg._users.size,
    }))
    .sort(
      (a, b) =>
        b.save_count - a.save_count ||
        b.artist_count - a.artist_count ||
        b.unique_users - a.unique_users ||
        a.iso.localeCompare(b.iso),
    )
    .slice(0, 3)
    .map((c, idx) => ({ rank: idx + 1, ...c }))

  // Solo contamos lo que de verdad se renderiza en el ranking. Los saves
  // huérfanos sin meta ni snapshot se descartan (no aparecen como tema en
  // el top, así que tampoco deben sumar al contador). Esto mantiene la
  // identidad: Σ save_count == totals.saves.
  const totalSavesVisible = aggregates.reduce((acc, a) => acc + a.save_count, 0)
  const usersVisible = new Set<string>()
  for (const a of aggregates) a._users.forEach((uid) => usersVisible.add(uid))
  const totals = {
    saves: totalSavesVisible,
    unique_tracks: aggregates.length,
    unique_users: usersVisible.size,
  }

  return respond({
    scope,
    totals,
    top_tracks,
    top_artists: top_artists_with_tracks,
    top_countries,
  })
}
