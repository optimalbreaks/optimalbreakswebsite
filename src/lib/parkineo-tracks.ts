// ============================================
// OPTIMAL BREAKS — Parkineo, temas propios
// Cajón distinto de las sesiones. MP3, WAV o M4A de 1 a 15 minutos,
// bucket privado, cola de admin, voto que no entra en el Top 100.
// El WAV y el M4A se guardan tal cual: no se convierten.
// ============================================

import { parkineoSlugBase } from '@/lib/parkineo'

export const PARKINEO_TRACK_BUCKET = 'parkineo-tracks'
export const PARKINEO_TRACK_MAX_BYTES = 25 * 1024 * 1024
export const PARKINEO_TRACK_M4A_MAX_BYTES = 50 * 1024 * 1024
/** 15 min a 24 bit / 48 kHz estéreo ≈ 247 MB. */
export const PARKINEO_TRACK_WAV_MAX_BYTES = 250 * 1024 * 1024
export const PARKINEO_TRACK_MIN_SECONDS = 60
export const PARKINEO_TRACK_MAX_SECONDS = 15 * 60

export type ParkineoTrackExt = 'mp3' | 'wav' | 'm4a'

export function parkineoTrackExtFromName(name: string): ParkineoTrackExt | null {
  const lower = name.trim().toLowerCase()
  if (lower === 'mp3' || lower.endsWith('.mp3')) return 'mp3'
  if (lower === 'wav' || lower === 'wave' || lower.endsWith('.wav') || lower.endsWith('.wave')) return 'wav'
  if (lower === 'm4a' || lower.endsWith('.m4a')) return 'm4a'
  return null
}

export function parkineoTrackExtFromPath(path: string): ParkineoTrackExt | null {
  const base = path.trim().split('/').pop() || ''
  return parkineoTrackExtFromName(base)
}

export function parkineoTrackMaxBytes(ext: ParkineoTrackExt): number {
  if (ext === 'wav') return PARKINEO_TRACK_WAV_MAX_BYTES
  if (ext === 'm4a') return PARKINEO_TRACK_M4A_MAX_BYTES
  return PARKINEO_TRACK_MAX_BYTES
}

export function parkineoTrackMime(ext: ParkineoTrackExt): string {
  if (ext === 'wav') return 'audio/wav'
  if (ext === 'm4a') return 'audio/mp4'
  return 'audio/mpeg'
}

export const PARKINEO_TRACK_PUBLIC_COLUMNS =
  'id, slug, artist_name, title, duration_seconds, published_at, cycle, contest_phase'

export type ParkineoTrackPublic = {
  id: string
  slug: string
  artist_name: string
  title: string
  duration_seconds: number
  published_at: string | null
  cycle: string | null
  contest_phase: number | null
}

// Orden alfabético por nombre, en todas las páginas (Narciso, 19 dic 2026).
export const PARKINEO_JURY_SEATS = [
  {
    seat: 'dkr',
    es: 'Dirty Kitchen Rave',
    en: 'Dirty Kitchen Rave',
    shortEs: 'DKR',
    shortEn: 'DKR',
    logo: 'https://wfekymvossnjdncbvtua.supabase.co/storage/v1/object/public/media/labels/dirty-kitchen-rave/logo.jpg',
    round: false,
  },
  {
    seat: 'frequency',
    es: 'Frequency Fusion',
    en: 'Frequency Fusion',
    shortEs: 'Frequency',
    shortEn: 'Frequency',
    logo: 'https://wfekymvossnjdncbvtua.supabase.co/storage/v1/object/public/media/labels/frequency-fusion-records/logo-circle.jpg',
    round: true,
  },
  {
    seat: 'godino',
    es: 'Godino',
    en: 'Godino',
    shortEs: 'Godino',
    shortEn: 'Godino',
    logo: 'https://wfekymvossnjdncbvtua.supabase.co/storage/v1/object/public/media/artists/godino/portrait-square.webp',
    round: true,
  },
  {
    seat: 'janb',
    es: 'Jan-B',
    en: 'Jan-B',
    shortEs: 'Jan-B',
    shortEn: 'Jan-B',
    logo: '/images/artists/jan_b_artist.webp',
    round: true,
  },
  {
    seat: 'optimal',
    es: 'Optimal Breaks',
    en: 'Optimal Breaks',
    shortEs: 'Optimal',
    shortEn: 'Optimal',
    logo: '/images/favicon_punk_brutalism.png',
    round: false,
  },
  {
    seat: 'samay',
    es: 'Samay Records',
    en: 'Samay Records',
    shortEs: 'Samay',
    shortEn: 'Samay',
    logo: 'https://wfekymvossnjdncbvtua.supabase.co/storage/v1/object/public/media/labels/samay-records/logo.jpg',
    round: false,
  },
] as const

export type ParkineoJurySeat = (typeof PARKINEO_JURY_SEATS)[number]['seat']

export type ParkineoContestPoints = {
  points_users: number
  votes_users: number
  points_optimal: number
  points_godino: number
  points_janb: number
  points_samay: number
  points_frequency: number
  points_dkr: number
  votes: number
}

/** Lo que sale a la web. El número de notas del público (`votes_users`) es interno. */
export type ParkineoContestPublicPoints = Omit<ParkineoContestPoints, 'votes_users'>

export type ParkineoContestTrack = ParkineoTrackPublic & ParkineoContestPublicPoints & {
  rank: number
  /** Solo en una fase cerrada: el autor pasó a la siguiente. */
  advanced?: boolean
  /** Ficha `/artists/[slug]` si el nombre del concurso coincide con una. */
  artist_slug?: string | null
  /** ISO del país si consta en la ficha o en el perfil. Sin dato, no hay bandera. */
  country?: string | null
}

/** Asiento del jurado que ya puntuó, con la nota oculta al público. */
export const PARKINEO_HIDDEN_JURY_SCORE = -1

/**
 * La nota de cada juez no sale de servidor (Narciso, 21 dic 2026): `-1` = ya
 * puntuó (en la web, «?»), `0` = aún no (raya). El total sí la incluye.
 */
export function publicParkineoContestPoints(points: ParkineoContestPoints): ParkineoContestPublicPoints {
  const hide = (value: number) => (value > 0 ? PARKINEO_HIDDEN_JURY_SCORE : 0)
  return {
    points_users: points.points_users,
    points_optimal: hide(points.points_optimal),
    points_godino: hide(points.points_godino),
    points_janb: hide(points.points_janb),
    points_samay: hide(points.points_samay),
    points_frequency: hide(points.points_frequency),
    points_dkr: hide(points.points_dkr),
    votes: points.votes,
  }
}

export function emptyParkineoContestPoints(): ParkineoContestPoints {
  return {
    points_users: 0,
    votes_users: 0,
    points_optimal: 0,
    points_godino: 0,
    points_janb: 0,
    points_samay: 0,
    points_frequency: 0,
    points_dkr: 0,
    votes: 0,
  }
}

export function roundParkineoPoints(value: number): number {
  return Math.round(value * 10) / 10
}

export function formatParkineoPoints(value: number): string {
  const rounded = roundParkineoPoints(value)
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

/**
 * Segundos que una cuenta tiene que haber escuchado de un tema, en la web, para
 * ponerle o cambiarle la nota (22 dic 2026, migraciones 126 y 127). Quitarla no lo pide.
 */
export const PARKINEO_LISTEN_MIN_SECONDS = 30

/** 0 borra la nota. Si no, 0,5 a 5 de media en media. */
export function parseParkineoRating(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return null
  if (n === 0) return 0
  const stepped = Math.round(n * 2) / 2
  if (Math.abs(stepped - n) > 0.001) return null
  if (stepped < 0.5 || stepped > 5) return null
  return stepped
}

/**
 * Total (Narciso, 21 dic 2026): media sobre 5 de las columnas que ya tienen nota
 * (la media del público, si hay votos, y cada juez que ha puntuado). Un «–» no
 * existe, no cuenta 0. Ordena la tabla y decide el corte. Dos decimales para que
 * dos puestos distintos no se lean empatados.
 */
export function parkineoContestTotal(points: Omit<ParkineoContestPoints, 'votes' | 'votes_users'>): number {
  const scores = [points.points_users, ...PARKINEO_JURY_SEATS.map((item) => points[`points_${item.seat}`] || 0)]
    .filter((value) => value > 0)
  if (!scores.length) return 0
  return Math.round((scores.reduce((sum, value) => sum + value, 0) / scores.length) * 100) / 100
}

export function formatParkineoAverage(total: number): string {
  return String(Math.round(total * 100) / 100)
}

export function parkineoJurySeatLabel(seat: ParkineoJurySeat, es: boolean, short = false): string {
  const row = PARKINEO_JURY_SEATS.find((item) => item.seat === seat) || PARKINEO_JURY_SEATS[0]
  if (short) return es ? row.shortEs : row.shortEn
  return es ? row.es : row.en
}

export function isParkineoJurySeat(value: string): value is ParkineoJurySeat {
  return PARKINEO_JURY_SEATS.some((row) => row.seat === value)
}

/**
 * Empate a total: gana quien tenga más notas del público (número de votos, no la media).
 * Es un dato interno: no se enseña ni se explica en la web pública.
 */
export function compareParkineoContestPoints(
  a: ParkineoContestPoints & { published_at?: string | null; id: string },
  b: ParkineoContestPoints & { published_at?: string | null; id: string },
): number {
  return b.votes - a.votes
    || b.votes_users - a.votes_users
    || String(a.published_at || '').localeCompare(String(b.published_at || ''))
    || a.id.localeCompare(b.id)
}

export type ParkineoTrackLang = 'es' | 'en'

export type ParkineoTrackErrorCode =
  | 'name'
  | 'title'
  | 'confirm'
  | 'file'
  | 'too_big'
  | 'pending_exists'
  | 'too_short'
  | 'too_long'
  | 'not_mp3'
  | 'duration_unknown'
  | 'unreachable'
  | 'entry_exists'
  | 'contest_closed'
  | 'not_advanced'
  | 'phase_closed'

const COPY: Record<ParkineoTrackLang, Record<ParkineoTrackErrorCode, string>> = {
  es: {
    name: 'El nombre tiene que tener entre 2 y 60 caracteres.',
    title: 'El título tiene que tener entre 2 y 120 caracteres.',
    confirm: 'Marca que el tema es tuyo, que es breakbeat, que es inédito, que no lleva voces ni samples de otros sin permiso y que aceptas las bases del concurso.',
    file: 'Hace falta un MP3, un WAV o un M4A.',
    too_big: 'El MP3 puede pesar 25 MB, el M4A 50 MB y el WAV 250 MB.',
    pending_exists: 'Ya tienes un tema en cola. Cuando lo escuchemos podrás mandar otro.',
    too_short: 'Tiene que durar al menos un minuto.',
    too_long: '15 minutos o menos. Si dura más, es una sesión: mándala con el enlace.',
    not_mp3: 'Tiene que ser un MP3, un WAV o un M4A. Un enlace no entra en este cajón.',
    duration_unknown: 'No hemos podido leer la duración de ese archivo.',
    unreachable: 'No hemos podido leer el archivo. Vuelve a mandarlo.',
    entry_exists: 'Ya tienes un tema en esta fase. Es uno por productor y fase.',
    contest_closed: 'El concurso está cerrado: ya no se pueden mandar temas.',
    not_advanced: 'En esta fase solo mandan tema quienes han pasado el corte.',
    phase_closed: 'Esta fase ya no admite temas. Las fechas de la siguiente se anuncian en la web.',
  },
  en: {
    name: 'The name must be between 2 and 60 characters.',
    title: 'The title must be between 2 and 120 characters.',
    confirm: 'Tick that the track is yours, that it is breakbeat, that it is unreleased, that it has no vocals or samples from other people without permission and that you accept the contest rules.',
    file: 'An MP3, WAV or M4A is required.',
    too_big: 'The MP3 can be 25 MB, the M4A 50 MB and the WAV 250 MB.',
    pending_exists: 'You already have a track in the queue. You can send another once we have listened.',
    too_short: 'It has to last at least a minute.',
    too_long: '15 minutes or less. Longer than that is a session: send it with a link.',
    not_mp3: 'It has to be an MP3, WAV or M4A. A link does not belong in this box.',
    duration_unknown: 'We could not read the length of that file.',
    unreachable: 'We could not read the file. Send it again.',
    entry_exists: 'You already have a track in this phase. It is one per producer and phase.',
    contest_closed: 'The contest is closed: tracks can no longer be sent.',
    not_advanced: 'In this phase only producers who made the cut can send a track.',
    phase_closed: 'This phase is no longer accepting tracks. Dates for the next one are announced on the site.',
  },
}

// --------------------------------------------
// Concurso de productores (Narciso, 19-dic-2026).
// Tres sellos, en orden alfabético: Dirty Kitchen Rave, Frequency Fusion y Samay Records.
// Fases: entran y pasan 20 → 10 → 5 → 3 → final. Los tres finalistas son ganadores por igual:
// no hay primer, segundo ni tercer premio; cada uno publica en un sello según el acuerdo entre ellos.
// Las fechas de cada fase se anuncian: no hay cierre fijo.
// Cuentan los temas mandados desde `startsAt` (los de antes no compiten).
// --------------------------------------------
export const PARKINEO_CONTEST = {
  labels: ['Dirty Kitchen Rave', 'Frequency Fusion', 'Samay Records'] as const,
  label: 'Dirty Kitchen Rave, Frequency Fusion y Samay Records',
  startsAt: '2026-12-17T00:00:00+01:00',
} as const

/** Un sello del concurso, como se pinta en el hero de /parkineo. */
export type ParkineoContestLabel = {
  slug: string
  name: string
  image_url: string | null
  website: string | null
  instagram: string | null
  beatport_url: string | null
}

/**
 * Sellos que ponen el premio. Se leen de `labels` por slug (logo y enlaces
 * al día con su ficha); esto es el respaldo si la lectura falla.
 * Datos copiados de data/labels/*.json el 19 dic 2026.
 * Orden alfabético, como en el resto de páginas.
 */
export const PARKINEO_CONTEST_LABELS_FALLBACK: readonly ParkineoContestLabel[] = [
  {
    slug: 'dirty-kitchen-rave',
    name: 'DIRTY KITCHEN RAVE',
    image_url: 'https://wfekymvossnjdncbvtua.supabase.co/storage/v1/object/public/media/labels/dirty-kitchen-rave/logo.jpg',
    website: 'https://dirtykitchenrave.bandcamp.com/',
    instagram: 'https://www.instagram.com/dirtykitchenrave/',
    beatport_url: 'https://www.beatport.com/label/dirty-kitchen-rave/112835',
  },
  {
    slug: 'frequency-fusion-records',
    name: 'Frequency Fusion Records',
    image_url: 'https://wfekymvossnjdncbvtua.supabase.co/storage/v1/object/public/media/labels/frequency-fusion-records/logo-circle.jpg',
    website: null,
    instagram: 'https://www.instagram.com/frequency_fusion_records/',
    beatport_url: 'https://www.beatport.com/label/frequency-fusion-records/120974',
  },
  {
    slug: 'samay-records',
    name: 'Samay Records',
    image_url: 'https://wfekymvossnjdncbvtua.supabase.co/storage/v1/object/public/media/labels/samay-records/logo.jpg',
    website: 'https://samayrecords.bandcamp.com/',
    instagram: 'https://www.instagram.com/samay_records/',
    beatport_url: 'https://www.beatport.com/label/samay-records/102251',
  },
]

export const PARKINEO_CONTEST_PHASES = [
  { phase: 1, cut: 20, es: 'Entrada', en: 'Entry', nextEs: 'Pasan 20', nextEn: '20 go through' },
  { phase: 2, cut: 10, es: 'Top 20', en: 'Top 20', nextEs: 'Pasan 10', nextEn: '10 go through' },
  { phase: 3, cut: 5, es: 'Top 10', en: 'Top 10', nextEs: 'Pasan 5', nextEn: '5 go through' },
  { phase: 4, cut: 3, es: 'Top 5', en: 'Top 5', nextEs: 'Quedan 3', nextEn: '3 remain' },
  { phase: 5, cut: 1, es: 'Final', en: 'Final', nextEs: 'Tres ganadores, por igual', nextEn: 'Three winners, equally' },
] as const

export const PARKINEO_CONTEST_LAST_PHASE = 5 as const

/**
 * Mientras dure el concurso (Narciso, 19 dic 2026): botón CONCURSO en el menú
 * y franja que pide el voto. Al acabar, pasar a false y desaparecen los dos.
 */
export const PARKINEO_CONTEST_PROMO = true

export function parkineoContestHref(lang: string): string {
  return `/${lang}/parkineo/concurso`
}

export type ParkineoContestPhase = (typeof PARKINEO_CONTEST_PHASES)[number]['phase']

export type ParkineoContestState = {
  phase: ParkineoContestPhase
  submissions_open: boolean
  voting_open: boolean
}

export const PARKINEO_CONTEST_STATE_FALLBACK: ParkineoContestState = {
  phase: 1,
  submissions_open: true,
  voting_open: true,
}

export function parkineoContestPhaseMeta(phase: number) {
  return PARKINEO_CONTEST_PHASES.find((row) => row.phase === phase) || PARKINEO_CONTEST_PHASES[0]
}

export function parkineoContestPhaseLabel(phase: number, es: boolean): string {
  const meta = parkineoContestPhaseMeta(phase)
  return es ? meta.es : meta.en
}

export function parkineoContestOpen(state: ParkineoContestState = PARKINEO_CONTEST_STATE_FALLBACK): boolean {
  return state.submissions_open
}

export function parkineoContestVotingOpen(state: ParkineoContestState = PARKINEO_CONTEST_STATE_FALLBACK): boolean {
  return state.voting_open
}

/** Un tema cuenta en esta edición si se mandó desde el arranque del concurso. */
export function parkineoInContest(createdAt: string | null | undefined): boolean {
  if (!createdAt) return false
  const sent = new Date(createdAt).getTime()
  const start = new Date(PARKINEO_CONTEST.startsAt).getTime()
  return Number.isFinite(sent) && Number.isFinite(start) && sent >= start
}

export function parkineoContestLabelsLine(es: boolean): string {
  const labels = [...PARKINEO_CONTEST.labels]
  const last = labels.pop() || ''
  return `${labels.join(', ')} ${es ? 'y' : 'and'} ${last}`
}

/** Nombre corto del sello en la fila «Premio de» del hero: el de la ficha no cabe con los tres. */
export function parkineoContestLabelShortName(slug: string, fallback: string): string {
  const index = PARKINEO_CONTEST_LABELS_FALLBACK.findIndex((row) => row.slug === slug)
  return index >= 0 ? PARKINEO_CONTEST.labels[index] : fallback
}

/** Los jueces que suman su nota entera, en el orden de la tabla: «A, B y C». */
export function parkineoContestJuryLine(es: boolean): string {
  const names = PARKINEO_JURY_SEATS.map((item) => (es ? item.es : item.en))
  const last = names.pop() || ''
  return `${names.join(', ')} ${es ? 'y' : 'and'} ${last}`
}

export function parkineoTrackMessage(code: ParkineoTrackErrorCode, lang: ParkineoTrackLang): string {
  return COPY[lang][code]
}

/** Semestre de publicación en hora de Madrid: `2026-S1` (ene–jun) o `2026-S2` (jul–dic). */
export function parkineoTrackCycle(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(date)
  const year = parts.find((p) => p.type === 'year')?.value || String(date.getUTCFullYear())
  const month = Number(parts.find((p) => p.type === 'month')?.value || '1')
  return `${year}-S${month <= 6 ? '1' : '2'}`
}

export function parkineoTrackCycleLabel(cycle: string | null | undefined, es: boolean): string | null {
  const m = String(cycle || '').match(/^(\d{4})-S([12])$/)
  if (!m) return null
  if (es) return m[2] === '1' ? `${m[1]} · 1er semestre` : `${m[1]} · 2º semestre`
  return m[2] === '1' ? `${m[1]} · 1st half` : `${m[1]} · 2nd half`
}

export function formatTrackLength(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}

export function parkineoTrackSlug(artistName: string, title: string): string {
  return parkineoSlugBase(artistName, title)
}

/** Nombre al bajarlo desde Parkineo Concurso: artista y título, con la extensión del original. */
export function parkineoTrackDownloadName(artistName: string, title: string, ext: ParkineoTrackExt = 'mp3'): string {
  const clean = (value: string) =>
    value
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80)
  const base = [clean(artistName), clean(title)].filter(Boolean).join(' - ') || 'tema'
  return `${base}.${ext}`
}

const BITRATE_V1_L1 = [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 0]
const BITRATE_V1_L2 = [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0]
const BITRATE_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
const BITRATE_V2_L1 = [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256, 0]
const BITRATE_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
const SR_V1 = [44100, 48000, 32000]
const SR_V2 = [22050, 24000, 16000]
const SR_V25 = [11025, 12000, 8000]

function frameLength(buf: Uint8Array, offset: number): { length: number; seconds: number } | null {
  if (offset + 4 > buf.length) return null
  if (buf[offset] !== 0xff || (buf[offset + 1] & 0xe0) !== 0xe0) return null
  const b1 = buf[offset + 1]
  const b2 = buf[offset + 2]
  const versionBits = (b1 >> 3) & 3
  const layerBits = (b1 >> 1) & 3
  const bitrateIdx = (b2 >> 4) & 0xf
  const srIdx = (b2 >> 2) & 3
  const padding = (b2 >> 1) & 1
  if (versionBits === 1 || layerBits === 0 || bitrateIdx === 0 || bitrateIdx === 15 || srIdx === 3) return null
  const mpeg1 = versionBits === 3
  const mpeg25 = versionBits === 0
  const layer = layerBits === 3 ? 1 : layerBits === 2 ? 2 : 3
  const bitrateTable = mpeg1
    ? layer === 1 ? BITRATE_V1_L1 : layer === 2 ? BITRATE_V1_L2 : BITRATE_V1_L3
    : layer === 1 ? BITRATE_V2_L1 : BITRATE_V2_L3
  const bitrate = bitrateTable[bitrateIdx]
  const sr = (mpeg1 ? SR_V1 : mpeg25 ? SR_V25 : SR_V2)[srIdx]
  if (!bitrate || !sr) return null
  const bps = bitrate * 1000
  let length: number
  let samples: number
  if (layer === 1) {
    length = Math.floor((12 * bps) / sr + padding) * 4
    samples = 384
  } else if (layer === 2 || mpeg1) {
    length = Math.floor((144 * bps) / sr) + padding
    samples = 1152
  } else {
    length = Math.floor((72 * bps) / sr) + padding
    samples = 576
  }
  if (length < 4) return null
  return { length, seconds: samples / sr }
}

/** Segundos de un MP3 (CBR o VBR) a partir de los frames. Null si no es legible. */
export function mp3DurationSeconds(buf: Uint8Array): number | null {
  let offset = 0
  if (
    buf.length >= 10 &&
    buf[0] === 0x49 &&
    buf[1] === 0x44 &&
    buf[2] === 0x33
  ) {
    const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f)
    offset = 10 + size + ((buf[5] & 0x10) ? 10 : 0)
  }
  if (offset < 0 || offset >= buf.length) return null
  let end = buf.length
  if (
    end >= 128 &&
    buf[end - 128] === 0x54 &&
    buf[end - 127] === 0x41 &&
    buf[end - 126] === 0x47
  ) {
    end -= 128
  }
  let seconds = 0
  let frames = 0
  let guard = 0
  while (offset + 4 <= end && guard < end) {
    guard += 1
    const frame = frameLength(buf, offset)
    if (!frame || offset + frame.length > end) {
      offset += 1
      continue
    }
    const next = offset + frame.length
    const nextOk = next >= end - 1 || frameLength(buf, next) !== null
    if (!nextOk) {
      offset += 1
      continue
    }
    seconds += frame.seconds
    frames += 1
    offset = next
  }
  if (frames < 2 || !Number.isFinite(seconds) || seconds <= 0) return null
  return Math.round(seconds)
}

export function durationVerdict(seconds: number | null): ParkineoTrackErrorCode | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return 'duration_unknown'
  if (seconds < PARKINEO_TRACK_MIN_SECONDS) return 'too_short'
  if (seconds > PARKINEO_TRACK_MAX_SECONDS) return 'too_long'
  return null
}

function asciiAt(buf: Uint8Array, offset: number, length: number): string {
  if (offset < 0 || offset + length > buf.length) return ''
  let out = ''
  for (let i = 0; i < length; i++) out += String.fromCharCode(buf[offset + i])
  return out
}

function u32le(buf: Uint8Array, offset: number): number {
  return (buf[offset] | (buf[offset + 1] << 8) | (buf[offset + 2] << 16) | (buf[offset + 3] << 24)) >>> 0
}

function u32be(buf: Uint8Array, offset: number): number {
  return ((buf[offset] << 24) | (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3]) >>> 0
}

function u64be(buf: Uint8Array, offset: number): number {
  return u32be(buf, offset) * 2 ** 32 + u32be(buf, offset + 4)
}

/** Segundos de un WAV PCM a partir de fmt + data. Null si no es legible. */
export function wavDurationSeconds(buf: Uint8Array, fileSize = buf.length): number | null {
  if (buf.length < 44) return null
  if (asciiAt(buf, 0, 4) !== 'RIFF' || asciiAt(buf, 8, 4) !== 'WAVE') return null
  let offset = 12
  let byteRate = 0
  let dataSize = 0
  let dataOffset = 0
  while (offset + 8 <= buf.length) {
    const id = asciiAt(buf, offset, 4)
    const size = u32le(buf, offset + 4)
    if (id === 'fmt ' && size >= 16 && offset + 24 <= buf.length) {
      byteRate = u32le(buf, offset + 16)
    }
    if (id === 'data') {
      dataSize = size
      dataOffset = offset + 8
      break
    }
    const next = offset + 8 + size + (size & 1)
    if (next <= offset) return null
    offset = next
  }
  if (!byteRate) return null
  if (!dataSize || dataSize === 0xffffffff) {
    if (!dataOffset || fileSize <= dataOffset) return null
    dataSize = fileSize - dataOffset
  }
  const seconds = dataSize / byteRate
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  return Math.round(seconds)
}

function findMvhd(buf: Uint8Array, start: number, end: number): number | null {
  let offset = start
  while (offset + 8 <= end && offset + 8 <= buf.length) {
    let size = u32be(buf, offset)
    const type = asciiAt(buf, offset + 4, 4)
    let header = 8
    if (size === 1) {
      if (offset + 16 > buf.length) return null
      size = u64be(buf, offset + 8)
      header = 16
    } else if (size === 0) {
      size = end - offset
    }
    if (size < header) return null
    const next = offset + size
    if (type === 'mvhd') return offset
    if (type === 'moov' || type === 'trak' || type === 'mdia') {
      const inner = findMvhd(buf, offset + header, Math.min(next, buf.length, end))
      if (inner != null) return inner
    }
    if (next <= offset) return null
    offset = next
  }
  return null
}

function scanMvhd(buf: Uint8Array): number | null {
  for (let i = 4; i + 4 <= buf.length; i++) {
    if (asciiAt(buf, i, 4) === 'mvhd') return i - 4
  }
  return null
}

/** Segundos de un M4A/MP4 a partir de mvhd. Null si el átomo no está en el buffer. */
export function m4aDurationSeconds(buf: Uint8Array): number | null {
  if (buf.length < 16) return null
  const mvhd = findMvhd(buf, 0, buf.length) ?? scanMvhd(buf)
  if (mvhd == null || mvhd + 8 > buf.length) return null
  const version = buf[mvhd + 8]
  if (version === 1) {
    if (mvhd + 40 > buf.length) return null
    const timescale = u32be(buf, mvhd + 28)
    const duration = u64be(buf, mvhd + 32)
    if (!timescale || !duration) return null
    return Math.round(duration / timescale)
  }
  if (mvhd + 32 > buf.length) return null
  const timescale = u32be(buf, mvhd + 20)
  const duration = u32be(buf, mvhd + 24)
  if (!timescale || !duration) return null
  return Math.round(duration / timescale)
}

export function parkineoTrackMagicOk(ext: ParkineoTrackExt, buf: Uint8Array): boolean {
  if (ext === 'wav') return asciiAt(buf, 0, 4) === 'RIFF' && asciiAt(buf, 8, 4) === 'WAVE'
  if (ext === 'm4a') return buf.length >= 8 && asciiAt(buf, 4, 4) === 'ftyp'
  if (buf.length >= 3 && asciiAt(buf, 0, 3) === 'ID3') return true
  return buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0
}

export function parkineoTrackDurationSeconds(
  ext: ParkineoTrackExt,
  buf: Uint8Array,
  fileSize = buf.length,
): number | null {
  if (ext === 'wav') return wavDurationSeconds(buf, fileSize)
  if (ext === 'm4a') return m4aDurationSeconds(buf)
  return mp3DurationSeconds(buf)
}

const PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(mp3|wav|m4a)$/i

export function parkineoTrackPath(userId: string, id: string, ext: ParkineoTrackExt = 'mp3'): string {
  return `${userId}/${id}.${ext}`
}

export function parkineoTrackPathOwned(userId: string, path: string): boolean {
  const clean = path.trim()
  if (!PATH_RE.test(clean)) return false
  return clean.toLowerCase().startsWith(`${userId.toLowerCase()}/`)
}
