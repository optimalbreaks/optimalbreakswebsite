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
export function watchListenTime(el: HTMLAudioElement): void {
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
        listenPending += d
        if (listenPending >= LISTEN_FLUSH_SECONDS) flushListenTime(LISTEN_FLUSH_SECONDS)
      } catch { /* contar nunca rompe el reproductor */ }
    }, { passive: true })
    if (!listenHooksInstalled) {
      listenHooksInstalled = true
      window.addEventListener('pagehide', () => flushListenTime(5))
      document.addEventListener('visibilitychange', () => { if (document.hidden) flushListenTime(5) })
    }
  } catch { /* no-op */ }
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
