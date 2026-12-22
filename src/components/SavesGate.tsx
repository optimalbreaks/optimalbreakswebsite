// ============================================
// OPTIMAL BREAKS — Bloqueo: 20 temas guardados en 30 días (21 dic 2026)
// ----------------------------------------------
// Vive en el layout. Con sesión y menos de 20 temas guardados en los últimos 30 días:
// - la primera vez sale la bienvenida («Hola, …»: funcionalidad limitada, elige 20);
// - la web se puede pasear con el menú, pero cada página va sombreada y con un
//   aviso en el centro que lleva a /votatus20 (entrar/salir y los textos legales no);
// - en /votatus20 queda bajo el menú la barra con el contador («5 votadas · te quedan 15»)
//   y el pie va apagado (clase `ob-saves-pick` en <body>).
// Nadie es llevado a otra página: /topalltimes no cambia.
// Al llegar a 20 sale la celebración y la cuenta queda abierta.
// Cuenta con ficha reclamada: el «+» a un tema que la acredita no cuenta, y la barra
// y el aviso lo dicen («Tus propios temas no cuentan para los 20»).
// Reglas y rutas: src/lib/saves-gate.ts. Recuento: useSavesGate (useUserData).
// ============================================

'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '@/components/AuthProvider'
import { markSavesGateOpen, useSavesGate } from '@/hooks/useUserData'
import {
  GUEST_PLAY_EVENT,
  SAVES_GATE_WINDOW_DAYS,
  savesGateAllowsPath,
  savesGateListPath,
  setGuestPlaybackState,
} from '@/lib/saves-gate'
import { PARKINEO_CONTEST_PROMO, parkineoContestHref } from '@/lib/parkineo-tracks'
import type { Locale } from '@/lib/i18n-config'

/** Adónde iba la persona cuando el bloqueo la llevó a la lista. */
const SS_FROM = 'ob_saves_gate_from'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif" } as const

const CONFETTI = ['var(--yellow)', 'var(--red)', 'var(--acid)', 'var(--uv)', 'var(--cyan)', 'var(--paper)']

function readFrom(): string | null {
  try {
    const v = window.sessionStorage.getItem(SS_FROM)
    return v && v.startsWith('/') && !v.startsWith('//') ? v : null
  } catch {
    return null
  }
}

/** La bienvenida se enseña una vez por cuenta y dispositivo. */
const LS_WELCOME = 'ob_saves_gate_welcome:'

function welcomeSeen(userId: string): boolean {
  try {
    return window.localStorage.getItem(LS_WELCOME + userId) === '1'
  } catch {
    return false
  }
}

function markWelcomeSeen(userId: string) {
  try {
    window.localStorage.setItem(LS_WELCOME + userId, '1')
  } catch {
    /* sin storage */
  }
}

function clearFrom() {
  try {
    window.sessionStorage.removeItem(SS_FROM)
  } catch {
    /* sin storage */
  }
}

export default function SavesGate({ lang }: { lang: Locale }) {
  const es = lang === 'es'
  const days = SAVES_GATE_WINDOW_DAYS
  const pathname = usePathname() || ''
  const { user } = useAuth()
  const gate = useSavesGate()
  const { locked, reached, userId, count, min, remaining, ownRule, ownSkipped } = gate
  const listPath = savesGateListPath(lang)
  /** La página de votar: ahí va la barra con el contador y la web se queda fuera. */
  const onVote = pathname === listPath || pathname.startsWith(`${listPath}/`)
  /** El resto de la web (menos entrar/salir y los textos legales): sombreada, con el aviso en el centro. */
  const shaded = locked && !savesGateAllowsPath(pathname)

  const [wasLocked, setWasLocked] = useState(false)
  const [welcome, setWelcome] = useState(false)
  const [celebrate, setCelebrate] = useState(false)
  const [from, setFrom] = useState<string | null>(null)

  // Estado derivado del recuento. La bienvenida sale la primera vez que esta cuenta ve
  // el bloqueo en este dispositivo; la celebración, solo si esta sesión vio el bloqueo.
  if (locked && !wasLocked) {
    setWasLocked(true)
    if (userId && !welcomeSeen(userId)) setWelcome(true)
  }
  if (!userId && (wasLocked || welcome)) {
    setWasLocked(false)
    setWelcome(false)
  }
  if (reached && wasLocked) {
    setWasLocked(false)
    setWelcome(false)
    setFrom(readFrom())
    setCelebrate(true)
  }

  // Al llegar al mínimo la cuenta queda abierta (y apuntada en este dispositivo).
  useEffect(() => {
    if (reached && userId) markSavesGateOpen(userId)
  }, [reached, userId])

  // `ob-saves-locked`: cuenta bloqueada, en cualquier página. `ob-saves-pick`: además está
  // en la página de votar (ahí se quita la franja de promoción y se apaga el pie; globals.css).
  useEffect(() => {
    if (!locked) return
    document.body.classList.add('ob-saves-locked')
    return () => document.body.classList.remove('ob-saves-locked')
  }, [locked])

  useEffect(() => {
    if (!locked || !onVote) return
    document.body.classList.add('ob-saves-pick')
    return () => document.body.classList.remove('ob-saves-pick')
  }, [locked, onVote])

  // La última página sombreada que pisó: al desbloquear se le ofrece volver. La portada no cuenta.
  useEffect(() => {
    if (!shaded) return
    if (pathname.split('/').filter(Boolean).length < 2) return
    try {
      window.sessionStorage.setItem(SS_FROM, `${pathname}${window.location.search}`)
    } catch {
      /* sin storage */
    }
  }, [shaded, pathname])

  // La barra del contador se pega justo debajo de la cabecera (fija en móvil, sticky en escritorio).
  const [headerH, setHeaderH] = useState(0)
  const barOn = locked && onVote
  useEffect(() => {
    if (!barOn) return
    const el = document.querySelector('header')
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setHeaderH(Math.round(el.getBoundingClientRect().height)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [barOn])

  const welcomeOpen = welcome && locked && (onVote || shaded)
  const modalOpen = celebrate || welcomeOpen
  useEffect(() => {
    if (!modalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (userId) markWelcomeSeen(userId)
      clearFrom()
      setWelcome(false)
      setCelebrate(false)
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [modalOpen, userId])

  const closeCelebration = () => {
    clearFrom()
    setCelebrate(false)
  }

  const closeWelcome = () => {
    if (userId) markWelcomeSeen(userId)
    setWelcome(false)
  }

  // El nombre que la persona escribió al registrarse; sin él, el saludo va solo.
  const firstName = String(user?.user_metadata?.full_name || '').trim().split(/\s+/)[0] || ''

  if (celebrate) {
    const btn =
      'inline-flex min-h-11 items-center justify-center border-[3px] border-[var(--ink)] px-4 py-2 text-center no-underline shadow-[4px_4px_0_var(--ink)] transition-transform hover:translate-y-[1px] hover:shadow-[2px_2px_0_var(--ink)] cursor-pointer'
    const btnStyle = { ...DISPLAY, fontWeight: 900, fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase' } as const
    return (
      <div
        data-ob-overlay
        className="fixed inset-0 z-[220] flex items-center justify-center overflow-hidden bg-black/75 p-3 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="saves-gate-done-title"
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden" aria-hidden>
          {Array.from({ length: 36 }, (_, i) => (
            <span
              key={i}
              className="absolute top-0 block"
              style={{
                left: `${(i * 37) % 100}%`,
                width: i % 3 === 0 ? 14 : 9,
                height: i % 3 === 0 ? 9 : 14,
                background: CONFETTI[i % CONFETTI.length],
                border: '2px solid var(--ink)',
                animation: `ob-saves-confetti ${2.4 + (i % 5) * 0.45}s linear ${(i % 9) * 0.22}s infinite`,
              }}
            />
          ))}
        </div>

        <div className="relative z-10 w-full max-w-lg border-[5px] border-[var(--ink)] bg-[var(--yellow)] text-[var(--ink)] shadow-[8px_8px_0_rgba(0,0,0,0.45)] max-h-[calc(100dvh-1.5rem)] overflow-y-auto">
          <div className="danger-bar" />
          <div className="p-5 sm:p-7">
            <span
              className="inline-block border-2 border-[var(--ink)] bg-[var(--ink)] px-2 py-1 text-[var(--acid)]"
              style={{ ...MONO, fontWeight: 700, fontSize: '11px', letterSpacing: '3px' }}
            >
              {min} / {min}
            </span>
            <h2
              id="saves-gate-done-title"
              className="mt-3 uppercase leading-[0.95]"
              style={{ ...DISPLAY, fontWeight: 900, fontSize: 'clamp(30px, 8vw, 46px)', letterSpacing: '-0.02em' }}
            >
              {es ? '¡Felicidades!' : 'Congratulations!'}
            </h2>
            <p className="mt-3" style={{ ...DISPLAY, fontWeight: 900, fontSize: '15px', lineHeight: 1.3 }}>
              {es ? `Ya tienes tus ${min} canciones de los últimos ${days} días.` : `You have your ${min} tracks from the last ${days} days.`}
            </p>
            <p className="mt-2" style={{ ...MONO, fontSize: '14px', lineHeight: 1.5 }}>
              {es
                ? `La app está abierta: calcula tus almas gemelas, entra en cualquier artista y vota en nuestro concurso. Sigue abierta mientras tengas ${min} canciones votadas en los últimos ${days} días.`
                : `The whole app is open: find your soulmates, open any artist and vote in our contest. It stays open while you have ${min} tracks voted in the last ${days} days.`}
            </p>

            <div className="mt-5 flex flex-col gap-3">
              {from ? (
                <Link href={from} onClick={closeCelebration} className={`${btn} bg-[var(--red)] text-white`} style={btnStyle}>
                  {es ? 'Seguir adonde iba' : 'Carry on where I was going'}
                </Link>
              ) : null}
              {PARKINEO_CONTEST_PROMO ? (
                <Link
                  href={parkineoContestHref(lang)}
                  onClick={closeCelebration}
                  className={`${btn} ${from ? 'bg-[var(--paper)] text-[var(--ink)]' : 'bg-[var(--red)] text-white'}`}
                  style={btnStyle}
                >
                  {es ? 'Votar en el concurso' : 'Vote in the contest'}
                </Link>
              ) : null}
              <Link
                href={`/${lang}/mi-cuenta/almas-gemelas`}
                onClick={closeCelebration}
                className={`${btn} bg-[var(--uv)] text-white`}
                style={btnStyle}
              >
                {es ? 'Mis almas gemelas' : 'My soulmates'}
              </Link>
              <Link
                href={`/${lang}/topalltimes`}
                onClick={closeCelebration}
                className={`${btn} bg-[var(--ink)] text-[var(--paper)]`}
                style={btnStyle}
              >
                {es ? 'Ver el Top histórico' : 'See the all-time top'}
              </Link>
            </div>
          </div>
          <div className="danger-bar" />
        </div>
      </div>
    )
  }

  if (!locked) return null

  const headline = es
    ? `${count} en ${days} días · ${remaining === 1 ? 'te queda' : 'te quedan'} ${remaining}`
    : `${count} in ${days} days · ${remaining} to go`

  // Ficha reclamada: el «+» a un tema que la acredita se guarda, pero no cuenta para el mínimo.
  const ownNotice = !ownRule
    ? null
    : es
      ? `Tus propios temas no cuentan para los ${min}${ownSkipped > 0 ? ` · tienes ${ownSkipped} ${ownSkipped === 1 ? 'votado que no suma' : 'votados que no suman'}` : ''}`
      : `Your own tracks don't count towards the ${min}${ownSkipped > 0 ? ` · you have ${ownSkipped} voted that ${ownSkipped === 1 ? "doesn't" : "don't"} add up` : ''}`

  const welcomeCta =
    'mt-5 inline-flex min-h-11 w-full items-center justify-center border-[3px] border-[var(--ink)] bg-[var(--red)] px-4 py-2 text-white no-underline shadow-[4px_4px_0_var(--ink)] transition-transform hover:translate-y-[1px] hover:shadow-[2px_2px_0_var(--ink)] cursor-pointer'
  const welcomeCtaStyle = { ...DISPLAY, fontWeight: 900, fontSize: '13px', letterSpacing: '0.5px', textTransform: 'uppercase' } as const
  const welcomeCtaLabel = es ? `Elegir mis ${min} canciones` : `Pick my ${min} tracks`

  const welcomeModal = welcomeOpen ? (
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center bg-black/75 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="saves-gate-welcome-title"
    >
      <div className="relative w-full max-w-lg border-[5px] border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] shadow-[8px_8px_0_rgba(0,0,0,0.45)] max-h-[calc(100dvh-1.5rem)] overflow-y-auto">
        <div className="danger-bar" />
        <div className="p-5 sm:p-7">
          <span
            className="inline-block border-2 border-[var(--ink)] bg-[var(--red)] px-2 py-1 text-white"
            style={{ ...MONO, fontWeight: 700, fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase' }}
          >
            {es ? 'Funcionalidad limitada' : 'Limited access'}
          </span>
          <h2
            id="saves-gate-welcome-title"
            className="mt-3 uppercase leading-[0.95] break-words"
            style={{ ...DISPLAY, fontWeight: 900, fontSize: 'clamp(28px, 7.5vw, 42px)', letterSpacing: '-0.02em' }}
          >
            {es ? (firstName ? `Hola, ${firstName}` : 'Hola') : firstName ? `Hi, ${firstName}` : 'Hi'}
          </h2>
          <p className="mt-3" style={{ ...DISPLAY, fontWeight: 900, fontSize: '15px', lineHeight: 1.3 }}>
            {es ? 'Gracias por entrar en Optimal Breaks.' : 'Thanks for signing in to Optimal Breaks.'}
          </p>
          <p className="mt-2" style={{ ...MONO, fontSize: '14px', lineHeight: 1.5 }}>
            {es
              ? `Por ahora tienes una funcionalidad limitada. Para desbloquearla y usar la web a tu antojo y libre albedrío, elige al menos ${min} canciones para tu lista entre todas las que hay en nuestra web. Para que siga abierta, ten siempre ${min} canciones votadas en los últimos ${days} días.`
              : `For now your access is limited. To unlock it and use the site as you please, pick at least ${min} tracks for your list from everything on our site. To keep it open, always have ${min} tracks voted in the last ${days} days.`}
          </p>
          <ol className="mt-4 grid gap-2 pl-0" style={{ ...MONO, fontSize: '13px', lineHeight: 1.4, listStyle: 'none' }}>
            {(es
              ? [
                  'Dale al play y escucha.',
                  `Pulsa + en las que te gusten. Arriba llevas la cuenta hasta ${min}.`,
                  'Salen al azar, sin ranking. Si no encuentras las tuyas, búscalas por artista, sello o título, o carga más al final de la lista.',
                ]
              : [
                  'Press play and listen.',
                  `Hit + on the ones you like. The counter at the top runs up to ${min}.`,
                  'They come up at random, with no ranking. If you can’t find yours, search by artist, label or title, or load more at the end of the list.',
                ]
            ).map((line, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span
                  className="mt-[1px] inline-flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[var(--ink)] bg-[var(--yellow)]"
                  style={{ ...DISPLAY, fontWeight: 900, fontSize: '11px' }}
                  aria-hidden
                >
                  {i + 1}
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ol>
          {onVote ? (
            <button type="button" onClick={closeWelcome} autoFocus className={welcomeCta} style={welcomeCtaStyle}>
              {welcomeCtaLabel}
            </button>
          ) : (
            <Link href={listPath} onClick={closeWelcome} autoFocus className={welcomeCta} style={welcomeCtaStyle}>
              {welcomeCtaLabel}
            </Link>
          )}
        </div>
        <div className="danger-bar" />
      </div>
    </div>
  ) : null

  // Resto de la web: se puede pasear, pero va sombreada y el aviso del centro lleva a votar.
  // Queda por debajo de la cabecera (z-100) para que el menú siga funcionando.
  if (!onVote) {
    if (!shaded) return null
    if (welcomeOpen) return welcomeModal
    return (
      <div
        data-ob-overlay
        role="region"
        aria-label={es ? 'App bloqueada hasta votar 20 canciones' : 'App locked until you vote 20 tracks'}
        className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4"
      >
        <div className="w-full max-w-md">
          <Link
            href={listPath}
            className="block border-[5px] border-[var(--ink)] bg-[var(--yellow)] text-[var(--ink)] no-underline shadow-[8px_8px_0_rgba(0,0,0,0.45)] transition-transform hover:-translate-y-[2px]"
          >
            <div className="danger-bar" />
            <div className="p-5 sm:p-6">
              <span
                className="inline-block border-2 border-[var(--ink)] bg-[var(--ink)] px-2 py-1 text-[var(--yellow)]"
                style={{ ...MONO, fontWeight: 700, fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase' }}
              >
                {es ? 'App bloqueada' : 'App locked'}
              </span>
              <div className="mt-3 flex items-center gap-3">
                <span
                  className="shrink-0 border-[3px] border-[var(--ink)] bg-[var(--ink)] px-2 py-1 leading-none text-[var(--yellow)] tabular-nums"
                  style={{ ...DISPLAY, fontWeight: 900, fontSize: '26px' }}
                >
                  {count}
                  <span style={{ fontSize: '13px' }}>/{min}</span>
                </span>
                <h2
                  className="m-0 uppercase leading-[0.98]"
                  style={{ ...DISPLAY, fontWeight: 900, fontSize: 'clamp(20px, 5.6vw, 28px)', letterSpacing: '-0.02em' }}
                >
                  {es ? `Vota tus ${min} canciones` : `Vote your ${min} tracks`}
                </h2>
              </div>
              <p className="m-0 mt-3" style={{ ...MONO, fontSize: '14px', lineHeight: 1.45 }}>
                {es
                  ? `Puedes pasear por la web, pero está apagada. Se abre con ${min} canciones votadas en los últimos ${days} días.${count > 0 ? ` Llevas ${count}; ${remaining === 1 ? 'te queda' : 'te quedan'} ${remaining}.` : ''}`
                  : `You can look around, but the site is off. It opens with ${min} tracks voted in the last ${days} days.${count > 0 ? ` You have ${count}; ${remaining} to go.` : ''}`}
              </p>
              {ownNotice ? (
                <p className="m-0 mt-2" style={{ ...MONO, fontWeight: 700, fontSize: '13px', lineHeight: 1.4 }}>
                  {ownNotice}.
                </p>
              ) : null}
              <span
                className="mt-4 inline-flex min-h-11 w-full items-center justify-center border-[3px] border-[var(--ink)] bg-[var(--red)] px-4 py-2 text-white shadow-[4px_4px_0_var(--ink)]"
                style={{ ...DISPLAY, fontWeight: 900, fontSize: '13px', letterSpacing: '0.5px', textTransform: 'uppercase' }}
              >
                {es ? `Votar mis ${min} →` : `Vote my ${min} →`}
              </span>
            </div>
            <div className="danger-bar" />
          </Link>

        </div>
      </div>
    )
  }

  return (
    <>
    {welcomeModal}
    <div
      data-ob-overlay
      role="region"
      aria-label={es ? 'App bloqueada hasta votar 20 canciones' : 'App locked until you vote 20 tracks'}
      className="sticky z-[85] border-b-4 border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]"
      style={{ top: headerH }}
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-5 sm:px-4 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className="shrink-0 border-[3px] border-[var(--yellow)] bg-[var(--yellow)] px-2 py-1 leading-none text-[var(--ink)] tabular-nums"
            style={{ ...DISPLAY, fontWeight: 900, fontSize: '22px' }}
            aria-hidden
          >
            {count}
            <span style={{ fontSize: '12px' }}>/{min}</span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="m-0 uppercase text-[var(--yellow)]" style={{ ...MONO, fontWeight: 700, fontSize: '10px', letterSpacing: '3px' }}>
              {es ? 'App bloqueada' : 'App locked'}
            </p>
            <p className="m-0 uppercase leading-tight" style={{ ...DISPLAY, fontWeight: 900, fontSize: 'clamp(13px, 3.6vw, 17px)' }} aria-live="polite">
              {headline}
            </p>
            {ownNotice ? (
              <p className="m-0 mt-1 text-[var(--yellow)]" style={{ ...MONO, fontWeight: 700, fontSize: '11px', lineHeight: 1.3 }} aria-live="polite">
                {ownNotice}
              </p>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 sm:flex-1">
          <div className="flex gap-[2px]" aria-hidden>
            {Array.from({ length: min }, (_, i) => (
              <span
                key={i}
                className={`h-2.5 flex-1 border border-white/40 ${i < count ? 'bg-[var(--acid)]' : 'bg-transparent'}`}
              />
            ))}
          </div>
          {/* En móvil la barra va pegada bajo el menú: solo contador y progreso, para no comerse la pantalla. */}
          <p className="m-0 mt-1.5 hidden text-white/80 sm:block" style={{ ...MONO, fontSize: '12px', lineHeight: 1.35 }}>
            {es
              ? `Pulsa + en los temas que te gusten. Con ${min} votados en los últimos ${days} días se abre todo: almas gemelas, artistas y el voto del concurso.`
              : `Hit + on the tracks you like. With ${min} voted in the last ${days} days everything opens: soulmates, artists and the contest vote.`}
          </p>
        </div>

      </div>

    </div>
    </>
  )
}

/**
 * Sin sesión no suena nada (21 dic 2026). Cada ▶ pregunta a `guestPlaybackDenied`
 * (src/lib/saves-gate.ts); si no hay sesión, no arranca y este aviso se abre.
 * Al entrar vuelve a la misma página.
 */
export function GuestPlayNotice({ lang }: { lang: Locale }) {
  const { user, loading } = useAuth()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<'play' | 'contest'>('play')
  const es = lang === 'es'

  useEffect(() => {
    setGuestPlaybackState(loading ? null : !user)
  }, [user, loading])

  useEffect(() => {
    const onDenied = (e: Event) => {
      setKind((e as CustomEvent<string>).detail === 'contest' ? 'contest' : 'play')
      setOpen(true)
    }
    window.addEventListener(GUEST_PLAY_EVENT, onDenied)
    return () => window.removeEventListener(GUEST_PLAY_EVENT, onDenied)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open || user) return null
  const here = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : pathname
  const loginHref = `/${lang}/login?next=${encodeURIComponent(here || `/${lang}`)}`

  return createPortal(
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/60 p-4"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ob-guest-play-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[360px] border-[4px] border-[var(--ink)] bg-[var(--red)] p-6 text-[var(--yellow)] shadow-[8px_8px_0_var(--ink)]"
        style={{ transform: 'rotate(-1deg)' }}
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute right-3 top-2 cursor-pointer border-0 bg-transparent text-[18px] leading-none text-[var(--yellow)] hover:text-white"
          aria-label={es ? 'Cerrar' : 'Close'}
        >
          ✕
        </button>
        <p
          id="ob-guest-play-title"
          className="m-0 uppercase"
          style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '17px', lineHeight: 1.3, letterSpacing: '-0.3px' }}
        >
          {kind === 'contest'
            ? (es ? 'Entra para participar en el concurso' : 'Sign in to join the contest')
            : (es ? 'Entra para escuchar' : 'Sign in to listen')}
        </p>
        <p className="m-0 mt-3 text-white/90" style={{ fontFamily: "'Courier Prime', monospace", fontSize: '13px', lineHeight: 1.5 }}>
          {kind === 'contest'
            ? (es
              ? 'Lo sentimos, pero al no estar logueado no puedes votar en el concurso.'
              : 'Sorry, you need to be signed in to vote in the contest.')
            : (es
              ? 'Lo sentimos, pero al no estar logueado no puedes reproducir esta canción.'
              : 'Sorry, you need to be signed in to play this track.')}
        </p>
        <p className="m-0 mt-2 text-white/90" style={{ fontFamily: "'Courier Prime', monospace", fontSize: '13px', lineHeight: 1.5 }}>
          {kind === 'contest'
            ? (es
              ? 'La aplicación es gratuita: con registrarte y entrar podrás puntuar los temas del concurso.'
              : 'The app is free: sign up and sign in to rate the contest tracks.')
            : (es
              ? 'La aplicación es gratuita: con registrarte y entrar podrás escuchar todos los temas sin restricción.'
              : 'The app is free: sign up and sign in to listen to every track without limits.')}
        </p>
        <Link
          href={loginHref}
          onClick={() => setOpen(false)}
          className="mt-5 block bg-[var(--yellow)] px-4 py-3 text-center text-[var(--ink)] no-underline transition-colors hover:bg-white"
          style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '13px', letterSpacing: '2px' }}
        >
          {es ? 'REGISTRARME / ENTRAR' : 'SIGN UP / SIGN IN'}
        </Link>
      </div>
    </div>,
    document.body,
  )
}