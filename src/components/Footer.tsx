// ============================================
// OPTIMAL BREAKS — Footer (navegación, legal, redes)
// ============================================

import Link from 'next/link'
import type { Locale } from '@/lib/i18n-config'
import React from 'react'
import ManageConsentButton from './ManageConsentButton'
import { PARKINEO_CONTEST_PROMO, parkineoContestHref } from '@/lib/parkineo-tracks'

type FooterDict = {
  nav: Record<string, string>
  doors?: { kicker?: string; line?: string }
  footer: {
    copy?: string
    funding?: string
    site_title?: string
    legal_title?: string
    social_title?: string
    social?: { label: string; href: string }[]
  }
}

interface FooterProps {
  dict: FooterDict
  lang?: Locale
}

const SITE_KEYS = [
  'charts',
  'topreleases',
  'top100',
  'concurso',
  'home',
  'history',
  'artists',
  'labels',
  'events',
  'festivals',
  'scenes',
  'blog',
  'mixes',
  'channels',
  'voices',
  'parkineo',
  'about',
] as const

// Iconos SVG simples para redes sociales
const SocialIcons: Record<string, React.ReactNode> = {
  Instagram: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  ),
  YouTube: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33 2.78 2.78 0 0 0 1.94 2c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.33 29 29 0 0 0-.46-5.33z" />
      <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
    </svg>
  ),
  X: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4l11.73 16h5L9 4z" />
      <path d="M4 20l6.76-6.76" />
      <path d="M20 4l-6.76 6.76" />
    </svg>
  ),
  SoundCloud: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 11v6M14 10v8M18 9v9M6 12v3" />
      <path d="M21 15a2 2 0 0 0-2-2h-1c0-3.87-3.13-7-7-7a6.97 6.97 0 0 0-5.44 2.65C3.82 9.04 2 10.74 2 13a4 4 0 0 0 4 4h13a4 4 0 0 0 2-4z" />
    </svg>
  ),
}

const FallbackIcon = (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
)

function HeartIcon({ label }: { label: string }) {
  return (
    <svg
      width="1.1em"
      height="1.1em"
      viewBox="0 0 24 24"
      aria-label={label}
      role="img"
      className="inline-block align-[-0.15em] text-[var(--red)]"
    >
      <path
        fill="currentColor"
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
      />
    </svg>
  )
}

function SpainFlag({ label }: { label: string }) {
  return (
    <svg
      width="1.25em"
      height="0.85em"
      viewBox="0 0 21 14"
      aria-label={label}
      role="img"
      className="inline-block align-[-0.08em] overflow-hidden rounded-[1px] ring-1 ring-[var(--paper)]/40"
    >
      <rect width="21" height="14" fill="#C60B1E" />
      <rect y="3.5" width="21" height="7" fill="#FFC400" />
    </svg>
  )
}

export default function Footer({ dict, lang = 'en' }: FooterProps) {
  const f = dict.footer ?? {}
  const social = Array.isArray(f.social) ? f.social : []
  const linkClass =
    'text-[15px] font-medium text-[var(--ink)] no-underline decoration-[var(--red)] underline-offset-2 hover:underline hover:text-[var(--red)] transition-colors'
  const headingClass =
    'mb-4 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--text-muted)]'

  const doors = dict.doors as { kicker?: string; line?: string; contest_kicker?: string; contest_line?: string; contest_cta?: string } | undefined
  const tracksLabel = dict.nav.charts || 'Tracks'
  const dropsLabel = dict.nav.topreleases || 'Novedades'
  const topLabel = dict.nav.top100 || 'Top histórico'
  const contestOn = PARKINEO_CONTEST_PROMO && Boolean(doors?.contest_line)
  const siteKeys = SITE_KEYS.filter((key) => key !== 'concurso' || PARKINEO_CONTEST_PROMO)

  return (
    <footer data-saves-gate-dim className="relative z-[1] border-t-4 border-[var(--ink)] bg-[var(--paper)]">
      {doors?.line || contestOn ? (
        <div className="border-b-4 border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]">
          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-7">
            <div className="min-w-0">
              {(contestOn ? doors?.contest_kicker : doors?.kicker) ? (
                <p className="m-0 text-[var(--yellow)]" style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase' }}>
                  {contestOn ? doors?.contest_kicker : doors?.kicker}
                </p>
              ) : null}
              <p className="m-0 mt-1" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: 'clamp(18px, 3vw, 26px)', lineHeight: 1.1, textTransform: 'uppercase', letterSpacing: '-0.4px' }}>
                {contestOn ? doors?.contest_line : doors?.line}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              {contestOn ? (
                <Link
                  href={parkineoContestHref(lang)}
                  className="inline-flex min-h-12 flex-1 items-center justify-center border-[3px] border-[var(--red)] bg-[var(--red)] px-4 text-white no-underline shadow-[4px_4px_0_var(--yellow)] hover:bg-[var(--yellow)] hover:text-[var(--ink)] sm:flex-none sm:px-6"
                  style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '14px', letterSpacing: '0.5px', textTransform: 'uppercase' }}
                >
                  {doors?.contest_cta || dict.nav.concurso} →
                </Link>
              ) : null}
              <Link
                href={`/${lang}/charts`}
                className="inline-flex min-h-12 flex-1 items-center justify-center border-[3px] border-[var(--yellow)] bg-[var(--yellow)] px-4 text-[var(--ink)] no-underline shadow-[4px_4px_0_var(--red)] hover:bg-[var(--paper)] sm:flex-none sm:px-6"
                style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '14px', letterSpacing: '0.5px', textTransform: 'uppercase' }}
              >
                {tracksLabel}
              </Link>
              <Link
                href={`/${lang}/topreleases`}
                className="inline-flex min-h-12 flex-1 items-center justify-center border-[3px] border-[var(--acid)] bg-[var(--acid)] px-4 text-[var(--ink)] no-underline shadow-[4px_4px_0_var(--yellow)] hover:bg-[var(--paper)] sm:flex-none sm:px-6"
                style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '14px', letterSpacing: '0.5px', textTransform: 'uppercase' }}
              >
                {dropsLabel}
              </Link>
              <Link
                href={`/${lang}/topalltimes`}
                className="inline-flex min-h-12 flex-1 items-center justify-center border-[3px] border-white bg-[var(--orange)] px-4 text-white no-underline shadow-[4px_4px_0_var(--yellow)] hover:bg-white hover:text-[var(--orange)] sm:flex-none sm:px-6"
                style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '14px', letterSpacing: '0.5px', textTransform: 'uppercase' }}
              >
                {topLabel}
              </Link>
            </div>
          </div>
        </div>
      ) : null}
      <div className="mx-auto w-full max-w-[1400px] px-5 py-10 sm:px-8">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-5 lg:gap-10">
          
          {/* Col 1: Marca y copy (Ocupa 2 cols en móvil y tablet, 2 cols en desktop) */}
          <div className="col-span-2 lg:col-span-2">
            <Link
              href={`/${lang}`}
              className="inline-block text-lg font-black uppercase tracking-tight text-[var(--red)] no-underline hover:opacity-90"
              style={{ fontFamily: "'Unbounded', sans-serif" }}
            >
              Optimal Breaks
            </Link>
            {f.copy ? (
              <p
                className="mt-3 max-w-sm text-sm font-medium leading-relaxed text-[var(--text-muted)]"
                style={{ fontFamily: "'Courier Prime', monospace" }}
              >
                {f.copy}
              </p>
            ) : null}
          </div>

          {/* Col 2: Site (1 col) */}
          <nav aria-label={f.site_title ?? 'Site'} className="col-span-1">
            <h2 className={headingClass}>{f.site_title ?? 'Site'}</h2>
            <ul className="flex flex-col gap-3" style={{ fontFamily: "'Courier Prime', monospace" }}>
              {siteKeys.map((key) => (
                <li key={key}>
                  <Link
                    href={key === 'home' ? `/${lang}` : key === 'concurso' ? parkineoContestHref(lang) : `/${lang}/${key === 'top100' ? 'topalltimes' : key}`}
                    className={linkClass}
                  >
                    {dict.nav[key]}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href={`/${lang}/install`}
                  className="inline-block border-2 border-[var(--ink)] bg-[var(--yellow)] px-2 py-0.5 text-[15px] font-bold text-[var(--ink)] no-underline shadow-[2px_2px_0_var(--red)] transition-colors hover:bg-[var(--red)] hover:text-white"
                >
                  📲 {lang === 'es' ? 'Instalar PWA' : 'Install PWA'}
                </Link>
              </li>
            </ul>
          </nav>

          {/* Col 3: Legal (1 col) */}
          <nav aria-label={f.legal_title ?? 'Legal'} className="col-span-1">
            <h2 className={headingClass}>{f.legal_title ?? 'Legal'}</h2>
            <ul className="flex flex-col gap-3" style={{ fontFamily: "'Courier Prime', monospace" }}>
              <li>
                <Link href={`/${lang}/terms`} className={linkClass}>
                  {lang === 'es' ? 'Aviso legal' : 'Legal notice'}
                </Link>
              </li>
              <li>
                <Link href={`/${lang}/privacy`} className={linkClass}>
                  {lang === 'es' ? 'Política de privacidad' : 'Privacy policy'}
                </Link>
              </li>
              <li>
                <Link href={`/${lang}/cookies`} className={linkClass}>
                  {lang === 'es' ? 'Política de cookies' : 'Cookie policy'}
                </Link>
              </li>
              <li>
                <ManageConsentButton
                  label={lang === 'es' ? 'Configurar cookies' : 'Manage cookies'}
                  className={linkClass}
                />
              </li>
            </ul>
          </nav>

          {/* Col 4: Redes (2 cols en móvil, 1 col en desktop) */}
          <div className="col-span-2 lg:col-span-1">
            <h2 className={headingClass}>{f.social_title ?? 'Social'}</h2>
            {social.length === 0 ? (
              <span className="text-sm text-[var(--text-muted)]" style={{ fontFamily: "'Courier Prime', monospace" }}>—</span>
            ) : (
              <ul className="flex flex-row flex-wrap gap-4">
                {social.map((item) => (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center p-2 rounded-full text-[var(--ink)] bg-[var(--ink)]/5 hover:bg-[var(--red)] hover:text-white transition-colors"
                      aria-label={item.label}
                      title={item.label}
                    >
                      {SocialIcons[item.label] || FallbackIcon}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Bloque inferior: Financiación y Copyright */}
        <div className="mt-12 space-y-5 border-t-2 border-[var(--ink)]/25 pt-8">
          {f.funding ? (
            <p
              role="note"
              className="rounded-sm border-2 border-[var(--ink)] bg-[var(--ink)] px-4 py-3 text-center text-[15px] font-bold leading-snug text-[var(--paper)] shadow-[2px_2px_0_0_var(--red)] sm:text-left"
              style={{ fontFamily: "'Courier Prime', monospace" }}
            >
              {lang === 'es' ? 'Hecho con' : 'Made with'}{' '}
              <HeartIcon label={lang === 'es' ? 'amor' : 'love'} />{' '}
              {lang === 'es' ? 'en Murcia' : 'in Murcia'}{' '}
              <SpainFlag label={lang === 'es' ? 'España' : 'Spain'} />
              {' · '}
              {lang === 'es' ? 'Web desarrollada por' : 'Website developed by'}{' '}
              <a
                href="https://www.eskaladigital.com"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-[var(--red)] underline-offset-2 hover:text-[var(--red)]"
              >
                ESKALA Agencia de Marketing Digital
              </a>
            </p>
          ) : null}
          <p
            className="text-center text-xs font-medium text-[var(--text-muted)] sm:text-left"
            style={{ fontFamily: "'Courier Prime', monospace", letterSpacing: '0.06em' }}
          >
            © {new Date().getFullYear()} Optimal Breaks · ESTUDIO TLBDECORADORES, S.L.
          </p>
        </div>
      </div>
    </footer>
  )
}