// ============================================
// OPTIMAL BREAKS — Vídeos R/F de página (Top 100, New Releases, artículo del blog, agenda)
//
// Solo admins. Mismo motor que los reels de temas (`encodeCanvasVideo` en
// `reel-renderer.ts`): Canvas 2D + WebCodecs, todo en el navegador. Sin audio,
// salvo el resumen de /topreleases (n.º 1 de la lista) y el artículo de álbum
// (primer corte con preview): suena el fragmento elegido.
// El diseño y la animación están en `page-reel-design.ts`.
//
// Las carátulas llegan como URL de origen (Beatport, Supabase…) y el canvas no
// puede leerlas sin CORS, así que se piden ya recortadas como data URL a
// `/api/admin/share-reel-images` (una sola llamada por vídeo, con caché para
// que R y F seguidos no las descarguen dos veces). Los carteles de eventos
// piden `mode: 'poster'` para no recortar el flyer.
// Si esa API falla o una carátula vuelve vacía, se reintenta por
// `/api/og/image-proxy` (mismo origen: el canvas sí puede pintarla). Un fallo
// no se queda en caché: el siguiente R vuelve a pedirla.
// ============================================

import { animAlbum, animBlog, animDay, animEvents, animFortnight, animGift, animMonth, animTop, animWeek, blogHighlightFrom, dayAudioSlots, dayCardSeconds, DAY_MAX_TRACKS, dayReelDuration, DUR, eventsReelDuration, FORTNIGHT_DUR, GIFT_DUR, monthReelPlan, monthStampName, type EventsAnim, type GiftAnim, type Img } from './page-reel-design'

export type EventsReelEvent = {
  name: string
  /** YYYY-MM-DD */
  date: string
  dateEnd: string | null
  place: string
  lineup: string[]
  postponed: boolean
  image: string | null
}

export type EventsReelInput = {
  es: boolean
  from: string
  until: string
  extra: number
  events: EventsReelEvent[]
}
import { encodeCanvasVideo, type ReelFormat, type ReelResult } from './reel-renderer'
import type { ShareAudioSegment } from './share-audio'
import { shareTimeout } from './share-track'

export type PageReelKind = 'top100' | 'week' | 'blog'

export type PageReelInput =
  | {
      kind: 'top100'
      rows: { pos: number; title: string; artists: string; label: string; saves: number; artwork: string | null }[]
    }
  | {
      kind: 'week'
      /** YYYY-MM-DD (lunes de la edición). */
      weekDate: string
      count: number
      tracks: { title: string; artists: string; label: string; artwork: string | null }[]
    }
  | {
      kind: 'blog'
      title: string
      /** ISO de publicación. */
      date: string | null
      tags: string[]
      artwork: string | null
      tracks: { title: string; meta: string; artists?: string; artwork?: string | null; bpm?: number | null; gift?: boolean }[]
      artist: string
      label: string
      excerpt: string
      /**
       * Artículo con tracklist de álbum: mismo molde que /topreleases (`animAlbum`, 60 s).
       * Preview del primer corte con audio, para el selector de R/F.
       */
      albumAudio?: FortnightReelInput['audio']
      /** El corte que suena es una exclusiva entera (`full_audio_url`): el vídeo dice que es gratis en la web. */
      albumFull?: boolean
      /** El artículo no es un disco (sin release de Beatport): el vídeo no dice «álbum». */
      playlist?: boolean
      /**
       * Artículo de una exclusiva cedida (`featured:<id>`): R y F son el reel
       * de ese tema (`renderReel`, banner de tema entero y gratis), no el molde de álbum.
       */
      trackPlay?: string
      /**
       * Artículo del mes o del trimestre: su slug en `/api/blog-reel/<slug>`. Con él, el admin ve
       * el botón FÁBRICA, igual que en el artículo del día.
       */
      factorySlug?: string
      /** MP4 vertical de la fábrica (`blog_posts.reel_url`): la R lo descarga en vez de pintarlo. */
      reelUrl?: string
      /** Pie de Instagram guardado con el artículo (`digest.caption`): con reel de fábrica, la R lo copia sin pasar por el redactor. */
      caption?: string
      /**
       * Regalo de Woter. El audio es el tema cedido y el vídeo es `animGift`,
       * no el molde de álbum ni el banner de exclusiva.
       */
      gift?: { es: boolean }
      /** Artículo quincenal: vídeo de datos (`animFortnight`) en vez del de artículo. */
      fortnight?: FortnightReelInput
      /** Artículo de agenda: reel de carteles (`animEvents`). */
      agenda?: EventsReelInput
      /** Artículo del día: texto de entrada y una card por tema de la selección, sonando. */
      day?: DayReelInput
      /**
       * Artículo del mes: sello negro (como el día) y los 20 más escuchados, 1:30.
       * No usa el vídeo de datos de la quincena.
       */
      month?: MonthReelInput
    }

export type MonthReelTrack = {
  title: string
  artists: string
  artwork: string | null
  /** URL del mismo origen. Vacío = ese tramo sale mudo. */
  audio: string | null
}
export type MonthReelInput = {
  es: boolean
  /** `YYYY-MM-DD` del día 1. El sello dice ese mes. */
  from: string
  tracks: MonthReelTrack[]
}

export type DayReelTrack = {
  title: string
  artists: string
  label: string
  artwork: string | null
  /** URL del mismo origen. Vacío = la card sale muda. */
  audio: string | null
}
export type DayReelInput = {
  es: boolean
  /** «3 NOV 2026», ya formateado. */
  date: string
  /** `YYYY-MM-DD` del artículo. El vídeo habla en presente solo si es hoy en Madrid. */
  iso: string
  /** true = `picks` es la selección editorial. false = son los temas del día. */
  selection: boolean
  /** Lanzamientos de ese día (selección + resto). */
  outCount: number
  /**
   * Tamaño de la selección editorial, aunque el vídeo solo suene 8.
   * 0 si no hay selección. El 18 dic 2026 eran 23.
   */
  pickCount: number
  picks: DayReelTrack[]
  /**
   * Toda la selección (título, artistas y sello), aunque el vídeo solo suene 8.
   * El pie lista estos con 🎧 y los etiqueta con @, no solo a los que suenan.
   */
  selected: { title: string; artists: string; label: string }[]
  rest: { artwork: string | null }[]
}

type FortnightReelTrack = { title: string; artists: string; value: number; artwork: string | null }
export type FortnightReelInput = {
  period?: 'FORTNIGHT' | 'MONTH' | 'QUARTER' | 'WEEK' | 'YEAR'
  from: string
  until: string
  totals: { tracks: number; artists: number; labels: number; releases: number; prev: number }
  covers: string[]
  played: FortnightReelTrack[]
  voted: FortnightReelTrack[]
  artists: { name: string; tracks: number; releases: number }[]
  stars: { rank: number; name: string; track: string; image: string | null }[]
  labels: { name: string; tracks: number }[]
  bpm: number | null
  prevBpm: number | null
  bands: { band: string; count: number }[]
  key: string | null
  debutTotal: number
  debut: string[]
  /** Audio del n.º 1 de la lista (mismo origen) para el selector de fragmento de R/F. */
  audio?: { src: string; key: string; label: string; seconds: number; title: string; artists: string; artwork: string | null } | null
}

/** Volumen del fragmento por fotograma (0..1): mueve el ecualizador del reproductor. */
function audioEnvelope(seg: ShareAudioSegment, dur: number, fps: number): Float32Array {
  const b = seg.buffer
  const sr = b.sampleRate
  const from = Math.max(0, Math.min(seg.start, b.duration - dur))
  const data = b.getChannelData(0)
  const out = new Float32Array(Math.round(dur * fps))
  const win = Math.round(sr / fps)
  let max = 0
  for (let k = 0; k < out.length; k++) {
    const s0 = Math.round((from + k / fps) * sr)
    let sum = 0
    let n = 0
    for (let j = s0; j < Math.min(data.length, s0 + win); j += 4) {
      sum += data[j] * data[j]
      n++
    }
    out[k] = n ? Math.sqrt(sum / n) : 0
    if (out[k] > max) max = out[k]
  }
  if (max > 0) for (let k = 0; k < out.length; k++) out[k] /= max
  return out
}

const imageCache = new Map<string, Promise<Img | null>>()

const PROXY_HOSTS = new Set([
  'geo-media.beatport.com',
  'i.discogs.com',
  'i.ytimg.com',
  'img.youtube.com',
  'yt3.googleusercontent.com',
  'yt3.ggpht.com',
])

/** Carátulas pedidas que no llegaron al lienzo en el render en curso (un render cada vez). */
const artMissing = new Set<string>()

/** Una imagen que no responde en 20 s cuenta como fallida: el botón no se queda colgado. */
function loadImg(src: string, cors = false): Promise<Img | null> {
  return new Promise((resolve) => {
    const im = new Image()
    const timer = setTimeout(() => resolve(null), 20_000)
    const done = (img: Img | null) => {
      clearTimeout(timer)
      resolve(img)
    }
    if (cors) im.crossOrigin = 'anonymous'
    im.onload = () => done(im)
    im.onerror = () => done(null)
    im.src = src
  })
}

/** Mismo origen: el canvas puede pintar Beatport/Discogs/YouTube sin CORS. */
function proxiedArtwork(url: string): string | null {
  if (url.startsWith('/') && !url.startsWith('//')) return url
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' || !PROXY_HOSTS.has(u.hostname.toLowerCase())) return null
    return `/api/og/image-proxy?src=${encodeURIComponent(u.toString())}`
  } catch {
    return null
  }
}

async function loadArtworkImg(dataUrl: string | null | undefined, source: string): Promise<Img | null> {
  if (dataUrl) {
    const img = await loadImg(dataUrl)
    if (img) return img
  }
  const proxied = proxiedArtwork(source)
  if (proxied) {
    const img = await loadImg(proxied)
    if (img) return img
  }
  if (/^https:\/\//i.test(source)) {
    const img = await loadImg(source, true)
    if (img) return img
  }
  return null
}

/** Carátulas como imágenes listas para el canvas (null si no se pudo). `poster` no recorta. */
async function loadArtworks(urls: (string | null)[], mode: 'cover' | 'poster' = 'cover'): Promise<(Img | null)[]> {
  const cacheKey = (u: string) => (mode === 'poster' ? `poster:${u}` : u)
  const pending = [...new Set(urls.filter((u): u is string => !!u && !imageCache.has(cacheKey(u))))]
  // La API corta a 16 URLs por petición (MAX_URLS en share-reel-images).
  for (let start = 0; start < pending.length; start += 16) {
    const batch = pending.slice(start, start + 16)
    const req = fetch('/api/admin/share-reel-images', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mode === 'poster' ? { urls: batch, mode: 'poster' } : { urls: batch }),
      // La API tiene 60 s en Vercel; pasado ese tiempo se sigue por image-proxy, carátula a carátula.
      signal: shareTimeout(65_000),
    })
      .then((r) => (r.ok ? r.json() : { images: [] }))
      .then((j: { images?: (string | null)[] }) => j.images || [])
      .catch(() => [] as (string | null)[])
    batch.forEach((u, i) => {
      const key = cacheKey(u)
      const pendingImg = req.then((list) => loadArtworkImg(list[i], u))
      imageCache.set(key, pendingImg)
      void pendingImg.then((img) => {
        if (!img) imageCache.delete(key)
      })
    })
  }
  const imgs = await Promise.all(
    urls.map((u) => (u ? imageCache.get(cacheKey(u)) || Promise.resolve(null) : Promise.resolve(null))),
  )
  imgs.forEach((img, i) => {
    const u = urls[i]
    if (u && !img) artMissing.add(u)
  })
  return imgs
}

async function loadFonts() {
  if (typeof document === 'undefined' || !document.fonts) return
  try {
    if (!document.fonts.check("400 80px 'Bebas Neue'")) {
      const face = new FontFace('Bebas Neue', 'url(/fonts/BebasNeue-Regular.ttf)')
      document.fonts.add(await face.load())
    }
  } catch { /* Arial Black si la fuente no llega */ }
  await Promise.all([
    document.fonts.load("900 60px Unbounded"),
    document.fonts.load("700 30px 'Courier Prime'"),
    document.fonts.load("400 30px 'Courier Prime'"),
    document.fonts.load("400 200px 'Bebas Neue'"),
  ]).catch(() => undefined)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** «12 Oct 2026» (los vídeos van en inglés, como los de los temas). */
export function reelDateLabel(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  if (!m) return ''
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`
}

/** Un lanzamiento con varios remixes ocupa una sola portada en la estantería. */
function dedupeReleases<T extends { title: string; label: string }>(tracks: T[]): T[] {
  const seen = new Set<string>()
  return tracks.filter((t) => {
    const k = `${t.label}|${t.title.replace(/\s*\(.*\)\s*$/, '')}`.toLowerCase()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

async function renderDayReel(
  day: DayReelInput,
  format: ReelFormat,
  onProgress?: (ratio: number) => void,
  audio?: ShareAudioSegment | null,
): Promise<ReelResult> {
  const W = format === 'horizontal' ? 1920 : 1080
  const H = format === 'horizontal' ? 1080 : 1920
  await loadFonts()
  const picks = day.picks.slice(0, DAY_MAX_TRACKS)
  const rest = day.rest.slice(0, 8)
  const cardSec = dayCardSeconds(picks.length)
  const total = dayReelDuration(picks.length)
  const urls = [...picks.map((p) => p.artwork), ...rest.map((r) => r.artwork)]
  const imgs = await loadArtworks(urls)
  const cards = picks.map((p, i) => ({
    title: p.title,
    artists: p.artists,
    label: p.label,
    img: imgs[i] ?? null,
  }))
  const restImgs = rest.map((_, i) => imgs[picks.length + i] ?? null)
  const audible = picks.flatMap((p, i) => (p.audio ? [i] : []))
  const slots = dayAudioSlots(picks.length, audible, cardSec)
  const cues = slots.map((slot) => {
    const p = picks[slot.i]
    return {
      a: slot.at,
      b: slot.at + slot.seconds,
      title: p.title,
      artists: p.artists,
      img: imgs[slot.i] ?? null,
    }
  })
  const data = {
    es: day.es,
    date: day.date,
    iso: day.iso,
    selection: day.selection,
    outCount: day.outCount,
    pickCount: day.pickCount,
    cards,
    rest: restImgs,
    sound: audio && cues.length ? { env: audioEnvelope(audio, total, 30), cues } : null,
  }
  return encodeCanvasVideo(W, H, total, 30, (c, t) => animDay(c, W, H, data, t), onProgress, audio)
}

async function renderMonthReel(
  month: MonthReelInput,
  format: ReelFormat,
  onProgress?: (ratio: number) => void,
  audio?: ShareAudioSegment | null,
): Promise<ReelResult> {
  const W = format === 'horizontal' ? 1920 : 1080
  const H = format === 'horizontal' ? 1080 : 1920
  await loadFonts()
  const tracks = month.tracks.slice(0, 20)
  const plan = monthReelPlan(tracks.length, (i) => !!tracks[i]?.audio)
  const imgs = await loadArtworks(tracks.map((p) => p.artwork))
  const cards = tracks.map((p, i) => ({ title: p.title, artists: p.artists, img: imgs[i] ?? null }))
  const cues = plan.slots.map((slot) => {
    const p = tracks[slot.i]
    return {
      a: slot.at,
      b: slot.at + slot.seconds,
      title: p.title,
      artists: p.artists,
      img: imgs[slot.i] ?? null,
    }
  })
  const data = {
    es: month.es,
    month: monthStampName(month.from, month.es),
    cards,
    sound: audio && cues.length ? { env: audioEnvelope(audio, plan.total, 30), cues } : null,
  }
  return encodeCanvasVideo(W, H, plan.total, 30, (c, t) => animMonth(c, W, H, data, t), onProgress, audio)
}

/** Reel del regalo: el tema cedido suena, y el vídeo no es el de un álbum. */
async function renderGiftReel(
  input: Extract<PageReelInput, { kind: 'blog' }>,
  format: ReelFormat,
  onProgress: ((ratio: number) => void) | undefined,
  audio: ShareAudioSegment | null | undefined,
): Promise<ReelResult> {
  const W = format === 'horizontal' ? 1920 : 1080
  const H = format === 'horizontal' ? 1080 : 1920
  await loadFonts()
  const imgs = await loadArtworks(input.tracks.map((t) => t.artwork || null))
  const giftAt = Math.max(0, input.tracks.findIndex((t) => t.gift))
  const gift = input.tracks[giftAt]
  const others = input.tracks.flatMap((t, i) =>
    i === giftAt
      ? []
      : [{ title: t.title, artists: t.artists || input.artist, img: imgs[i] ?? null }],
  )
  const playing =
    audio && gift
      ? {
          title: gift.title,
          artists: gift.artists || input.artist,
          img: imgs[giftAt] ?? null,
          env: audioEnvelope(audio, GIFT_DUR, 30),
        }
      : null
  const data: GiftAnim = {
    es: input.gift?.es !== false,
    artist: input.artist || 'Woter',
    giftTitle: gift?.title || input.title,
    giftImg: imgs[giftAt] ?? null,
    others,
    playing,
  }
  return encodeCanvasVideo(W, H, GIFT_DUR, 30, (c, t) => animGift(c, W, H, data, t), onProgress, audio)
}

/** Vídeo R/F de una página. Si alguna carátula no cargó, el resultado lo dice (`artMissing`). */
export async function renderPageReel(
  input: PageReelInput,
  format: ReelFormat,
  onProgress?: (ratio: number) => void,
  audio?: ShareAudioSegment | null,
): Promise<ReelResult> {
  artMissing.clear()
  const video = await drawPageReel(input, format, onProgress, audio)
  return artMissing.size > 0 ? { ...video, artMissing: artMissing.size } : video
}

async function drawPageReel(
  input: PageReelInput,
  format: ReelFormat,
  onProgress?: (ratio: number) => void,
  audio?: ShareAudioSegment | null,
): Promise<ReelResult> {
  const W = format === 'horizontal' ? 1920 : 1080
  const H = format === 'horizontal' ? 1080 : 1920
  await loadFonts()
  let draw: (c: CanvasRenderingContext2D, t: number) => void

  if (input.kind === 'top100') {
    const rows = input.rows.slice(0, 10)
    const imgs = await loadArtworks(rows.map((r) => r.artwork))
    const data = rows.map((r, i) => ({ ...r, img: imgs[i] }))
    draw = (c, t) => animTop(c, W, H, data, t)
  } else if (input.kind === 'week') {
    // Estantería (9) + «up next»: primeras portadas distintas, en el orden de la web.
    const uniq = dedupeReleases(input.tracks).slice(0, 11)
    const imgs = await loadArtworks(uniq.map((t) => t.artwork))
    const tracks = uniq.map((t, i) => ({ title: t.title, artists: t.artists, label: t.label, img: imgs[i] }))
    const week = reelDateLabel(input.weekDate)
    draw = (c, t) => animWeek(c, W, H, { week, count: input.count, tracks }, t)
  } else if (input.day && input.day.picks.length > 0) {
    return renderDayReel(input.day, format, onProgress, audio)
  } else if (input.month && input.month.tracks.length > 0) {
    return renderMonthReel(input.month, format, onProgress, audio)
  } else if (input.fortnight) {
    const f = input.fortnight
    const urls = [
      ...f.covers,
      ...f.played.map((r) => r.artwork),
      ...f.voted.map((r) => r.artwork),
      ...f.stars.map((s) => s.image),
      audio && f.audio ? f.audio.artwork : null,
    ]
    const imgs = await loadArtworks(urls)
    let k = 0
    const next = () => imgs[k++] ?? null
    const covers = f.covers.map(next)
    const track = (r: FortnightReelTrack) => ({ title: r.title, artists: r.artists, value: r.value, img: next() })
    const played = f.played.map(track)
    const voted = f.voted.map(track)
    const stars = f.stars.map((s) => ({ rank: s.rank, name: s.name, track: s.track, img: next() }))
    // Reproductor del pie: solo si el vídeo lleva audio.
    const playing =
      audio && f.audio
        ? { title: f.audio.title, artists: f.audio.artists, img: next(), env: audioEnvelope(audio, FORTNIGHT_DUR, 30) }
        : null
    const short = (iso: string) => reelDateLabel(iso).replace(/ \d{4}$/, '').toUpperCase()
    const data = { ...f, range: `${short(f.from)} — ${short(f.until)}`, covers, played, voted, stars, playing }
    const draw = (c: CanvasRenderingContext2D, t: number) => animFortnight(c, W, H, data, t)
    return encodeCanvasVideo(W, H, FORTNIGHT_DUR, 30, draw, onProgress, audio)
  } else if (input.agenda) {
    return renderEventsReel(input.agenda, format, onProgress)
  } else if (input.kind === 'blog' && input.gift && input.tracks.length > 0) {
    return renderGiftReel(input, format, onProgress, audio)
  } else if (input.tracks.length > 0) {
    const urls = [
      ...input.tracks.map((t) => t.artwork || null),
      audio && input.albumAudio ? input.albumAudio.artwork : null,
    ]
    const imgs = await loadArtworks(urls)
    let k = 0
    const next = () => imgs[k++] ?? null
    const tracks = input.tracks.map((t) => ({
      title: t.title,
      artists: t.artists || input.artist,
      bpm: t.bpm ?? null,
      img: next(),
    }))
    const playing =
      audio && input.albumAudio
        ? {
            title: input.albumAudio.title,
            artists: input.albumAudio.artists,
            img: next(),
            env: audioEnvelope(audio, FORTNIGHT_DUR, 30),
            full: !!input.albumFull,
          }
        : null
    const data = { title: input.title, artist: input.artist, label: input.label, tracks, playing, playlist: !!input.playlist }
    const draw = (c: CanvasRenderingContext2D, t: number) => animAlbum(c, W, H, data, t)
    return encodeCanvasVideo(W, H, FORTNIGHT_DUR, 30, draw, onProgress, audio)
  } else {
    const [img] = await loadArtworks([input.artwork])
    const data = {
      title: input.title,
      highlightFrom: blogHighlightFrom(input.title),
      date: reelDateLabel(input.date),
      tags: input.tags.map((t) => t.toUpperCase()),
      img,
      tracks: input.tracks,
      artist: input.artist,
      label: input.label,
      excerpt: input.excerpt,
    }
    draw = (c, t) => animBlog(c, W, H, data, t)
  }

  return encodeCanvasVideo(W, H, DUR, 30, draw, onProgress, audio)
}

const MON_ES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
const MON_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const WD_ES = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB']
const WD_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

function ymdParts(iso: string | null | undefined) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const wd = new Date(y, mo - 1, d).getDay()
  return { y, mo, d, wd }
}

function shortDay(iso: string, es: boolean) {
  const p = ymdParts(iso)
  if (!p) return ''
  return `${p.d} ${(es ? MON_ES : MON_EN)[p.mo - 1]}`
}

function whenLabel(start: string, end: string | null, es: boolean) {
  const a = ymdParts(start)
  if (!a) return ''
  const wd = (es ? WD_ES : WD_EN)[a.wd]
  const mon = (es ? MON_ES : MON_EN)[a.mo - 1]
  const b = end && end.slice(0, 10) !== start.slice(0, 10) ? ymdParts(end) : null
  if (!b) return `${wd} ${a.d} ${mon}`
  const wdB = (es ? WD_ES : WD_EN)[b.wd]
  const monB = (es ? MON_ES : MON_EN)[b.mo - 1]
  if (a.mo === b.mo) return `${wd} ${a.d} — ${wdB} ${b.d} ${mon}`
  return `${wd} ${a.d} ${mon} — ${wdB} ${b.d} ${monB}`
}

/** Reel de la agenda: intro + 5 s por evento + cierre. Carteles sin recortar. */
export async function renderEventsReel(
  input: EventsReelInput,
  format: ReelFormat,
  onProgress?: (ratio: number) => void,
): Promise<ReelResult> {
  const W = format === 'horizontal' ? 1920 : 1080
  const H = format === 'horizontal' ? 1080 : 1920
  await loadFonts()
  const events = input.events.filter((e) => e.name.trim())
  const imgs = await loadArtworks(events.map((e) => e.image), 'poster')
  const es = input.es
  const range = `${shortDay(input.from, es)} — ${shortDay(input.until, es)}`
  const ticker = [
    es ? 'EVENTOS' : 'EVENTS',
    es ? 'PRÓXIMOS 14 DÍAS' : 'NEXT 14 DAYS',
    range,
    es ? `${events.length} CITAS` : `${events.length} NIGHTS`,
    es ? 'TE LOS VAS A PERDER' : "YOU'RE GONNA MISS THEM",
    ...events.map((e) => e.name.toUpperCase()),
    '',
  ].join(' · ')
  const data: EventsAnim = {
    es,
    range,
    extra: input.extra,
    ticker,
    cards: events.map((e, i) => ({
      name: e.name,
      when: whenLabel(e.date, e.dateEnd, es),
      place: e.place.toUpperCase(),
      lineup: e.lineup,
      postponed: e.postponed,
      img: imgs[i] ?? null,
    })),
  }
  return encodeCanvasVideo(W, H, eventsReelDuration(events.length), 30, (c, t) => animEvents(c, W, H, data, t), onProgress)
}
