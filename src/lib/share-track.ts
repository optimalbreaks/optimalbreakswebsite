// ============================================
// OPTIMAL BREAKS — Share-track helpers
// Links públicos y canónicos para compartir una canción:
//  - 40 Breaks / New Releases (source 'chart' | 'featured') → /[lang]/charts
//    con ?week=<YYYY-MM-DD>&play=<source>:<uuid>. ChartView lo recoge y
//    arranca la cola del reproductor global en ese tema.
//  - Beatport Top (source 'beatport') → misma página donde vive la lista
//    (ficha de artista o sello), con ?play=beatport:<beatportId>. La URL
//    base se pasa como `pageHref` porque el ID de beatport es estable,
//    pero el "top" es de cada entidad.
// Vinyl (Retro Vinyl Picks): `?play=vinyl:<uuid>` en /charts — ChartView abre
// el acordeón del año, scroll y autoplay del embed YouTube de esa fila.
// ============================================

import type { Locale } from '@/lib/i18n-config'
import { playerDiag } from '@/lib/player-diag'
import { SITE_URL } from '@/lib/seo'
import type { BeatportTopTrack } from '@/types/database'

export type ShareTrackSource = 'chart' | 'featured' | 'beatport'

/** Metadatos para la story de Instagram cuando el tema no vive en chart_*_tracks
 *  (Top 10 Beatport). El cliente los manda a `/api/og/story` como fallback
 *  si el track ya no está en el Top 10 actual de la ficha. */
export type TrackStoryMeta = {
  title: string
  mix_name?: string | null
  artists?: string | null
  label?: string | null
  year?: number | null
  artwork_url?: string | null
}

export function trackStoryMeta(
  input: {
    title?: string | null
    mix_name?: string | null
    artists?: string | null
    label?: string | null
    year?: number | null
    artwork_url?: string | null
  },
): TrackStoryMeta | undefined {
  const title = (input.title || '').trim()
  if (!title) return undefined
  return {
    title,
    mix_name: input.mix_name ?? null,
    artists: input.artists ?? null,
    label: input.label ?? null,
    year: input.year ?? null,
    artwork_url: input.artwork_url ?? null,
  }
}

/** `artists/slug` o `labels/slug` extraído de un path de ficha con `?play=beatport:`. */
export function storyFromSharePath(path: string | null | undefined): string | null {
  if (!path) return null
  const pathOnly = path.split('?')[0]
  const m = /\/(artists|labels)\/([a-z0-9-]+)/i.exec(pathOnly)
  return m ? `${m[1].toLowerCase()}/${m[2]}` : null
}

export function appendTrackStoryMeta(
  params: URLSearchParams,
  meta: TrackStoryMeta | null | undefined,
): void {
  if (!meta?.title?.trim()) return
  params.set('title', meta.title.trim().slice(0, 90))
  const mix = (meta.mix_name || '').trim()
  if (mix) params.set('mix', mix.slice(0, 80))
  const artists = (meta.artists || '').trim()
  if (artists) params.set('artists', artists.slice(0, 160))
  const label = (meta.label || '').trim()
  if (label) params.set('label', label.slice(0, 80))
  if (meta.year && meta.year > 1900) params.set('year', String(meta.year))
  const art = (meta.artwork_url || '').trim()
  if (art && /^https?:\/\//i.test(art)) params.set('artwork', art.slice(0, 500))
}

/** Path relativo (no absoluto). Útil para `navigator.clipboard` y botones de compartir nativos. */
export function buildTrackSharePath(
  lang: Locale,
  source: 'chart' | 'featured',
  trackId: string,
  /** Si falta, se omite `week=`; ChartView resuelve la edición buscando el id. */
  weekDate?: string | null,
): string {
  const params = new URLSearchParams({
    play: `${source}:${trackId}`,
  })
  const w = (weekDate || '').trim()
  if (w) params.set('week', w)
  return `/${lang}/charts?${params.toString()}`
}

export function buildTrackShareUrl(
  lang: Locale,
  source: 'chart' | 'featured',
  trackId: string,
  weekDate?: string | null,
): string {
  return `${SITE_URL}${buildTrackSharePath(lang, source, trackId, weekDate)}`
}

/** Deep link a Retro Vinyl Picks en /charts (misma fila que `#chart-vinyl-row-`). */
export function buildVinylSharePath(lang: Locale, trackId: string): string {
  const params = new URLSearchParams({ play: `vinyl:${trackId}` })
  return `/${lang}/charts?${params.toString()}`
}

/** Extrae el ID numérico de un track Beatport desde su URL (.../track/<slug>/<id>). */
export function extractBeatportTrackId(url: string | null | undefined): string | null {
  if (!url) return null
  const m = url.match(/beatport\.com\/(?:[a-z]{2}\/)?track\/[^/]+\/(\d+)/i)
  return m ? m[1] : null
}

/**
 * Compone un path compartible para un track del Top Beatport de una ficha
 * (artista/sello). `pageHref` debe ser el path relativo de la ficha donde
 * vive la lista, por ejemplo `/es/artists/prodigy`. `beatportId` es el ID
 * numérico que extraemos de la `beatport_url` (`extractBeatportTrackId`).
 */
export function buildBeatportSharePath(
  pageHref: string,
  beatportId: string,
): string {
  const base = pageHref.split('#')[0].split('?')[0]
  const params = new URLSearchParams({ play: `beatport:${beatportId}` })
  return `${base}?${params.toString()}`
}

export function buildBeatportShareUrl(
  pageHref: string,
  beatportId: string,
): string {
  return `${SITE_URL}${buildBeatportSharePath(pageHref, beatportId)}`
}

export type BeatportShareOrigin = { kind: 'artist' | 'label'; slug: string }

/** Origen de ficha embebido en el snapshot de un save `beatport_top`. */
export function beatportShareOriginFromSnapshot(
  snap: { origin?: { kind?: unknown; slug?: unknown } } | Record<string, unknown> | null | undefined,
): BeatportShareOrigin | null {
  if (!snap || typeof snap !== 'object') return null
  const o = (snap as { origin?: unknown }).origin
  if (!o || typeof o !== 'object') return null
  const rec = o as { kind?: unknown; slug?: unknown }
  if (rec.kind !== 'artist' && rec.kind !== 'label') return null
  if (typeof rec.slug !== 'string' || !rec.slug.trim()) return null
  return { kind: rec.kind, slug: rec.slug.trim() }
}

/** ID numérico Beatport: URL canónica, o el `track_id` del save si es dígitos. */
export function resolveBeatportPlayId(
  beatportUrl: string | null | undefined,
  fallbackNumericId?: string | null,
): string | null {
  const fromUrl = extractBeatportTrackId(beatportUrl)
  if (fromUrl) return fromUrl
  const id = (fallbackNumericId || '').trim()
  return /^\d+$/.test(id) ? id : null
}

/** Deep-link interno al Top 10 de la ficha (`?play=beatport:<id>`). */
export function buildBeatportTopInternalPath(
  lang: Locale,
  origin: BeatportShareOrigin,
  beatportId: string,
): string {
  const folder = origin.kind === 'artist' ? 'artists' : 'labels'
  return buildBeatportSharePath(`/${lang}/${folder}/${origin.slug}`, beatportId)
}

/** Busca una fila del Top 10 Beatport por ID numérico estable. */
export function findBeatportTopTrackById(
  tracks: BeatportTopTrack[] | null | undefined,
  beatportId: string,
): BeatportTopTrack | undefined {
  const id = beatportId.trim()
  if (!id) return undefined
  return (tracks ?? []).find((t) => extractBeatportTrackId(t.beatport_url) === id)
}

/** Path relativo sin prefijo `/{lang}` — para `detailPageMetadata`. */
export function beatportTrackDetailPath(
  folder: 'artists' | 'labels',
  slug: string,
  beatportId: string,
): string {
  const params = new URLSearchParams({ play: `beatport:${beatportId}` })
  return `/${folder}/${slug}?${params.toString()}`
}

/** Título, descripción y carátula OG de un track del Top Beatport. */
export function beatportTrackOpenGraphCopy(
  track: BeatportTopTrack,
  lang: Locale,
): { pageTitle: string; description: string; artworkUrl: string | null } {
  const artistsStr = track.artists.map((a) => a.name).filter(Boolean).join(', ')
  const pageTitle = `${track.title}${track.mix_name ? ` (${track.mix_name})` : ''} — ${artistsStr}`
  const bits: string[] = []
  if (track.label) bits.push(track.label)
  const rd = (track.release_date || '').trim().slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(rd)) {
    bits.push(rd)
  } else if (track.release_year && track.release_year > 0) {
    bits.push(String(track.release_year))
  }
  const listenPrefix =
    lang === 'es' ? 'Escucha este track en Optimal Breaks' : 'Listen to this track on Optimal Breaks'
  const description = bits.length ? `${listenPrefix} · ${bits.join(' · ')}.` : `${listenPrefix}.`
  return {
    pageTitle,
    description,
    artworkUrl: publicOgArtworkUrl(track.artwork_url),
  }
}

/**
 * El buscador (⌘K) reescribe la URL cuando el resultado cae en la página
 * que ya está abierta. Next no dispara `hashchange` (`pushState`) y trata
 * dos `/charts?play=1#…` como la misma ruta: el deep-link solo corría al
 * montar, así que el segundo tema —sobre todo en la misma semana— no abría
 * el play. Quien escucha el deep-link se suscribe a este evento.
 */
export const SEARCH_NAV_EVENT = 'ob-search-nav'

/** `true` si el destino es esta misma página y ya se avisó a los listeners. */
export function publishSearchNavigation(href: string): boolean {
  if (typeof window === 'undefined') return false
  let url: URL
  try {
    url = new URL(href, window.location.href)
  } catch {
    return false
  }
  if (url.origin !== window.location.origin) return false
  if (url.pathname !== window.location.pathname) return false
  const next = `${url.pathname}${url.search}${url.hash}`
  window.history.pushState(window.history.state, '', next)
  window.dispatchEvent(new Event(SEARCH_NAV_EVENT))
  return true
}

/**
 * Parseo defensivo de `?play=`:
 * - `"1"` → play legacy del buscador global (⌘K) en ChartView.
 * - `"chart:<uuid>"` / `"featured:<uuid>"` → aterriza en una fila de un chart.
 * - `"beatport:<digits>"` → aterriza en una fila del Top 10 de la ficha actual.
 * - `"vinyl:<uuid>"` → fila Retro Vinyl en /charts.
 * - Cualquier otra cosa → `null` (se ignora, no crashea).
 */
export function parsePlayParam(
  value: string | null | undefined,
):
  | { kind: 'legacy' }
  | { kind: 'track'; source: 'chart' | 'featured'; id: string }
  | { kind: 'vinyl'; id: string }
  | { kind: 'beatport'; id: string }
  | null {
  if (!value) return null
  if (value === '1') return { kind: 'legacy' }
  const chart = /^(chart|featured):([0-9a-f-]{6,})$/i.exec(value)
  if (chart) {
    return { kind: 'track', source: chart[1].toLowerCase() as 'chart' | 'featured', id: chart[2] }
  }
  const vinyl = /^vinyl:([0-9a-f-]{6,})$/i.exec(value)
  if (vinyl) return { kind: 'vinyl', id: vinyl[1] }
  const bp = /^beatport:(\d{3,})$/i.exec(value)
  if (bp) return { kind: 'beatport', id: bp[1] }
  return null
}

/** El admin acaba de quitar un tema: las listas lo sacan sin recargar. */
export const TRACK_REMOVED_EVENT = 'ob-track-removed'

export function notifyTrackRemoved(play: string): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(TRACK_REMOVED_EVENT, { detail: { play } }))
}

export function playFromTrackRemovedEvent(event: Event): string | null {
  const play = (event as CustomEvent<{ play?: unknown }>).detail?.play
  return typeof play === 'string' && play.trim() ? play.trim() : null
}

/** ¿Esta fila es el tema que el admin acaba de quitar? */
export function removedPlayHitsCatalogRow(
  play: string,
  row: { id?: string | null; source?: string | null; linkUrl?: string | null },
): boolean {
  const parsed = parsePlayParam(play)
  if (!parsed || parsed.kind === 'legacy') return false
  if (parsed.kind === 'beatport') {
    return extractBeatportTrackId(row.linkUrl) === parsed.id
  }
  if (!row.id || row.id !== parsed.id) return false
  if (parsed.kind === 'vinyl') return !row.source || row.source === 'vinyl'
  return !row.source || row.source === parsed.source
}

/**
 * Reescribe la URL de artwork de un track a una resolución apta para OG en
 * redes (mínimo 600×315 según Facebook; recomendado ≥1200×1200).
 *
 * Beatport sirve sus artworks con el patrón
 *   `https://geo-media.beatport.com/image_size/<W>x<H>/<uuid>.jpg`
 * y por defecto se guarda el thumbnail `250x250` en `chart_*.artwork_url`.
 * Esa imagen es DEMASIADO PEQUEÑA para Facebook/WhatsApp y la previsualización
 * cae al fallback (sin imagen del track). Aquí la reescribimos a 1400×1400,
 * tamaño que Beatport sí ofrece. Para URLs de otras fuentes se devuelve la
 * URL tal cual (no se intenta adivinar).
 */
export function upscaleTrackArtworkForOg(
  rawUrl: string | null | undefined,
): string | null {
  const u = rawUrl?.trim()
  if (!u) return null
  // Beatport: image_size/<NxN>/...  →  image_size/1400x1400/...
  if (/geo-media\.beatport\.com/i.test(u)) {
    const replaced = u.replace(/image_size\/\d+x\d+\//i, 'image_size/1400x1400/')
    return replaced
  }
  return u
}

/**
 * URL para `<meta property="og:image">`: Facebot no suele poder descargar
 * `geo-media.beatport.com` directo; sirve misma JPEG vía `/api/og/image-proxy`.
 */
export function publicOgArtworkUrl(rawUrl: string | null | undefined): string | null {
  const u = upscaleTrackArtworkForOg(rawUrl)?.trim()
  if (!u) return null
  if (/geo-media\.beatport\.com/i.test(u) || /i\.discogs\.com/i.test(u)) {
    return `${SITE_URL}/api/og/image-proxy?${new URLSearchParams({ src: u })}`
  }
  return u
}

/**
 * Portada de quincena/trimestre: las tres primeras carátulas en tercios,
 * un solo JPEG (Facebook/WhatsApp no pintan un collage en CSS).
 */
export function publicOgThirdsUrl(rawUrls: Array<string | null | undefined>): string | null {
  const urls: string[] = []
  for (const raw of rawUrls) {
    const u = upscaleTrackArtworkForOg(raw)?.trim()
    if (!u || urls.includes(u)) continue
    urls.push(u)
    if (urls.length >= 3) break
  }
  if (urls.length === 0) return null
  if (urls.length === 1) return publicOgArtworkUrl(urls[0])
  const params = new URLSearchParams()
  for (const u of urls) params.append('src', u)
  return `${SITE_URL}/api/og/image-proxy?${params}`
}

/** Clave normalizada para emparejar nombres de sello/artista en mapas de BD. */
export function normalizeCatalogNameKey(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function youtubeVideoIdFromUrl(youtubeUrl: string | null | undefined): string | null {
  const yt = (youtubeUrl || '').trim()
  if (!yt) return null
  const patterns = [
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  ]
  for (const re of patterns) {
    const m = yt.match(re)
    if (m) return m[1]
  }
  return null
}

export function youtubeThumbnailFromUrl(youtubeUrl: string | null | undefined): string | null {
  const id = youtubeVideoIdFromUrl(youtubeUrl)
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null
}

/** Carátula Discogs servida bajo nuestro dominio (evita bloqueos en `<img>` del navegador). */
export function proxyDiscogsArtworkForDisplay(rawUrl: string | null | undefined): string | null {
  const u = (rawUrl || '').trim()
  if (!u) return null
  if (/i\.discogs\.com/i.test(u)) {
    return `/api/og/image-proxy?${new URLSearchParams({ src: u })}`
  }
  return u
}

/** Beatport (y Discogs) vía `/api/og/image-proxy`; Beatport se sube a 1400×1400. */
export function proxyCatalogArtworkForDisplay(rawUrl: string | null | undefined): string | null {
  const raw = (rawUrl || '').trim()
  if (!raw) return null
  const u = upscaleTrackArtworkForOg(raw) || raw
  if (/geo-media\.beatport\.com/i.test(u) || /i\.discogs\.com/i.test(u)) {
    return `/api/og/image-proxy?${new URLSearchParams({ src: u })}`
  }
  return u
}

/** Orden: carátula → logo sello → miniatura YouTube. */
export function vinylArtworkCandidates(
  artworkUrl: string | null | undefined,
  youtubeUrl: string | null | undefined,
  label: string | null | undefined,
  labelImageMap?: Record<string, string>,
): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const push = (u: string | null | undefined) => {
    const s = (u || '').trim()
    if (!s || seen.has(s)) return
    seen.add(s)
    out.push(s)
  }
  push(proxyDiscogsArtworkForDisplay(artworkUrl))
  const labelKey = normalizeCatalogNameKey(label || '')
  if (labelKey && labelImageMap?.[labelKey]) push(labelImageMap[labelKey])
  push(youtubeThumbnailFromUrl(youtubeUrl))
  return out
}

export function vinylArtworkUseNativeImg(src: string): boolean {
  return src.startsWith('/api/og/') || /i\.ytimg\.com/i.test(src) || /i\.discogs\.com/i.test(src)
}

/** Clave canónica para deduplicar vinilos (misma lógica que scripts/chart-vinyl-track-key.mjs). */
export function vinylTrackDedupKey(
  title: string | null | undefined,
  mixName: string | null | undefined,
  artists: { name?: string }[] | null | undefined,
): string {
  const norm = (s: string) =>
    (s || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '')
      .trim()
  const normTitle = (t: string) => {
    let n = norm(t)
    if (n.startsWith('the')) n = n.slice(3)
    return n
  }
  const normMix = (m: string) => {
    const n = norm(m)
    if (!n || n === 'originalmix' || n === 'original') return ''
    return n
  }
  const a = (artists || [])
    .map((x) => norm(x?.name || ''))
    .filter(Boolean)
    .sort()
    .join(',')
  return `${a}::${normTitle(title || '')}::${normMix(mixName || '')}`
}

/**
 * Identidad de fila de vinilo. Misma regla que `vinylIdentityKey` en
 * `scripts/lib/chart-vinyl-track-key.mjs`: primero el id de YouTube, y si no
 * hay vídeo, título + mix + artistas.
 *
 * Vive aquí (import estático) porque el chat editorial corre en Vercel: un
 * `import()` con ruta calculada hacia el `.mjs` de scripts revienta con
 * «Cannot find module as expression is too dynamic» y el Confirmar no guarda.
 */
export function vinylIdentityKey(row: {
  youtube_url?: string | null
  title?: string | null
  mix_name?: string | null
  artists?: { name?: string }[] | string[] | null
}): string {
  const s = String(row?.youtube_url || '').trim()
  const m = s.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([A-Za-z0-9_-]{11})/i,
  )
  if (m?.[1]) return `yt:${m[1].toLowerCase()}`
  const artists = (row?.artists || []).map((x) =>
    typeof x === 'string' ? { name: x } : { name: x?.name || '' },
  )
  return vinylTrackDedupKey(row?.title, row?.mix_name, artists)
}

export function vinylRowDisplayScore(track: {
  artwork_url?: string | null
  youtube_url?: string | null
  format?: string | null
  discogs_url?: string | null
}): number {
  let s = 0
  if ((track.artwork_url || '').trim()) s += 8
  if ((track.youtube_url || '').trim()) s += 4
  const fmt = (track.format || '').replace(/\s+/g, '')
  if (!/whitelabel|testpressing|promo|singlesided|unofficial|reissue/i.test(fmt)) s += 2
  if ((track.discogs_url || '').trim()) s += 1
  return s
}

/** OG de vinilo: carátula Discogs (proxy) o miniatura YouTube si no hay artwork. */
export function vinylOgArtworkUrl(
  artworkUrl: string | null | undefined,
  youtubeUrl: string | null | undefined,
): string | null {
  const fromArt = publicOgArtworkUrl(artworkUrl)
  if (fromArt) return fromArt
  return publicOgArtworkUrl(youtubeThumbnailFromUrl(youtubeUrl))
}

/** Hoy en el calendario de Madrid, `YYYY-MM-DD`. */
export function madridCalendarDate(now = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' })
}

/**
 * El tema ya está en la lista pero Beatport aún no lo ha publicado.
 * Se deriva de la fecha: el día del release el destaque desaparece solo.
 */
export function isAdvanceRelease(
  releaseDate: string | null | undefined,
  today = madridCalendarDate(),
): boolean {
  const d = (releaseDate || '').trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false
  return d > today
}

/** Días desde el lanzamiento a partir de los cuales el tema deja de ser novedad (~5 meses). */
const NEW_RELEASE_DAYS = 150

/**
 * Estado del tema para los vídeos R/F y su texto: por salir, novedad o archivo.
 * `days`: días desde el lanzamiento (negativo = faltan); null con solo el año.
 */
export type ReleaseBadge = {
  word: string
  sub: string
  tone: 'soon' | 'new' | 'archive'
  days: number | null
}

/**
 * Estado según la fecha de lanzamiento (calendario de Madrid, como los
 * adelantos de /charts): por salir, novedad (≤ 150 días) o de archivo.
 * Con solo el año, únicamente un año anterior al actual es «de archivo».
 */
export function releaseBadge(
  iso: string | null | undefined,
  year?: number | null,
  today = madridCalendarDate(),
): ReleaseBadge | null {
  const d = (iso || '').trim().slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86_400_000)
    if (!Number.isFinite(days)) return null
    if (days < 0) {
      const left = -days
      return { word: 'COMING SOON', sub: left === 1 ? 'OUT TOMORROW' : `OUT IN ${left} DAYS`, tone: 'soon', days }
    }
    if (days <= NEW_RELEASE_DAYS) {
      return { word: 'NEW RELEASE', sub: days === 0 ? 'OUT TODAY' : 'OUT NOW', tone: 'new', days }
    }
    return { word: 'ARCHIVE PICK', sub: `FROM ${d.slice(0, 4)}`, tone: 'archive', days }
  }
  if (year && year > 1900 && year < Number(today.slice(0, 4))) {
    return { word: 'ARCHIVE PICK', sub: `FROM ${year}`, tone: 'archive', days: null }
  }
  return null
}

/** Día del adelanto para el banner, p. ej. «12 oct 2026». */
export function formatAdvanceReleaseDay(releaseDate: string, lang: 'en' | 'es'): string {
  const d = releaseDate.trim().slice(0, 10)
  const [y, m, day] = d.split('-').map((n) => parseInt(n, 10))
  if (!y || !m || !day) return d
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, day)))
}

/** Preferencia: fecha completa YYYY-MM-DD; si no, año solo como string. */
export function formatTrackReleaseDisplay(
  releaseDate: string | null | undefined,
  releaseYear: number | null | undefined,
): string | null {
  const d = (releaseDate || '').trim().slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d
  if (releaseYear != null && releaseYear > 0) return String(releaseYear)
  return null
}

/** Año natural para filtros / orden: desde release_date o release_year. */
export function effectiveReleaseYear(
  releaseDate: string | null | undefined,
  releaseYear: number | null | undefined,
): number | null {
  const d = (releaseDate || '').trim().slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const y = parseInt(d.slice(0, 4), 10)
    return Number.isFinite(y) && y >= 1970 && y <= 2100 ? y : null
  }
  if (releaseYear != null && releaseYear > 0) return releaseYear
  return null
}

/**
 * Marca de tiempo UTC para ordenar por lanzamiento (más reciente = mayor número).
 * Con `YYYY-MM-DD` usa el día; con solo año usa 15-jun de ese año para encajar con fechas del mismo año.
 * Sin fecha → 0 (van al final al ordenar descendente).
 */
export function releaseSortTimestampMs(
  releaseDate: string | null | undefined,
  releaseYear: number | null | undefined,
): number {
  const d = (releaseDate || '').trim().slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const y = parseInt(d.slice(0, 4), 10)
    const mo = parseInt(d.slice(5, 7), 10) - 1
    const day = parseInt(d.slice(8, 10), 10)
    if (
      Number.isFinite(y) &&
      Number.isFinite(mo) &&
      Number.isFinite(day) &&
      y >= 1970 &&
      y <= 2100 &&
      mo >= 0 &&
      mo <= 11 &&
      day >= 1 &&
      day <= 31
    ) {
      const t = Date.UTC(y, mo, day, 12, 0, 0)
      return Number.isFinite(t) ? t : 0
    }
  }
  if (releaseYear != null && releaseYear > 0 && releaseYear >= 1970 && releaseYear <= 2100) {
    return Date.UTC(releaseYear, 5, 15, 12, 0, 0)
  }
  return 0
}

// ─── Social share (client-safe: solo llamar desde componentes 'use client') ───

/** Path relativo (`/es/artists/foo`) o URL absoluta → URL canónica para compartir. */
export function buildAbsoluteShareUrl(pathOrUrl: string): string {
  const raw = pathOrUrl.trim()
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw
  const path = raw.startsWith('/') ? raw : `/${raw}`
  return `${SITE_URL.replace(/\/$/, '')}${path}`
}

/**
 * Copia texto al portapapeles; devuelve true solo si de verdad se copió.
 * Tras un render largo el navegador puede negarse (pestaña sin foco, gesto
 * caducado): `execCommand` entonces devuelve false sin lanzar. Hasta el
 * 22 dic 2026 eso contaba como copiado y se pegaba el texto anterior.
 */
export async function copyShareLink(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch { /* fallback abajo */ }
  }
  if (typeof document === 'undefined') return false
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

// ─── Entrega de los vídeos IG / R / F ───
// Un solo sitio para los tres botones (`TrackShareButton`, `VideoShareButtons`,
// `ShareButtons`): compartir o descargar, avisar de lo que falló y apuntar el
// resultado. Cada botón conserva su estado; lo que se repetía vive aquí.

/**
 * Límite de espera para una petición de los botones: pasado ese tiempo el
 * `fetch` falla con `TimeoutError` y el botón lo dice, en vez de quedarse
 * girando. Un navegador sin `AbortSignal.timeout` sigue sin límite.
 */
export function shareTimeout(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(ms)
    : undefined
}

/** Descarga un archivo generado en el navegador. */
export function downloadShareBlob(blob: Blob, name: string): void {
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 4000)
}

/** El sistema puede abrir el menú de compartir con este archivo (móvil). */
export function canShareVideoFile(file: File): boolean {
  try {
    return !!navigator.canShare?.({ files: [file] })
  } catch {
    return false
  }
}

/**
 * Tras un render largo el gesto del clic ya caducó y el navegador rechaza
 * `navigator.share`: el archivo se guarda y se pide un segundo toque.
 */
export function shareNeedsSecondTap(file: File): boolean {
  const nav = navigator as Navigator & { userActivation?: { isActive: boolean } }
  return canShareVideoFile(file) && !nav.userActivation?.isActive
}

/** Menú de compartir (móvil → Instagram) o descarga (escritorio). Cancelar no es un error. */
export async function shareFileOrDownload(file: File, title: string, text?: string | null): Promise<void> {
  if (canShareVideoFile(file)) {
    try {
      await navigator.share({ files: [file], title, ...(text ? { text } : {}) })
    } catch {
      /* cancelado */
    }
    return
  }
  downloadShareBlob(file, file.name)
}

/** Motivo de un fallo, en una frase que se pueda leer y repetir. */
export function shareErrorReason(err: unknown, es: boolean): string {
  const name = err instanceof Error ? err.name : ''
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  if (name === 'TimeoutError' || name === 'AbortError') {
    return es ? 'La web ha tardado demasiado en responder.' : 'The site took too long to answer.'
  }
  if (/^(reel data|video data|story)\b/.test(msg)) {
    const status = /\b(\d{3})\b/.exec(msg)?.[1]
    if (status === '401' || status === '403') {
      return es ? 'La sesión ha caducado: entra otra vez y repite.' : 'The session expired: sign in again and retry.'
    }
    return es
      ? `No se han podido leer los datos para el vídeo (error ${status ?? 'desconocido'}).`
      : `The video data could not be read (error ${status ?? 'unknown'}).`
  }
  if (name === 'TypeError' && /fetch|network|load failed/i.test(msg)) {
    return es ? 'No hay conexión con la web.' : 'There is no connection to the site.'
  }
  if (name === 'RangeError' || name === 'QuotaExceededError' || /memory|allocation/i.test(msg)) {
    return es
      ? 'El navegador se ha quedado sin memoria. Cierra otras pestañas o genera el vídeo desde el ordenador.'
      : 'The browser ran out of memory. Close other tabs or generate the video on a computer.'
  }
  return msg ? msg.slice(0, 200) : es ? 'Error sin mensaje.' : 'Error with no message.'
}

/**
 * Aviso en pantalla, sin bloquear (un `alert` se come el gesto de compartir).
 * Se queda hasta que se cierra. Con `copyText` lleva un botón que copia el
 * texto del post: ese clic es un gesto nuevo y el navegador ya lo permite.
 */
export function shareNotice(opts: {
  es: boolean
  tone: 'error' | 'warn'
  title: string
  lines?: string[]
  copyText?: string | null
  /** Texto del botón de copiar. Por defecto, «Copiar texto del post». */
  copyLabel?: string
}): void {
  if (typeof document === 'undefined') return
  document.getElementById('ob-share-notice')?.remove()
  const box = document.createElement('div')
  box.id = 'ob-share-notice'
  box.setAttribute('role', 'alert')
  box.style.cssText = [
    'position:fixed',
    'left:50%',
    'bottom:calc(16px + env(safe-area-inset-bottom, 0px))',
    'transform:translateX(-50%)',
    'z-index:400',
    'width:min(560px, calc(100vw - 24px))',
    'max-height:70vh',
    'overflow:auto',
    'background:#1a1a1a',
    'color:#fff',
    `border:3px solid ${opts.tone === 'error' ? '#d62828' : '#f7e733'}`,
    'padding:14px 16px',
    "font-family:'Courier Prime', monospace",
    'font-size:13px',
    'line-height:1.45',
    'box-shadow:6px 6px 0 rgba(0,0,0,.4)',
    'text-align:left',
  ].join(';')
  const title = document.createElement('div')
  title.textContent = opts.title
  title.style.cssText = 'font-weight:700;margin-bottom:6px'
  box.appendChild(title)
  for (const line of opts.lines ?? []) {
    const p = document.createElement('div')
    p.textContent = line
    p.style.cssText = 'margin-top:4px'
    box.appendChild(p)
  }
  const row = document.createElement('div')
  row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:12px'
  const button = (label: string) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    b.style.cssText =
      "font:inherit;font-weight:700;padding:8px 12px;border:2px solid #fff;background:transparent;color:#fff;cursor:pointer"
    row.appendChild(b)
    return b
  }
  const text = opts.copyText
  if (text) {
    const copy = button(opts.copyLabel || (opts.es ? 'Copiar texto del post' : 'Copy post text'))
    copy.style.background = '#f7e733'
    copy.style.borderColor = '#f7e733'
    copy.style.color = '#1a1a1a'
    copy.onclick = async () => {
      if (await copyShareLink(text)) {
        copy.textContent = opts.es ? 'Copiado ✓' : 'Copied ✓'
        return
      }
      // Ni con el gesto: el texto queda a la vista para copiarlo a mano.
      if (box.querySelector('textarea')) return
      const area = document.createElement('textarea')
      area.value = text
      area.readOnly = true
      area.style.cssText = 'width:100%;height:160px;margin-top:10px;font:inherit;color:#1a1a1a;background:#e8dcc8;padding:8px'
      box.appendChild(area)
      area.select()
    }
  }
  button(opts.es ? 'Cerrar' : 'Close').onclick = () => box.remove()
  box.appendChild(row)
  document.body.appendChild(box)
}

/**
 * Cierre de un IG / R / F: apunta el resultado en el diagnóstico
 * (`player_diagnostics`, eventos `share_video_ok` / `share_video_err`) y, si
 * algo no salió como debía, lo dice en pantalla. Un vídeo sin pegas no avisa.
 */
export function reportShareVideo(o: {
  es: boolean
  button: 'reel' | 'facebook' | 'story'
  /** Qué se generaba (`track`, `dia-2026-12-21`, `top100`…). Solo para el registro. */
  what: string
  ms: number
  result?: { blob?: Blob; ext?: string; audioMissing?: boolean; artMissing?: number; factoryMissing?: boolean } | null
  caption?: string | null
  /** false = el navegador no dejó copiar. null = se copia en el segundo toque. */
  copied?: boolean | null
  captionSource?: 'ai' | 'template' | null
  /** Tras un fallo, el siguiente toque reutiliza los fragmentos de audio ya elegidos. */
  keptAudio?: boolean
  error?: unknown
}): void {
  const name = o.button === 'reel' ? 'reel' : o.button === 'facebook' ? (o.es ? 'vídeo' : 'video') : 'Story'
  const failed = o.error !== undefined
  const art = o.result?.artMissing ?? 0
  playerDiag(failed ? 'share_video_err' : 'share_video_ok', {
    button: o.button,
    what: o.what.slice(0, 80),
    ms: Math.round(o.ms),
    ext: o.result?.ext,
    mb: o.result?.blob ? Math.round((o.result.blob.size / 1_048_576) * 10) / 10 : undefined,
    muted: o.result?.audioMissing ? true : undefined,
    art_missing: art || undefined,
    factory_missing: o.result?.factoryMissing ? true : undefined,
    copied: o.copied ?? undefined,
    caption: o.captionSource ?? undefined,
    err_name: failed && o.error instanceof Error ? o.error.name : undefined,
    err: failed ? (o.error instanceof Error ? o.error.message : String(o.error)).slice(0, 200) : undefined,
  })
  if (failed) {
    shareNotice({
      es: o.es,
      tone: 'error',
      title: o.es ? `No se ha podido generar el ${name}.` : `The ${name} could not be generated.`,
      lines: [
        shareErrorReason(o.error, o.es),
        o.keptAudio
          ? (o.es ? 'Vuelve a pulsar el botón: los fragmentos de audio que elegiste se conservan.' : 'Press the button again: the audio fragments you picked are kept.')
          : (o.es ? 'Vuelve a pulsar el botón.' : 'Press the button again.'),
      ],
    })
    return
  }
  const lines: string[] = []
  // La Story copia el enlace del tema (va en el sticker de enlace); R y F, el texto del post.
  const story = o.button === 'story'
  if (o.result?.factoryMissing) {
    lines.push(
      o.es
        ? 'El vídeo hecho en la fábrica no se ha podido descargar: este es el del navegador, sin su música. Vuelve a pulsar para intentarlo otra vez.'
        : 'The factory-made video could not be downloaded: this is the browser one, without its music. Press again to retry.',
    )
  }
  if (art > 0) {
    lines.push(
      o.es
        ? `${art === 1 ? 'Una carátula no se ha podido cargar' : `${art} carátulas no se han podido cargar`}: en su sitio sale un hueco. Genéralo otra vez antes de publicarlo.`
        : `${art === 1 ? 'One cover could not be loaded' : `${art} covers could not be loaded`}: a blank box shows in its place. Generate it again before posting.`,
    )
  }
  if (o.result?.audioMissing) {
    lines.push(
      o.es
        ? 'Este navegador no ha podido meter el audio: el vídeo sale mudo. Prueba en Chrome o desde el ordenador.'
        : 'This browser could not add the audio: the video is silent. Try Chrome or a computer.',
    )
  }
  if (o.copied === false) {
    lines.push(
      o.es
        ? `${story ? 'El enlace del tema' : 'El texto del post'} no se ha copiado: el navegador lo ha bloqueado. Cópialo con el botón de abajo.`
        : `The ${story ? 'track link' : 'post text'} was not copied: the browser blocked it. Copy it with the button below.`,
    )
  }
  if (o.captionSource === 'template') {
    lines.push(
      o.es
        ? 'El texto es el de plantilla: el redactor no ha respondido a tiempo.'
        : 'The text is the template one: the writer did not answer in time.',
    )
  }
  if (!lines.length) return
  shareNotice({
    es: o.es,
    tone: 'warn',
    title: o.es ? `El ${name} está hecho, con avisos.` : `The ${name} is done, with warnings.`,
    lines,
    copyText: o.copied === false ? o.caption : null,
    copyLabel: story ? (o.es ? 'Copiar enlace' : 'Copy link') : undefined,
  })
}

/** Facebook: popup con tamaño fijo; si el navegador lo bloquea (o devuelve about:blank), caer a pestaña nueva. */
export function openFacebookShareDialog(
  fullUrl: string,
  e?: { preventDefault(): void },
): void {
  e?.preventDefault()
  if (typeof window === 'undefined') return

  const href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(fullUrl)}`
  const width = 626
  const height = 436
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))
  const features = `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,resizable=yes`
  const popup = window.open(href, 'fb_share', features)

  if (popup == null) {
    window.open(href, '_blank', 'noopener,noreferrer')
    return
  }

  try {
    popup.opener = null
    if (popup.location.href === 'about:blank') {
      popup.close()
      window.open(href, '_blank', 'noopener,noreferrer')
    }
  } catch {
    // Navegó a facebook.com (cross-origin): popup OK.
  }
}

// ---------------------------------------------------------------------------
// Texto del post para los vídeos R (reel) y F (Facebook)
// ---------------------------------------------------------------------------
// Instagram y Facebook ignoran el texto que llega con un vídeo compartido, así
// que este texto se COPIA al portapapeles al compartir/descargar: el admin solo
// tiene que pegarlo en el pie del post. En apps que sí lo aceptan (WhatsApp,
// Telegram…) va también en `navigator.share({ text })`.

export type VideoCaptionData = {
  title: string
  artists: string
  label?: string | null
  releaseDate?: string | null
  year?: number | null
  bpm?: number | null
  musicKey?: string | null
  /** El tema entero se oye en la web (exclusiva), no es un preview. */
  fullTrack?: boolean
}

function captionDate(iso: string, lang: Locale): { text: string; future: boolean } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  if (!m) return null
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12))
  if (Number.isNaN(d.getTime())) return null
  const text = d.toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return { text, future: m[0] > new Date().toISOString().slice(0, 10) }
}

/**
 * Plantilla (sin IA) del texto del vídeo de un tema, en párrafos cortos:
 * gancho según el estado (por salir / novedad / archivo, mismo cálculo que el
 * adhesivo del vídeo), datos, por qué escucharlo, línea para DJs, pregunta,
 * enlace y 5 hashtags. `platform` decide el enlace: Instagram (no clicable en
 * reels) → «enlace en la bio»; Facebook → la URL del tema.
 */
export function buildVideoCaption(
  d: VideoCaptionData,
  opts: { lang: Locale; url: string; platform: 'instagram' | 'facebook' },
): string {
  const es = opts.lang === 'es'
  const title = d.title.trim()
  const artists = d.artists.trim()
  const label = (d.label || '').trim()
  const date = d.releaseDate ? captionDate(d.releaseDate, opts.lang) : null
  const status = releaseBadge(d.releaseDate, d.year)
  const tone = status?.tone ?? null
  const q = es ? `«${title}»` : `“${title}”`
  const who = artists ? (es ? ` de ${artists}` : ` by ${artists}`) : ''

  const hook =
    tone === 'soon'
      ? es
        ? `⏳ Aún no ha salido y ya lo tenemos en el radar: ${q}${who}.`
        : `⏳ Not out yet and already on our radar: ${q}${who}.`
      : tone === 'new'
        ? es
          ? `🔥 Recién salido del horno: ${q}${who}.`
          : `🔥 Fresh out: ${q}${who}.`
        : tone === 'archive'
          ? es
            ? `📼 Rescatado del archivo: ${q}${who}.`
            : `📼 Pulled from the archive: ${q}${who}.`
          : es
            ? `🔥 Temazo para tu próxima sesión: ${q}${who}.`
            : `🔥 A banger for your next set: ${q}${who}.`

  let facts = ''
  if (date) {
    facts = es
      ? `${date.future ? 'Sale el' : 'Salió el'} ${date.text}${label ? ` en ${label}` : ''}.`
      : `${date.future ? 'Out on' : 'Released on'} ${date.text}${label ? ` via ${label}` : ''}.`
  } else if (d.year) {
    facts = es ? `Del año ${d.year}${label ? `, en ${label}` : ''}.` : `From ${d.year}${label ? `, on ${label}` : ''}.`
  } else if (label) {
    facts = es ? `En ${label}.` : `On ${label}.`
  }
  if (status?.tone === 'soon' && status.days != null) {
    const left = -status.days
    facts += es
      ? left === 1 ? ' Mañana ya está en la calle.' : ` Quedan ${left} días.`
      : left === 1 ? ' It drops tomorrow.' : ` ${left} days to go.`
  } else if (status?.tone === 'new' && status.days != null) {
    const n = status.days
    facts += es
      ? n <= 1 ? ' Acaba de salir.' : n <= 13 ? ` Lleva ${n} días en la calle.` : ` Lleva ${Math.round(n / 7)} semanas en la calle.`
      : n <= 1 ? ' Just landed.' : n <= 13 ? ` Out for ${n} days.` : ` Out for ${Math.round(n / 7)} weeks.`
  }

  const why = d.fullTrack
    ? es
      ? 'Este no es un preview: el tema entero se oye en Optimal Breaks, de principio a fin y gratis. Abre el enlace y escúchalo completo.'
      : 'This is not a preview: the full track streams on Optimal Breaks, start to finish, free. Open the link and hear the whole thing.'
    : tone === 'soon'
      ? es
        ? 'Apunta la fecha: el día que salga lo tendrás en Optimal Breaks con su preview y los enlaces a las tiendas y plataformas. Guarda este reel para que no se te pase.'
        : 'Mark the date: the day it drops you will find it on Optimal Breaks with its preview and links to stores and streaming. Save this reel so you do not miss it.'
      : tone === 'new'
        ? es
          ? 'Ya está en nuestras New Releases, la selección semanal de breakbeat que hacemos tema a tema. Escúchalo, guárdalo en Mis Tracks y súmale un voto en el Top 100 de la comunidad.'
          : 'It is already in our New Releases, the weekly breakbeat selection we curate track by track. Give it a listen, save it to My Tracks and push it up the community Top 100.'
        : tone === 'archive'
          ? es
            ? 'No todo lo bueno es nuevo. Lo sacamos del archivo porque sigue funcionando en pista como el primer día: breaks de los que no caducan.'
            : 'Not everything good is new. We pulled it from the archive because it still works on the floor like day one: breaks that never expire.'
          : es
            ? 'Seleccionado por Optimal Breaks, la web del breakbeat: escúchalo, guárdalo y compártelo con quien tenga que oírlo.'
            : 'Picked by Optimal Breaks, the home of breakbeat: listen, save it and send it to whoever needs to hear it.'

  const tech = [d.bpm ? `${Math.round(d.bpm)} BPM` : '', (d.musicKey || '').trim()].filter(Boolean).join(' · ')
  const djs = tech ? (es ? `🎛️ Para DJs: ${tech}.` : `🎛️ For DJs: ${tech}.`) : ''

  const ask =
    tone === 'soon'
      ? es
        ? '¿Lo meterás en tu set en cuanto salga? Cuéntanoslo 👇'
        : 'Will it go straight into your set? Tell us 👇'
      : tone === 'archive'
        ? es
          ? '¿Lo pinchabas o lo bailabas en su día? Te leemos 👇'
          : 'Did you play it or dance to it back then? Tell us 👇'
        : es
          ? '¿Qué te parece? Etiqueta a quien tiene que escucharlo 👇'
          : 'What do you think? Tag someone who needs to hear it 👇'

  const listen = d.fullTrack
    ? opts.platform === 'instagram'
      ? es
        ? '🎧 Tema entero y gratis en Optimal Breaks: enlace en la bio.'
        : '🎧 Full track, free, on Optimal Breaks: link in bio.'
      : es
        ? `🎧 Tema entero y gratis en Optimal Breaks: ${opts.url}`
        : `🎧 Full track, free, on Optimal Breaks: ${opts.url}`
    : opts.platform === 'instagram'
      ? es
        ? '🎧 Escúchalo en Optimal Breaks: enlace en la bio.'
        : '🎧 Listen on Optimal Breaks: link in bio.'
      : es
        ? `🎧 Escúchalo en Optimal Breaks: ${opts.url}`
        : `🎧 Listen on Optimal Breaks: ${opts.url}`

  // Instagram: máx. 5 hashtags y nunca de artistas ni sellos (los etiqueta el admin).
  const tags =
    tone === 'soon'
      ? ['#breakbeat', '#breaks', '#comingsoon', '#newmusic', '#dj']
      : tone === 'archive'
        ? ['#breakbeat', '#breaks', '#throwback', '#electronicmusic', '#dj']
        : ['#breakbeat', '#breaks', '#newmusic', '#newrelease', '#dj']

  return [hook, facts.trim(), '', why, djs ? '' : null, djs, '', ask, '', listen, '', tags.join(' ')]
    .filter((l): l is string => l != null)
    .filter((l, i, arr) => !(l === '' && (i === 0 || arr[i - 1] === '')))
    .join('\n')
    .trim()
}

export type MixCaptionData = {
  title: string
  artists: string
  festival?: string | null
  edition?: string | null
  eventName?: string | null
  place?: string | null
  releaseDate?: string | null
  downloadable?: boolean
}

/**
 * Texto del post para los vídeos R/F de una sesión (/mixes/<slug>):
 * «🔥 Compartimos la sesión de X en Olibass Open Air 2026 (Jaén), grabada el 30 de
 * agosto de 2026.» Si hay MP3, invita a descargarla; si no, a buscarla en la web.
 */
export function buildMixVideoCaption(
  d: MixCaptionData,
  opts: { lang: Locale; url: string; platform: 'instagram' | 'facebook' },
): string {
  const es = opts.lang === 'es'
  const artists = (d.artists || '').trim()
  const where = (d.edition || d.eventName || d.festival || '').trim()
  const place = (d.place || '').split('·').pop()?.trim() || ''
  const date = d.releaseDate ? captionDate(d.releaseDate, opts.lang) : null

  let first = es
    ? `🔥 Compartimos la sesión${artists ? ` de ${artists}` : ''}`
    : `🔥 Sharing the set${artists ? ` by ${artists}` : ''}`
  if (where) first += es ? ` en ${where}` : ` at ${where}`
  if (place) first += ` (${place})`
  if (date) first += es ? `, grabada en directo el ${date.text}` : `, recorded live on ${date.text}`
  first += '.'

  const action = d.downloadable
    ? es
      ? '⬇️ Descárgala gratis y completa en Optimal Breaks'
      : '⬇️ Free full download on Optimal Breaks'
    : es
      ? '🎧 Busca la sesión en Optimal Breaks'
      : '🎧 Search the set on Optimal Breaks'
  const listen =
    opts.platform === 'instagram'
      ? `${action}${es ? ': enlace en la bio.' : ': link in bio.'}`
      : `${action}: ${opts.url}`

  // Máx. 5 hashtags genéricos: ni artistas ni festival (los etiqueta el admin).
  const tags = ['#breakbeat', '#djset', '#breaks', '#livemusic', '#electronicmusic']

  return [first, '', listen, '', tags.join(' ')].join('\n').trim()
}
