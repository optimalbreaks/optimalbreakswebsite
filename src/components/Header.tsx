// ============================================
// OPTIMAL BREAKS — Header with Auth
// ============================================

'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import { useAuth } from '@/components/AuthProvider'
import { useArtistBookingInbox } from '@/hooks/useUserData'
import { createBrowserSupabase } from '@/lib/supabase'
import CommandPalette from '@/components/CommandPalette'
import type { Locale } from '@/lib/i18n-config'
import type { User } from '@supabase/supabase-js'
import { PARKINEO_CONTEST_PROMO, parkineoContestHref } from '@/lib/parkineo-tracks'

interface HeaderProps {
  dict: any
  lang: Locale
}

function FlagES({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 640 480" xmlns="http://www.w3.org/2000/svg">
      <rect width="640" height="480" fill="#c60b1e" />
      <rect width="640" height="240" y="120" fill="#ffc400" />
    </svg>
  )
}

function FlagGB({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 640 480" xmlns="http://www.w3.org/2000/svg">
      <rect width="640" height="480" fill="#012169" />
      <path d="M75 0l244 181L562 0h78v62L400 241l240 178v61h-80L320 301 81 480H0v-60l239-178L0 64V0z" fill="#fff" />
      <path d="M424 281l216 159v40L369 281zm-184 20l6 35L54 480H0zM640 0v3L391 191l2-44L590 0zM0 0l239 176h-60L0 42z" fill="#C8102E" />
      <path d="M241 0v480h160V0zM0 160v160h640V160z" fill="#fff" />
      <path d="M0 193v96h640v-96zM273 0v480h96V0z" fill="#C8102E" />
    </svg>
  )
}

const LANG_OPTIONS: { code: Locale; label: string; Flag: typeof FlagES }[] = [
  { code: 'es', label: 'Español', Flag: FlagES },
  { code: 'en', label: 'English', Flag: FlagGB },
]

function HeaderLangMenu({ lang, pathname, variant }: { lang: Locale; pathname: string; variant: 'desktop' | 'mobile' }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const current = LANG_OPTIONS.find((o) => o.code === lang) ?? LANG_OPTIONS[0]
  const CurrentFlag = current.Flag

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const desktop = variant === 'desktop'

  return (
    <div ref={wrapRef} className={`relative border-l-[3px] border-[var(--ink)] ${desktop ? 'shrink-0' : ''}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={lang === 'es' ? 'Idioma: Español' : 'Language: English'}
        title={lang === 'es' ? 'Idioma' : 'Language'}
        className={`flex items-center h-full bg-transparent cursor-pointer transition-colors ${desktop ? 'gap-1.5 px-2 xl:px-3 py-3 hover:bg-[var(--yellow)]' : 'gap-1 px-2.5 hover:bg-[var(--yellow)]/40'}`}
        style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '2px', color: 'var(--ink)' }}
      >
        <CurrentFlag className={desktop ? 'w-5 h-[14px] rounded-[2px] shadow-sm' : 'w-6 h-[17px] rounded-[2px] shadow-sm'} />
        {desktop && current.code.toUpperCase()}
        <span className="text-[9px] opacity-60" aria-hidden>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full min-w-[170px] bg-[var(--paper)] border-4 border-[var(--ink)] shadow-[4px_4px_0_var(--ink)] z-[200]"
        >
          {LANG_OPTIONS.map(({ code, label, Flag }) => {
            const on = code === lang
            return (
              <Link
                key={code}
                role="menuitemradio"
                aria-checked={on}
                href={on ? pathname : pathname.replace(`/${lang}`, `/${code}`)}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 px-4 py-3 no-underline border-b-[3px] last:border-b-0 border-[var(--ink)] ${on ? 'bg-[var(--ink)] text-[var(--yellow)]' : 'bg-transparent text-[var(--ink)] hover:bg-[var(--yellow)]'}`}
                style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase' }}
              >
                <Flag className="w-5 h-[14px] rounded-[2px] shadow-sm shrink-0" />
                <span className="flex-1">{label}</span>
                {on && <span aria-hidden>✓</span>}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

type VoteStanding = {
  count: number
  /** «+» de una ficha reclamada a temas que la acreditan: están en Mis Tracks, pero no cuentan para los 20. */
  own?: number
  min: number
  days: number
  /** «+» que cuentan para la franja (tope de `cap` por día) y los que aún caben hoy. */
  score: number
  cap: number
  todayLeft: number
  tier: number | null
  next: { tier: number; need: number } | null
  /** Horas hasta bajar del mínimo si no vota más; null si ya está por debajo. */
  dropInHours: number | null
  /** Objetivo del mes: días distintos con algún «+» en el mes natural, y cuántos hacen falta. */
  monthDays: number
  monthGoal: number
}
const VOTE_STANDING_KEY = 'ob_vote_standing:'
/** El aviso de caducidad sale la última semana. */
const VOTE_DROP_NOTICE_HOURS = 7 * 24

function voteDropSoon(s: VoteStanding): boolean {
  return s.dropInHours !== null && s.dropInHours <= VOTE_DROP_NOTICE_HOURS
}

function voteDropText(s: VoteStanding, es: boolean): string {
  const d = Math.floor((s.dropInHours ?? 0) / 24)
  if (d < 1) return es ? `Si no votas, en menos de 24 h bajas de ${s.min}` : `Without new votes you drop below ${s.min} in under 24 h`
  return es
    ? `Si no votas, en ${d} ${d === 1 ? 'día' : 'días'} bajas de ${s.min}`
    : `Without new votes you drop below ${s.min} in ${d} ${d === 1 ? 'day' : 'days'}`
}

/** Votos de los últimos 30 días y franja frente al resto (/api/vote-standing). Se refresca al abrir el menú. */
function useVoteStanding(userId: string, open: boolean): VoteStanding | null {
  const [data, setData] = useState<VoteStanding | null>(null)
  useEffect(() => {
    let cancelled = false
    if (!open) {
      try {
        const raw = window.sessionStorage.getItem(VOTE_STANDING_KEY + userId)
        const cached = raw ? (JSON.parse(raw) as { at: number; v: VoteStanding }) : null
        if (cached && typeof cached.v?.monthGoal === 'number' && Date.now() - cached.at < 2 * 60 * 1000) {
          queueMicrotask(() => { if (!cancelled) setData(cached.v) })
          return () => { cancelled = true }
        }
      } catch { /* sin storage */ }
    }
    fetch('/api/vote-standing', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((v: VoteStanding | null) => {
        if (cancelled || !v || typeof v.count !== 'number' || typeof v.monthGoal !== 'number') return
        setData(v)
        try { window.sessionStorage.setItem(VOTE_STANDING_KEY + userId, JSON.stringify({ at: Date.now(), v })) } catch { /* */ }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [userId, open])
  return data
}

function VoteStandingBlock({ s, es }: { s: VoteStanding; es: boolean }) {
  const short = s.count < s.min
  const monthDone = s.monthDays >= s.monthGoal
  const mono = { fontFamily: "'Courier Prime', monospace", fontWeight: 700 } as const
  return (
    <div role="none" className="px-4 py-3 border-b-[3px] border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]">
      <p className="m-0 uppercase opacity-70" style={{ ...mono, fontSize: '9px', letterSpacing: '2px' }}>
        {es ? `Tus votos · últimos ${s.days} días` : `Your votes · last ${s.days} days`}
      </p>
      <p className="m-0 mt-1 flex items-baseline gap-2">
        <span style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '26px', lineHeight: 1, color: short ? 'var(--red)' : 'var(--acid)' }}>{s.count}</span>
        <span className="opacity-70" style={{ ...mono, fontSize: '11px' }}>
          {short ? (es ? `de ${s.min} · te faltan ${s.min - s.count}` : `of ${s.min} · ${s.min - s.count} to go`) : (es ? 'canciones' : 'tracks')}
        </span>
      </p>
      {short && (
        <div className="mt-2 h-[6px] w-full bg-white/15" aria-hidden>
          <div className="h-full bg-[var(--red)]" style={{ width: `${Math.round((s.count / s.min) * 100)}%` }} />
        </div>
      )}
      {(s.own ?? 0) > 0 && (
        <p className="m-0 mt-2 opacity-80" style={{ ...mono, fontSize: '10px', letterSpacing: '0.5px', fontWeight: 400 }}>
          {es
            ? `Además, ${s.own} a temas tuyos: no cuentan para los ${s.min}`
            : `Plus ${s.own} on your own tracks: they don't count towards the ${s.min}`}
        </p>
      )}
      {voteDropSoon(s) && (
        <p className="m-0 mt-2 text-[var(--yellow)]" style={{ ...mono, fontSize: '10px', letterSpacing: '1px' }}>
          {voteDropText(s, es)}
        </p>
      )}
      <p className="m-0 mt-2 flex flex-wrap items-center gap-2" style={{ ...mono, fontSize: '10px', letterSpacing: '1px' }}>
        {s.tier !== null ? (
          <span className="bg-[var(--yellow)] px-2 py-0.5 text-[var(--ink)] uppercase">{es ? `Top ${s.tier} % votantes` : `Top ${s.tier}% voters`}</span>
        ) : (
          <span className="uppercase opacity-70">{es ? 'Aún fuera del Top 75 %' : 'Not in the top 75% yet'}</span>
        )}
        {s.next && (
          <span className="opacity-80">
            {es ? `Te faltan ${s.next.need} para el Top ${s.next.tier} %` : `${s.next.need} more for top ${s.next.tier}%`}
          </span>
        )}
      </p>
      <p className="m-0 mt-1 opacity-70" style={{ ...mono, fontSize: '9px', letterSpacing: '0.5px', fontWeight: 400 }}>
        {es
          ? `Para la franja cuentan ${s.cap} votos al día · ${s.todayLeft > 0 ? `hoy te quedan ${s.todayLeft}` : 'los de hoy ya están, vuelve mañana'}`
          : `${s.cap} votes a day count for your tier · ${s.todayLeft > 0 ? `${s.todayLeft} left today` : "today's are in, come back tomorrow"}`}
      </p>
      <div className="mt-3 pt-2 border-t border-white/20">
        <p className="m-0 uppercase opacity-70" style={{ ...mono, fontSize: '9px', letterSpacing: '2px' }}>
          {monthDone ? (es ? 'Objetivo del mes cumplido' : 'Monthly goal reached') : (es ? 'Objetivo del mes' : 'Monthly goal')}
        </p>
        <p className="m-0 mt-1 flex items-center gap-2" style={{ ...mono, fontSize: '10px', letterSpacing: '1px' }}>
          <span className="flex gap-[3px]" aria-hidden>
            {Array.from({ length: s.monthGoal }, (_, i) => (
              <span key={i} className={`block w-[10px] h-[10px] ${i < s.monthDays ? 'bg-[var(--acid)]' : 'bg-white/15'}`} />
            ))}
          </span>
          <span>
            {monthDone
              ? (es ? `${s.monthDays} días con voto` : `${s.monthDays} days voted`)
              : (es ? `${s.monthDays} de ${s.monthGoal} días con voto` : `voted on ${s.monthDays} of ${s.monthGoal} days`)}
          </span>
        </p>
        {!monthDone && s.todayLeft === s.cap && (
          <p className="m-0 mt-1 opacity-70" style={{ ...mono, fontSize: '9px', letterSpacing: '0.5px', fontWeight: 400 }}>
            {es ? 'Hoy aún no has votado: un voto ya cuenta el día' : "You haven't voted today: one vote counts the day"}
          </p>
        )}
      </div>
    </div>
  )
}
function HeaderUserMenu({ lang, user, variant }: { lang: Locale; user: User; variant: 'desktop' | 'mobile' }) {
  const [open, setOpen] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [displayName, setDisplayName] = useState<string | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const { signOut } = useAuth()
  const { isArtist, newCount } = useArtistBookingInbox()
  const es = lang === 'es'
  const standing = useVoteStanding(user.id, open)
  const dropSoon = !!standing && voteDropSoon(standing)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const sb = createBrowserSupabase()
      const { data } = await sb
        .from('profiles')
        .select('role, display_name')
        .eq('id', user.id)
        .single()
      if (!cancelled) {
        const row = data as { role?: string; display_name?: string | null } | null
        setIsAdmin(row?.role === 'admin')
        setDisplayName(row?.display_name ?? null)
      }
    })()
    return () => { cancelled = true }
  }, [user.id])

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const initial = (displayName || user.user_metadata?.full_name || user.email || '?')[0].toUpperCase()
  const menuPanel = open && (
    <div
      role="menu"
      className="absolute right-0 top-full min-w-[240px] bg-[var(--paper)] border-4 border-[var(--ink)] shadow-[4px_4px_0_var(--ink)] z-[200]"
    >
      {standing && <VoteStandingBlock s={standing} es={es} />}
      {isAdmin && (
        <Link
          role="menuitem"
          href={`/${lang}/administrator`}
          onClick={() => setOpen(false)}
          className="block px-4 py-3 no-underline border-b-[3px] border-[var(--ink)] bg-[var(--red)] text-white hover:bg-[var(--ink)] hover:text-[var(--red)]"
          style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase' }}
          title={es ? 'Panel de administración' : 'Admin panel'}
        >
          <span aria-hidden style={{ marginRight: 6 }}>★</span>
          {es ? 'Panel admin' : 'Admin panel'}
        </Link>
      )}
      {isArtist && (
        <Link
          role="menuitem"
          href={`/${lang}/mi-cuenta/artista`}
          onClick={() => setOpen(false)}
          className="block px-4 py-3 no-underline border-b-[3px] border-[var(--ink)] bg-[var(--yellow)] hover:bg-[var(--ink)] hover:text-[var(--yellow)]"
          style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', color: 'var(--ink)', textTransform: 'uppercase' }}
        >
          {es ? 'Artista' : 'Artist'}
          {newCount > 0 ? ` (${newCount})` : ''}
        </Link>
      )}
      <Link
        role="menuitem"
        href={`/${lang}/mi-cuenta/almas-gemelas`}
        onClick={() => setOpen(false)}
        className="block px-4 py-3 no-underline border-b-[3px] border-[var(--ink)] bg-[var(--uv)] text-white hover:bg-[var(--ink)] hover:text-[var(--uv)]"
        style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase' }}
        title={es ? 'Encuentra usuarios con gustos parecidos a los tuyos' : 'Find users whose taste overlaps yours'}
      >
        <span aria-hidden style={{ marginRight: 6 }}>♥</span>
        {es ? 'Almas gemelas' : 'Soulmates'}
      </Link>
      <Link
        role="menuitem"
        href={`/${lang}/topusers`}
        onClick={() => setOpen(false)}
        className="block px-4 py-3 no-underline border-b-[3px] border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--acid)]"
        style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase' }}
        title={es ? 'Liga de usuarios activos de los últimos 30 días' : 'Active users league over the last 30 days'}
      >
        <span aria-hidden style={{ marginRight: 6 }}>▲</span>
        Top Users
      </Link>
      <Link
        role="menuitem"
        href={`/${lang}/mi-cuenta/tracks`}
        onClick={() => setOpen(false)}
        className="block px-4 py-3 no-underline border-b-[3px] border-[var(--ink)] bg-[var(--yellow)] hover:bg-[var(--ink)] hover:text-[var(--yellow)]"
        style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', color: 'var(--ink)', textTransform: 'uppercase' }}
      >
        {es ? 'Mis tracks' : 'My Tracks'}
      </Link>
      <Link
        role="menuitem"
        href={`/${lang}/dashboard`}
        onClick={() => setOpen(false)}
        className="block px-4 py-3 no-underline border-b-[3px] border-[var(--ink)] bg-[var(--yellow)] hover:bg-[var(--ink)] hover:text-[var(--yellow)]"
        style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', color: 'var(--ink)', textTransform: 'uppercase' }}
      >
        {es ? 'Mis breaks' : 'My Breaks'}
      </Link>
      <Link
        role="menuitem"
        href={`/${lang}/mi-cuenta/perfil`}
        onClick={() => setOpen(false)}
        className="block px-4 py-3 no-underline border-b-[3px] border-[var(--ink)] bg-[var(--yellow)] hover:bg-[var(--ink)] hover:text-[var(--yellow)]"
        style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', color: 'var(--ink)', textTransform: 'uppercase' }}
      >
        {es ? 'Mi perfil' : 'Profile'}
      </Link>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setOpen(false)
          void signOut()
        }}
        className="w-full text-left px-4 py-3 bg-transparent cursor-pointer hover:bg-[var(--red)] hover:text-white border-0"
        style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', color: 'var(--ink)', textTransform: 'uppercase' }}
      >
        {es ? 'Cerrar sesión' : 'Log out'}
      </button>
    </div>
  )

  if (variant === 'desktop') {
    return (
      <div ref={wrapRef} className="relative shrink-0 border-l-[3px] border-[var(--ink)]">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-haspopup="menu"
          className="flex items-center gap-2 px-4 py-3 w-full h-full bg-transparent cursor-pointer transition-all duration-100 hover:bg-[var(--yellow)]"
          style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px' }}
        >
          <span className="relative w-6 h-6 rounded-full bg-[var(--red)] text-white flex items-center justify-center shrink-0" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '10px' }}>
            {initial}
            {newCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--yellow)] text-[var(--ink)] border-2 border-[var(--ink)] flex items-center justify-center" style={{ fontFamily: "'Courier Prime', monospace", fontSize: '8px', fontWeight: 700 }}>
                {newCount > 9 ? '9+' : newCount}
              </span>
            )}
          </span>
          <span className="hidden xl:inline" style={{ color: 'var(--ink)', textTransform: 'uppercase' }}>
            MY BREAKS
          </span>
          {standing && (
            <span
              className="px-1.5 py-0.5 border-2 border-[var(--ink)] leading-none"
              style={{ background: standing.count < standing.min ? 'var(--red)' : dropSoon ? 'var(--yellow)' : 'var(--acid)', color: standing.count < standing.min ? '#fff' : 'var(--ink)', fontSize: '10px' }}
              title={`${es ? `${standing.count} votos en los últimos ${standing.days} días` : `${standing.count} votes in the last ${standing.days} days`}${dropSoon ? ` · ${voteDropText(standing, es)}` : ''}`}
            >
              {standing.count}
            </span>
          )}
          <span className="hidden xl:inline text-[10px] opacity-60" aria-hidden>
            {open ? '▲' : '▼'}
          </span>
        </button>
        {menuPanel}
      </div>
    )
  }

  return (
    <div ref={wrapRef} className="relative border-l-[3px] border-[var(--ink)]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={es ? 'Menú de cuenta' : 'Account menu'}
        className="flex items-center px-3 py-3 h-full bg-transparent cursor-pointer hover:bg-[var(--yellow)]/40"
      >
        <span className="relative w-7 h-7 rounded-full bg-[var(--red)] text-white flex items-center justify-center" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '11px' }}>
          {initial}
          {newCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--yellow)] text-[var(--ink)] border-2 border-[var(--ink)] flex items-center justify-center" style={{ fontFamily: "'Courier Prime', monospace", fontSize: '8px', fontWeight: 700 }}>
              {newCount > 9 ? '9+' : newCount}
            </span>
          )}
          {dropSoon && standing && (
            <span
              className="absolute -bottom-1 -right-1 w-[14px] h-[14px] rounded-full bg-[var(--yellow)] text-[var(--ink)] border-2 border-[var(--ink)] flex items-center justify-center"
              style={{ fontFamily: "'Courier Prime', monospace", fontSize: '9px', fontWeight: 700, lineHeight: 1 }}
              role="img"
              title={voteDropText(standing, es)}
              aria-label={voteDropText(standing, es)}
            >
              !
            </span>
          )}
        </span>
      </button>
      {menuPanel}
    </div>
  )
}

export default function Header({ dict, lang }: HeaderProps) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const [barH, setBarH] = useState(52)
  const { user, loading } = useAuth()

  const navItems = [
    { key: 'charts', href: `/${lang}/charts` },
    { key: 'topreleases', href: `/${lang}/topreleases` },
    { key: 'top100', href: `/${lang}/topoptimal` },
    ...(PARKINEO_CONTEST_PROMO ? [{ key: 'concurso', href: parkineoContestHref(lang) }] : []),
    { key: 'topusers', href: `/${lang}/topusers` },
    { key: 'history', href: `/${lang}/history` },
    { key: 'artists', href: `/${lang}/artists` },
    { key: 'events', href: `/${lang}/events` },
    { key: 'festivals', href: `/${lang}/festivals` },
    { key: 'labels', href: `/${lang}/labels` },
    { key: 'mixes', href: `/${lang}/mixes` },
    { key: 'channels', href: `/${lang}/channels` },
    { key: 'voices', href: `/${lang}/voices` },
    { key: 'parkineo', href: `/${lang}/parkineo` },
    { key: 'blog', href: `/${lang}/blog` },
    { key: 'comic', href: `/${lang}/comic` },
  ]

  const paletteDict = (dict?.search || {}) as Parameters<typeof CommandPalette>[0]['dict']

  const navActive = (href: string) => {
    const onContest =
      pathname === parkineoContestHref(lang) ||
      pathname.startsWith(`${parkineoContestHref(lang)}/`) ||
      pathname.startsWith(`/${lang}/parkineo/detalles-concurso`)
    if (href === parkineoContestHref(lang)) return onContest
    if (href === `/${lang}/parkineo` && onContest) return false
    if (href === `/${lang}/topoptimal`) {
      return (
        pathname === `/${lang}/topoptimal` ||
        pathname.startsWith(`/${lang}/topoptimal/`) ||
        pathname === `/${lang}/topalltimes` ||
        pathname.startsWith(`/${lang}/topalltimes/`)
      )
    }
    if (pathname === href) return true
    return pathname.startsWith(`${href}/`)
  }
  const navLinkStyle = (key: string, href: string) => {
    const on = navActive(href)
    // Tracks en amarillo y Top 100 en naranja para destacarlos. El rojo es
    // solo la página en la que estás: si el Top 100 nace en rojo, parece abierto.
    // Concurso, mientras dure, nace en rojo para que se vea (Narciso, 19 dic 2026).
    let color = on ? 'white' : 'var(--ink)'
    let background = on ? 'var(--red)' : 'transparent'
    if (key === 'charts') {
      color = on ? 'white' : 'var(--ink)'
      background = on ? 'var(--red)' : 'var(--yellow)'
    } else if (key === 'topreleases') {
      color = on ? 'white' : 'var(--ink)'
      background = on ? 'var(--red)' : 'var(--acid)'
    } else if (key === 'top100') {
      color = 'white'
      background = on ? 'var(--red)' : 'var(--orange)'
    } else if (key === 'concurso') {
      color = on ? 'var(--ink)' : 'white'
      background = on ? 'var(--yellow)' : 'var(--red)'
    }
    return {
      fontFamily: "'Courier Prime', monospace",
      fontWeight: 700,
      fontSize: '11px',
      textTransform: 'uppercase' as const,
      letterSpacing: PARKINEO_CONTEST_PROMO ? '0' : '2px',
      color,
      background,
    }
  }

  const [isMacLike, setIsMacLike] = useState(false)
  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setIsMacLike(/Mac|iPhone|iPad|iPod/i.test(navigator.userAgent))
    }
  }, [])
  useLayoutEffect(() => {
    const el = headerRef.current
    if (!el) return
    const measure = () => setBarH(el.offsetHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!menuOpen) return
    const y = window.scrollY
    const body = document.body
    const prev = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
    }
    body.style.position = 'fixed'
    body.style.top = `-${y}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      body.style.position = prev.position
      body.style.top = prev.top
      body.style.left = prev.left
      body.style.right = prev.right
      body.style.width = prev.width
      window.scrollTo(0, y)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])
  const searchKbd = isMacLike ? '⌘K' : 'Ctrl K'
  const searchLabel = paletteDict.button_full || (lang === 'es' ? 'Buscar' : 'Search')

  return (
    <>
    {menuOpen && (
      <button
        type="button"
        className="fixed inset-0 z-[90] cursor-pointer border-0 bg-black/60 lg:hidden"
        aria-label={lang === 'es' ? 'Cerrar menú' : 'Close menu'}
        onClick={() => setMenuOpen(false)}
      />
    )}
    <header ref={headerRef} className="fixed inset-x-0 top-0 z-[100] flex w-full min-w-0 max-w-full items-stretch border-b-4 border-[var(--ink)] bg-[var(--paper)] lg:sticky">
      {/* En móvil es fixed: el panel absolute sale debajo de la barra, en la ventana, no al principio del documento. Sin overflow-x en el header: recortaría el menú. */}
      {/* Marca cuadrada — mismo asset que favicon (public/images/favicon_punk_brutalism.png) */}
      <Link
        href={`/${lang}`}
        className="flex items-center justify-center shrink-0 px-2 sm:px-2.5 py-1.5 sm:py-2 bg-black no-underline border-r-[3px] border-[var(--ink)]"
        aria-label="Optimal Breaks"
      >
        <Image
          src="/images/favicon_punk_brutalism.png"
          alt="Optimal Breaks"
          width={128}
          height={128}
          className="h-9 w-9 sm:h-10 sm:w-10 object-contain object-center"
          priority
          sizes="40px"
        />
      </Link>

      {/* Desktop nav. Con Concurso el menú no cabe en un portátil: los enlaces se desplazan y idioma/cuenta se quedan a la vista (hace falta cuenta para votar). */}
      <nav className="hidden lg:flex ml-auto min-w-0 max-w-full items-stretch">
        <div className="flex min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {navItems.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            className="flex shrink-0 items-center px-1.5 xl:px-2 py-3 no-underline border-l-[3px] border-[var(--ink)] transition-all duration-100 hover:bg-[var(--red)] hover:text-white"
            style={navLinkStyle(item.key, item.href)}
          >
            {dict.nav[item.key]}
          </Link>
        ))}
        </div>

        {/* ⌘K launcher — desktop */}
        <button
          type="button"
          data-open-command-palette
          aria-label={searchLabel}
          title={`${searchLabel} (${searchKbd})`}
          className="flex shrink-0 items-center gap-2 px-2 xl:px-3 py-3 border-l-[3px] border-[var(--ink)] bg-transparent cursor-pointer hover:bg-[var(--yellow)] transition-colors"
          style={{
            fontFamily: "'Courier Prime', monospace",
            fontWeight: 700,
            fontSize: '11px',
            letterSpacing: '2px',
            textTransform: 'uppercase',
            color: 'var(--ink)',
          }}
        >
          <SearchGlyph className="w-4 h-4" />
          <span
            className="hidden 2xl:inline-flex items-center px-1.5 py-[1px] border-2 border-[var(--ink)] bg-white text-[9px] leading-none"
            style={{ fontFamily: "'Courier Prime', monospace", letterSpacing: '1px' }}
          >
            {searchKbd}
          </span>
        </button>

        {/* Language switch */}
        <HeaderLangMenu lang={lang} pathname={pathname} variant="desktop" />

        {/* Auth button */}
        {!loading && (
          user ? (
            <HeaderUserMenu lang={lang} user={user} variant="desktop" />
          ) : (
            <Link
              href={`/${lang}/login`}
              className="flex shrink-0 items-center px-3 py-3 no-underline border-l-[3px] border-[var(--ink)] bg-[var(--yellow)] text-[var(--ink)] hover:bg-[var(--red)] hover:text-white transition-all duration-100"
              style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase' }}
            >
              LOGIN
            </Link>
          )
        )}
      </nav>

      {/* Mobile: search + lang + auth + hamburger */}
      <div className="lg:hidden ml-auto flex items-stretch">
        <button
          type="button"
          data-open-command-palette
          aria-label={searchLabel}
          className="flex items-center px-3 border-l-[3px] border-[var(--ink)] bg-transparent cursor-pointer hover:bg-[var(--yellow)] transition-colors"
        >
          <SearchGlyph className="w-5 h-5" />
        </button>
        <HeaderLangMenu lang={lang} pathname={pathname} variant="mobile" />
        {!loading && (
          user ? (
            <HeaderUserMenu lang={lang} user={user} variant="mobile" />
          ) : (
            <Link
              href={`/${lang}/login`}
              className="flex items-center px-3 border-l-[3px] border-[var(--ink)] bg-[var(--yellow)] text-[var(--ink)] hover:bg-[var(--red)] hover:text-white transition-colors"
              style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '10px', letterSpacing: '2px' }}
            >
              LOGIN
            </Link>
          )
        )}
        <button
          className="px-3 py-3 border-l-[3px] border-[var(--ink)] bg-transparent"
          onClick={() => setMenuOpen(!menuOpen)}
          style={{ fontFamily: "'Courier Prime', monospace", fontSize: '18px', fontWeight: 700 }}
          aria-label="Menu"
        >
          {menuOpen ? '✕' : '☰'}
        </button>
      </div>

      {menuOpen && (
        <MobileNavPanel
          lang={lang}
          dict={dict}
          pathname={pathname}
          items={navItems}
          barH={barH}
          onClose={() => setMenuOpen(false)}
        />
      )}

      {paletteDict && Object.keys(paletteDict).length > 0 ? (
        <CommandPalette lang={lang} dict={paletteDict} />
      ) : null}
    </header>
    <div className="lg:hidden" style={{ height: barH }} aria-hidden />
    <ListenStrip lang={lang} dict={dict} pathname={pathname} />
    </>
  )
}

const MENU_FACE = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, textTransform: 'uppercase' as const }
const MENU_META = { fontFamily: "'Courier Prime', monospace", fontWeight: 700, letterSpacing: '1.5px', textTransform: 'uppercase' as const }

function MobileNavPanel({
  lang,
  dict,
  pathname,
  items,
  barH,
  onClose,
}: {
  lang: Locale
  dict: any
  pathname: string
  items: { key: string; href: string }[]
  barH: number
  onClose: () => void
}) {
  const doors = dict?.doors as { kicker?: string; line?: string; contest_kicker?: string; contest_line?: string; contest_cta?: string } | undefined
  const here = lang === 'es' ? 'Estás aquí' : "You're here"
  const active = (href: string) => {
    const onContest =
      pathname === parkineoContestHref(lang) ||
      pathname.startsWith(`${parkineoContestHref(lang)}/`) ||
      pathname.startsWith(`/${lang}/parkineo/detalles-concurso`)
    if (href === parkineoContestHref(lang)) return onContest
    if (href === `/${lang}/parkineo` && onContest) return false
    if (href === `/${lang}/topoptimal`) {
      return (
        pathname === `/${lang}/topoptimal` ||
        pathname.startsWith(`/${lang}/topoptimal/`) ||
        pathname === `/${lang}/topalltimes` ||
        pathname.startsWith(`/${lang}/topalltimes/`)
      )
    }
    if (pathname === href) return true
    return pathname.startsWith(`${href}/`)
  }
  const contestItem = items.find((item) => item.key === 'concurso')
  const doorsItems = items.filter((item) => item.key === 'charts' || item.key === 'topreleases' || item.key === 'top100')
  const rest = items.filter((item) => item.key !== 'charts' && item.key !== 'topreleases' && item.key !== 'top100' && item.key !== 'concurso')

  return (
    <div
      className="absolute top-full left-0 right-0 z-50 overflow-y-auto overscroll-contain border-b-4 border-[var(--ink)] bg-[var(--paper)] lg:hidden"
      style={{ maxHeight: `calc(100dvh - ${barH}px)` }}
    >
      <div
        className="h-3 border-b-[3px] border-[var(--ink)]"
        style={{ backgroundImage: 'repeating-linear-gradient(-45deg, #1a1a1a 0 10px, #f7e733 10px 20px)' }}
        aria-hidden
      />
      <div className="bg-[var(--ink)] px-4 pb-5 pt-3 text-[var(--paper)]">
        {PARKINEO_CONTEST_PROMO && contestItem ? (
          <>
            <p className="m-0 text-[var(--yellow)]" style={{ ...MENU_META, fontSize: '11px' }}>
              {doors?.contest_kicker || (lang === 'es' ? 'Concurso' : 'Contest')}
            </p>
            <p className="m-0 mt-1 max-w-[22rem]" style={{ ...MENU_FACE, fontSize: '15px', lineHeight: 1.15, letterSpacing: '-0.3px' }}>
              {doors?.contest_line || (lang === 'es' ? 'Escucha los temas del concurso y vota. Tu nota cuenta.' : 'Listen to the contest tracks and vote. Your rating counts.')}
            </p>
            <Link
              href={contestItem.href}
              onClick={onClose}
              className={`mt-3 flex min-h-14 items-center justify-between border-[3px] border-[var(--ink)] px-3 no-underline shadow-[6px_6px_0_var(--red)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[3px_3px_0_var(--red)] ${
                active(contestItem.href) ? 'bg-[var(--yellow)] text-[var(--ink)]' : 'bg-[var(--red)] text-white'
              }`}
              style={MENU_FACE}
            >
              <span style={{ fontSize: '16px', letterSpacing: '0.3px' }}>{dict.nav.concurso}</span>
              <span style={{ ...MENU_META, fontSize: '11px' }}>{doors?.contest_cta || (lang === 'es' ? 'Votar ahora' : 'Vote now')} →</span>
            </Link>
          </>
        ) : (
          <>
            {doors?.kicker ? (
              <p className="m-0 text-[var(--yellow)]" style={{ ...MENU_META, fontSize: '11px' }}>
                {doors.kicker}
              </p>
            ) : null}
            {doors?.line ? (
              <p className="m-0 mt-1 max-w-[22rem]" style={{ ...MENU_FACE, fontSize: '15px', lineHeight: 1.15, letterSpacing: '-0.3px' }}>
                {doors.line}
              </p>
            ) : null}
          </>
        )}
        <div className="mt-3 grid grid-cols-3 gap-2">
          {doorsItems.map((item) => {
            const on = active(item.href)
            const charts = item.key === 'charts'
            const releases = item.key === 'topreleases'
            const resting = charts
              ? 'bg-[var(--yellow)] text-[var(--ink)] shadow-[6px_6px_0_var(--yellow)] active:shadow-[3px_3px_0_var(--yellow)]'
              : releases
                ? 'bg-[var(--acid)] text-[var(--ink)] shadow-[6px_6px_0_var(--acid)] active:shadow-[3px_3px_0_var(--acid)]'
                : 'bg-[var(--orange)] text-white shadow-[6px_6px_0_var(--orange)] active:shadow-[3px_3px_0_var(--orange)]'
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={onClose}
                className={`flex min-h-[4.75rem] flex-col justify-between border-[3px] border-[var(--ink)] px-3 py-2 no-underline active:translate-x-[2px] active:translate-y-[2px] ${
                  on
                    ? 'bg-[var(--red)] text-white shadow-[6px_6px_0_var(--red)] active:shadow-[3px_3px_0_var(--red)]'
                    : resting
                }`}
                style={MENU_FACE}
              >
                <span style={{ ...MENU_META, fontSize: '9px', opacity: 0.8 }}>
                  {on ? here : charts ? '01' : releases ? '02' : '03'}
                </span>
                <span style={{ fontSize: '13px', letterSpacing: '0.2px', lineHeight: 1.05 }}>{dict.nav[item.key]}</span>
              </Link>
            )
          })}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 p-3">
        {rest.map((item) => {
          const on = active(item.href)
          return (
            <Link
              key={item.key}
              href={item.href}
              onClick={onClose}
              className={`flex min-h-12 items-center justify-between gap-2 border-[3px] border-[var(--ink)] px-3 no-underline ${on ? 'bg-[var(--ink)] text-[var(--yellow)]' : 'bg-white text-[var(--ink)]'}`}
              style={{ ...MENU_FACE, fontSize: '12px', letterSpacing: '0.3px' }}
            >
              <span>{dict.nav[item.key]}</span>
              <span aria-hidden style={{ ...MENU_META, fontSize: '12px' }}>{on ? '●' : '→'}</span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

function ListenStrip({ lang, dict, pathname }: { lang: Locale; dict: any; pathname: string }) {
  const onHome = pathname === `/${lang}` || pathname === `/${lang}/`
  const onMusic =
    pathname === `/${lang}/charts` ||
    pathname.startsWith(`/${lang}/charts/`) ||
    pathname === `/${lang}/topoptimal` ||
    pathname.startsWith(`/${lang}/topoptimal/`) ||
    pathname === `/${lang}/topalltimes` ||
    pathname.startsWith(`/${lang}/topalltimes/`) ||
    pathname === `/${lang}/topreleases` ||
    pathname.startsWith(`/${lang}/topreleases/`)
  const onContest = pathname === parkineoContestHref(lang) || pathname.startsWith(`${parkineoContestHref(lang)}/`)
  const onAdmin = pathname.includes('/administrator')
  const doors = dict?.doors as { kicker?: string; line?: string; contest_kicker?: string; contest_line?: string; contest_cta?: string } | undefined
  const contestOn = PARKINEO_CONTEST_PROMO && Boolean(doors?.contest_line)
  if (onAdmin || onContest) return null
  if (!contestOn && (onHome || onMusic || !doors?.line)) return null
  const tracks = dict?.nav?.charts || 'Tracks'
  const drops = dict?.nav?.topreleases || 'Novedades'
  const top = dict?.nav?.top100 || 'Top Optimal'
  const contest = dict?.nav?.concurso || (lang === 'es' ? 'Concurso' : 'Contest')
  return (
    <div data-saves-gate-hide className={`border-b-4 border-[var(--ink)] ${contestOn ? 'bg-[var(--red)] text-white' : 'bg-[var(--yellow)]'}`}>
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="m-0 min-w-0" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: 'clamp(13px, 2.4vw, 16px)', lineHeight: 1.15, textTransform: 'uppercase', letterSpacing: '-0.3px' }}>
          <span className={`mr-2 ${contestOn ? 'text-[var(--yellow)]' : 'text-[var(--red)]'}`} style={{ fontFamily: "'Courier Prime', monospace", fontSize: '11px', letterSpacing: '2px' }}>
            {contestOn ? doors?.contest_kicker : doors?.kicker}
          </span>
          {contestOn ? doors?.contest_line : doors?.line}
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          {contestOn ? (
            <Link
              href={parkineoContestHref(lang)}
              className="inline-flex min-h-11 items-center justify-center border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-3 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-white"
              style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase' }}
            >
              {doors?.contest_cta || contest} →
            </Link>
          ) : null}
          <Link
            href={`/${lang}/charts`}
            className="inline-flex min-h-11 items-center justify-center border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-3 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--red)] hover:text-white"
            style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase' }}
          >
            {tracks}
          </Link>
          <Link
            href={`/${lang}/topreleases`}
            className="inline-flex min-h-11 items-center justify-center border-[3px] border-[var(--ink)] bg-[var(--acid)] px-3 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--red)] hover:text-white"
            style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase' }}
          >
            {drops}
          </Link>
          <Link
            href={`/${lang}/topoptimal`}
            className="inline-flex min-h-11 items-center justify-center border-[3px] border-[var(--ink)] bg-[var(--orange)] px-3 text-white no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--red)] hover:text-white"
            style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase' }}
          >
            {top}
          </Link>
        </div>
      </div>
    </div>
  )
}

function SearchGlyph({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20L16 16" />
    </svg>
  )
}
