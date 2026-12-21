// ============================================
// OPTIMAL BREAKS — Bloqueo: 20 temas guardados en 30 días (21 dic 2026)
// ----------------------------------------------
// Una cuenta con sesión y menos de MIN_SAVES_TO_UNLOCK temas guardados en los
// últimos SAVES_GATE_WINDOW_DAYS días puede pasear por la web, pero la ve sombreada con un aviso en el centro que
// lleva a /votatus20. Esa página es la única donde puede hacer algo: elegir
// canciones hasta llegar a la cifra. /topalltimes no cambia.
// Sin exentos: jurado, concursantes, colaboradores y admin pasan por lo mismo.
// El visitante sin sesión no se bloquea.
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

function hashSeed(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Baraja estable: la misma semilla (el id de la cuenta) da siempre el mismo orden,
 * así la lista no cambia de sitio al recargar ni al pulsar un «+».
 */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const out = [...items]
  let a = hashSeed(seed)
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
