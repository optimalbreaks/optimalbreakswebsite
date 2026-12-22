/**
 * Registra una reproducción de pista (preview Beatport/Bandcamp o YouTube inline)
 * en Supabase (`track_play_events`). Debounce corto por pestaña para no inflar
 * el contador con reintentos del reproductor o doble tap accidental.
 * Pausar y volver a dar al play no llama aquí: no es otra escucha.
 * Sí llama el botón de empezar de nuevo y un salto atrás de ≥ 1 min.
 */
const DEBOUNCE_MS = 4000
const lastLoggedAt = new Map<string, number>()
const inFlight = new Set<string>()

export function logTrackPlay(canonicalKey: string): void {
  if (typeof window === 'undefined' || !canonicalKey) return

  const now = Date.now()
  const prev = lastLoggedAt.get(canonicalKey)
  if (prev != null && now - prev < DEBOUNCE_MS) return
  if (inFlight.has(canonicalKey)) return

  inFlight.add(canonicalKey)

  void fetch('/api/track-play', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ canonicalKey }),
  })
    .then((r) => {
      if (!r.ok) return
      lastLoggedAt.set(canonicalKey, Date.now())
    })
    .catch(() => {})
    .finally(() => {
      inFlight.delete(canonicalKey)
    })
}

// ─── Liga de usuarios: tiempo escuchado y compartidos (22 dic 2026) ─────────
// Datos para dos columnas de la liga (docs/VOTOS_GAMIFICACION.md, migración 123).
// Van a la misma ruta que la escucha; el servidor solo los guarda si hay sesión.
// Nada de aquí toca el reproductor: el oyente de `timeupdate` solo lee.

/** Se manda al juntar un minuto; el resto sale al ocultar o cerrar la página. */
const LISTEN_FLUSH_SECONDS = 60
/** Un salto mayor entre dos `timeupdate` es arrastrar la barra, no escuchar. */
const LISTEN_MAX_STEP_SECONDS = 5
let listenPending = 0
let listenHooksInstalled = false
const listenLast = new WeakMap<HTMLAudioElement, { src: string; t: number }>()

function postActivity(payload: Record<string, unknown>): void {
  try {
    const body = JSON.stringify(payload)
    const ok = typeof navigator.sendBeacon === 'function' &&
      navigator.sendBeacon('/api/track-play', new Blob([body], { type: 'text/plain' }))
    if (!ok) {
      void fetch('/api/track-play', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } })
        .catch(() => {})
    }
  } catch { /* no-op */ }
}

function flushListenTime(minSeconds: number): void {
  const s = Math.floor(listenPending)
  if (s < minSeconds) return
  listenPending -= s
  postActivity({ listenSeconds: s })
}

/**
 * Cuenta los segundos que suena de verdad un `<audio>` propio (preview o MP3 de
 * una sesión): suma lo que avanza `currentTime` entre dos `timeupdate` del mismo
 * `src`. Así no depende de temporizadores, que el móvil frena en segundo plano.
 * Pausado, mudo, con otro `src` o con un salto de la barra no suma.
 * YouTube y SoundCloud incrustados no pasan por aquí.
 */
export function watchListenTime(
  el: HTMLAudioElement,
  /** `src` del elemento → URL de la cola (un `blob:` de la pista en memoria no dice qué tema es). */
  resolveSrc?: (attr: string | null) => string | null,
): void {
  if (typeof window === 'undefined') return
  try {
    el.addEventListener('timeupdate', () => {
      try {
        const t = el.currentTime
        const src = el.currentSrc || ''
        const prev = listenLast.get(el)
        listenLast.set(el, { src, t })
        if (!prev || prev.src !== src || el.paused || el.muted || el.volume === 0) return
        const d = t - prev.t
        if (!(d > 0) || d > LISTEN_MAX_STEP_SECONDS) return
        try {
          const attr = el.getAttribute('src')
          const trackId = parkineoTrackIdFromSrc((resolveSrc ? resolveSrc(attr) : attr) || src)
          if (trackId) addParkineoListen(trackId, d)
        } catch { /* el concurso no frena la liga */ }
        listenPending += d
        if (listenPending >= LISTEN_FLUSH_SECONDS) flushListenTime(LISTEN_FLUSH_SECONDS)
      } catch { /* contar nunca rompe el reproductor */ }
    }, { passive: true })
    if (!listenHooksInstalled) {
      listenHooksInstalled = true
      window.addEventListener('pagehide', () => { flushListenTime(5); flushAllParkineoListens() })
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) return
        flushListenTime(5)
        flushAllParkineoListens()
      })
    }
  } catch { /* no-op */ }
}

// ─── Concurso Parkineo: segundos escuchados de cada tema (22 dic 2026) ──────
// Para puntuar un tema hay que haberlo escuchado 30 segundos (migraciones 126 y 127,
// regla `parkineo` 10quater). El mismo oyente de arriba suma lo que suena de un
// `/api/parkineo-audio/<id>` y lo manda a `/api/parkineo-play`. La tabla del concurso
// escucha `PARKINEO_LISTEN_EVENT` para abrir las estrellas sin recargar.
// Manda el servidor: `confirmed` es lo que él ha guardado; `seconds`, lo que lleva la
// pestaña (con lo que aún no ha salido). Solo lee: no toca el reproductor.

export const PARKINEO_LISTEN_EVENT = 'ob-parkineo-listen'
export type ParkineoListenDetail = { id: string; seconds: number; confirmed: number }

const PARKINEO_AUDIO_RE = /\/api\/parkineo-audio\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
/** Hasta llegar al mínimo se avisa cada 10 s; después, cada 30. */
const PARKINEO_LISTEN_GOAL = 30
const PARKINEO_STEP_BEFORE = 10
const PARKINEO_STEP_AFTER = 30

type ParkineoListen = { known: number; pending: number; flying: number; busy: boolean; dead: boolean; shown: string }
const parkineoListens = new Map<string, ParkineoListen>()
let parkineoListenOwner: string | null = null

function parkineoTrackIdFromSrc(src: string | null): string | null {
  if (!src) return null
  const m = PARKINEO_AUDIO_RE.exec(src)
  return m ? m[1].toLowerCase() : null
}

function parkineoListenOf(id: string): ParkineoListen {
  let s = parkineoListens.get(id)
  if (!s) {
    s = { known: 0, pending: 0, flying: 0, busy: false, dead: false, shown: '' }
    parkineoListens.set(id, s)
  }
  return s
}

function emitParkineoListen(id: string, s: ParkineoListen): void {
  const seconds = Math.floor(s.known + s.pending + s.flying)
  const mark = `${seconds}:${s.known}`
  if (mark === s.shown) return
  s.shown = mark
  try {
    const detail: ParkineoListenDetail = { id, seconds, confirmed: s.known }
    window.dispatchEvent(new CustomEvent(PARKINEO_LISTEN_EVENT, { detail }))
  } catch { /* no-op */ }
}

function flushParkineoListen(id: string, s: ParkineoListen): void {
  if (s.busy || s.dead) return
  const n = Math.floor(s.pending)
  if (n < 1) return
  s.pending -= n
  s.flying += n
  s.busy = true
  void fetch('/api/parkineo-play', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'track', id, seconds: n }),
  })
    .then(async (r) => {
      // Tema que no está publicado (cola del panel): no se cuenta ni se insiste.
      if (r.status === 404) s.dead = true
      if (!r.ok) return
      const json: { seconds?: number | null } = await r.json().catch(() => ({}))
      if (typeof json.seconds === 'number') s.known = Math.max(s.known, json.seconds)
    })
    .catch(() => {
      // Sin red: esos segundos vuelven a la cola y salen con el siguiente aviso.
      s.pending += n
    })
    .finally(() => {
      s.flying = Math.max(0, s.flying - n)
      s.busy = false
      emitParkineoListen(id, s)
    })
}

function addParkineoListen(id: string, d: number): void {
  const s = parkineoListenOf(id)
  if (s.dead) return
  s.pending += d
  emitParkineoListen(id, s)
  const reaching = s.known < PARKINEO_LISTEN_GOAL && s.known + s.pending >= PARKINEO_LISTEN_GOAL
  const step = s.known < PARKINEO_LISTEN_GOAL ? PARKINEO_STEP_BEFORE : PARKINEO_STEP_AFTER
  if (reaching || s.pending >= step) flushParkineoListen(id, s)
}

function flushAllParkineoListens(): void {
  try {
    parkineoListens.forEach((s, id) => flushParkineoListen(id, s))
  } catch { /* no-op */ }
}

/**
 * Lo que el servidor tiene guardado de esta cuenta (GET `/api/parkineo/tracks`).
 * Al cambiar de cuenta en la misma pestaña se empieza de cero.
 */
export function seedParkineoListens(userId: string, listened: Record<string, number>): void {
  if (typeof window === 'undefined') return
  if (parkineoListenOwner !== userId) {
    parkineoListens.clear()
    parkineoListenOwner = userId
  }
  for (const [id, seconds] of Object.entries(listened)) {
    if (!(seconds > 0)) continue
    const s = parkineoListenOf(id.toLowerCase())
    s.known = Math.max(s.known, Math.floor(seconds))
  }
}

/** Foto de lo que lleva cada tema en esta pestaña, para pintar la tabla al cargar. */
export function parkineoListenSnapshot(): Record<string, { seconds: number; confirmed: number }> {
  const out: Record<string, { seconds: number; confirmed: number }> = {}
  parkineoListens.forEach((s, id) => {
    out[id] = { seconds: Math.floor(s.known + s.pending + s.flying), confirmed: s.known }
  })
  return out
}

export type ShareKind = 'link' | 'social' | 'story' | 'reel' | 'facebook'

/** Apunta que se ha pulsado compartir. `url` puede ser absoluta: se guarda la ruta. */
export function logShare(kind: ShareKind, url: string): void {
  if (typeof window === 'undefined' || !url) return
  try {
    let target = url
    try {
      const u = new URL(url, window.location.origin)
      const own = u.origin === window.location.origin || /(^|\.)optimalbreaks\.com$/i.test(u.hostname)
      target = own ? u.pathname + u.search : u.href
    } catch { /* se queda como vino */ }
    postActivity({ share: { kind, target: target.slice(0, 300) } })
  } catch { /* no-op */ }
}
