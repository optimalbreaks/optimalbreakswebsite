// ============================================
// OPTIMAL BREAKS — Bloqueo: 20 temas guardados en 30 días (21 dic 2026)
// ----------------------------------------------
// Una cuenta con sesión y menos de MIN_SAVES_TO_UNLOCK temas guardados en los
// últimos SAVES_GATE_WINDOW_DAYS días puede pasear por la web, pero la ve sombreada con un aviso en el centro que
// lleva a /votatus20. Esa página es la única donde puede hacer algo: elegir
// canciones hasta llegar a la cifra, entre todo el catálogo (urna, más abajo).
// /topalltimes no cambia.
// Sin exentos: jurado, concursantes, colaboradores y admin pasan por lo mismo.
// El visitante sin sesión no se sombrea, pero no reproduce nada (guestPlaybackDenied, abajo).
// Módulo neutro (lo importan el cliente y /api/parkineo/tracks).
// ============================================

export const MIN_SAVES_TO_UNLOCK = 20

/**
 * Ventana móvil: cuentan los «+» de los últimos 30 días. Quien llegó a 20 y deja de
 * votar vuelve a quedar bloqueado cuando el más antiguo de esos 20 cumple 30 días.
 */
export const SAVES_GATE_WINDOW_DAYS = 30

/** Inicio de la ventana (ISO), para filtrar `saved_chart_tracks.created_at`. */
export function savesGateWindowStartIso(now = Date.now()): string {
  return new Date(now - SAVES_GATE_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
}

/** Segmento de la página de votar (el mismo en los dos idiomas). */
export const SAVES_GATE_VOTE_SEGMENT = 'votatus20'

/** Página donde se suman los temas mientras dura el bloqueo. */
export function savesGateListPath(lang: string): string {
  return `/${lang}/${SAVES_GATE_VOTE_SEGMENT}`
}

/** Rutas que no se sombrean con el bloqueo: la de votar, entrar/salir y los textos legales. */
const OPEN_SEGMENTS = new Set([SAVES_GATE_VOTE_SEGMENT, 'login', 'reset-password', 'auth', 'privacy', 'cookies', 'terms'])

export function savesGateAllowsPath(pathname: string): boolean {
  const seg = pathname.split('/').filter(Boolean)[1] || ''
  return OPEN_SEGMENTS.has(seg)
}

// --- Sin sesión no suena nada (21 dic 2026) ---
// Ni ▶ ni «+» sin cuenta. Cada arranque de audio pregunta aquí antes de tocar el
// <audio> o montar un iframe; si no hay sesión, no arranca y se abre el aviso
// (GuestPlayNotice, en el layout). El aviso escribe el estado de la sesión en
// cuanto AuthProvider lo sabe; antes se mira si hay cookie de sesión de Supabase.
export const GUEST_PLAY_EVENT = 'ob:guest-play'
let guestKnown: boolean | null = null

export function setGuestPlaybackState(isGuest: boolean | null) {
  guestKnown = isGuest
}

function hasSupabaseSessionCookie(): boolean {
  try {
    return /(?:^|;\s*)sb-[^=]*-auth-token/.test(document.cookie)
  } catch {
    return true
  }
}

export type GuestNoticeKind = 'play' | 'contest'

/** `true` = no hay sesión: no se reproduce y sale el aviso. Llamar dentro del clic. */
export function guestPlaybackDenied(kind: GuestNoticeKind = 'play'): boolean {
  if (typeof window === 'undefined') return false
  const guest = guestKnown ?? !hasSupabaseSessionCookie()
  if (!guest) return false
  window.dispatchEvent(new CustomEvent<GuestNoticeKind>(GUEST_PLAY_EVENT, { detail: kind }))
  return true
}

function hashSeed(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// --- Urna de /votatus20: el catálogo entero, sin ranking (21 dic 2026) ---
// Antes la lista salía de las 300 más votadas y cada «+» obligado caía sobre las
// mismas canciones. Ahora sale todo el catálogo (tienda y YouTube), barajado. Los
// filtros van todos encendidos al entrar: apagar uno lo decide quien vota.
export const VOTE_ERAS = ['2026', '2020', '2010', '2000', 'old'] as const
export type VoteEra = (typeof VOTE_ERAS)[number]

/** Escena = país de la ficha del artista (o del sello). `none`: nadie del crédito tiene ficha con país. */
export const VOTE_SCENES = ['es', 'uk', 'us', 'au', 'east', 'world', 'none'] as const
export type VoteScene = (typeof VOTE_SCENES)[number]

/** `store`: Beatport, Bandcamp, SoundCloud y exclusivas. `youtube`: archivo en vídeo. */
export const VOTE_FORMATS = ['store', 'youtube'] as const
export type VoteFormat = (typeof VOTE_FORMATS)[number]

/** Canciones por tanda. Dentro de una tanda no se repite artista. */
export const VOTE_POOL_BATCH = 50

export function voteEraOfYear(year: number | null | undefined): VoteEra | null {
  if (typeof year !== 'number' || !Number.isFinite(year)) return null
  if (year >= 2026) return '2026'
  if (year >= 2020) return '2020'
  if (year >= 2010) return '2010'
  if (year >= 2000) return '2000'
  return 'old'
}

/**
 * Puesto de un tema en la baraja de una cuenta: la misma semilla (el id de la cuenta)
 * da siempre el mismo número para el mismo tema. El orden no cambia al recargar, al
 * pulsar un «+», al tocar un filtro ni cuando entran temas nuevos en el catálogo.
 */
export function voteOrderKey(seed: string, id: string): number {
  let h = hashSeed(`${seed}:${id}`)
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}
