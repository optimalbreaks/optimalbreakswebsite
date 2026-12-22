// ============================================
// OPTIMAL BREAKS — Top Users (liga de usuarios, 22 dic 2026)
// ----------------------------------------------
// Tabla estilo liga del concurso: Top 15 + fila propia abajo si está fuera.
// Los demás usuarios salen siempre como «Usuario anónimo #N» y «?» en todas
// las casillas. Las fórmulas no se explican en la UI.
// ============================================

'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'
import type { Locale } from '@/lib/i18n-config'
import type { LeagueScores, LeagueView } from '@/lib/user-league'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = {
  fontFamily: "'Unbounded', sans-serif",
  fontWeight: 900,
  letterSpacing: '0.5px',
  textTransform: 'uppercase',
} as const
const HEAD = {
  ...MONO,
  fontWeight: 700,
  fontSize: '11px',
  letterSpacing: '1.2px',
  textTransform: 'uppercase',
} as const

type FacetKey = keyof LeagueScores

const FACETS: Array<{ key: FacetKey; es: string; en: string }> = [
  { key: 'fidelity', es: 'Fidelidad', en: 'Loyalty' },
  { key: 'votes', es: 'Votos', en: 'Votes' },
  { key: 'listens', es: 'Escucha', en: 'Listening' },
  { key: 'time', es: 'Tiempo', en: 'Time' },
  { key: 'taste', es: 'Criterio', en: 'Taste' },
  { key: 'fresh', es: 'Al día', en: 'Up to date' },
  { key: 'shares', es: 'Compartir', en: 'Sharing' },
]

function fmt1(n: number, es: boolean): string {
  const s = n.toFixed(1)
  return es ? s.replace('.', ',') : s
}

function fmt2(n: number, es: boolean): string {
  const s = n.toFixed(2)
  return es ? s.replace('.', ',') : s
}

export default function TopUsersLeague({ lang }: { lang: Locale }) {
  const es = lang === 'es'
  const { user, loading: authLoading } = useAuth()
  const [view, setView] = useState<LeagueView | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/top-users', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`http ${r.status}`))))
      .then((data: LeagueView) => {
        if (!cancelled) {
          setError(false)
          setView(data)
        }
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
    return () => { cancelled = true }
  }, [user?.id])

  const loading = view === null && !error

  const me = view?.me ?? null
  const topSize = view?.topSize ?? 15
  const inTop = Boolean(me && me.rank !== null && me.rank <= topSize)
  const showOutsideRow = Boolean(me && !inTop)
  const rows = Array.from({ length: topSize }, (_, i) => i + 1)

  const stats = [
    {
      label: es ? 'Tu puesto' : 'Your rank',
      value: view
        ? view.isAdmin
          ? 'ADMIN'
          : me?.rank
            ? `#${me.rank}`
            : '—'
        : '…',
    },
    {
      label: es ? 'Tu media' : 'Your average',
      value: view && me ? fmt2(me.total, es) : '—',
    },
    {
      label: es ? 'En liga' : 'Active users',
      value: view ? String(view.totalUsers) : '…',
    },
  ]

  return (
    <div className="lined min-h-screen">
      {/* Cabecera */}
      <section className="px-4 sm:px-6 pt-10 pb-10 sm:pt-14 border-b-[5px] border-[var(--ink)]">
        <div className="mx-auto max-w-[1280px]">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_auto] lg:items-end">
            <div>
              <div className="sec-tag bg-[var(--yellow)]">
                {es
                  ? `Liga de usuarios · últimos ${view?.windowDays ?? 30} días`
                  : `User league · last ${view?.windowDays ?? 30} days`}
              </div>
              <h1 className="sec-title sec-title--compact">
                Top
                <br />
                <span className="hl">Users</span>
              </h1>
              <p
                className="mt-4 mb-0 max-w-[650px]"
                style={{ fontFamily: "'Special Elite', monospace", fontSize: 'clamp(15px, 2vw, 18px)', lineHeight: 1.6 }}
              >
                {es
                  ? 'Siete baremos de 0 a 10 sobre los últimos 30 días y una media final. Solo tú ves tu puesto y tus notas; todos los demás aparecen ocultos. Escucha, vota, entra a menudo y comparte para descubrir cómo subir.'
                  : 'Seven scores from 0 to 10 over the last 30 days and an overall average. Only you see your rank and scores; everyone else stays hidden. Listen, vote, drop by often and share to figure out how to climb.'}
              </p>
            </div>

            <dl className="m-0 grid grid-cols-3 border-[3px] border-[var(--ink)] bg-[var(--paper)] shadow-[6px_6px_0_var(--ink)] self-start lg:self-end">
              {stats.map((stat, idx) => (
                <div
                  key={stat.label}
                  className={`px-3 sm:px-5 py-2.5 text-center ${idx > 0 ? 'border-l-[3px] border-[var(--ink)]' : ''}`}
                >
                  <dt style={HEAD}>{stat.label}</dt>
                  <dd className="m-0 mt-1" style={{ ...DISPLAY, fontSize: 'clamp(18px, 2.5vw, 24px)', lineHeight: 1.1 }}>
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Contenido */}
      <section className="px-3 sm:px-6 py-8 sm:py-12">
        <div className="mx-auto max-w-[1280px]">
          {/* Sin sesión */}
          {!authLoading && !user && (
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-4 border-[var(--ink)] bg-[var(--yellow)] p-4 sm:p-5 shadow-[6px_6px_0_var(--ink)]">
              <div>
                <p className="m-0" style={{ ...DISPLAY, fontSize: '15px', lineHeight: 1.2 }}>
                  {es ? '¿En qué puesto vas tú?' : 'Where do you stand?'}
                </p>
                <p className="mt-1 mb-0" style={{ ...MONO, fontSize: '13px', lineHeight: 1.5 }}>
                  {es
                    ? 'Inicia sesión con tu cuenta para desbloquear tu fila y ver tus siete puntuaciones.'
                    : 'Sign in to unlock your row and see your seven scores.'}
                </p>
              </div>
              <Link
                href={`/${lang}/login?next=${encodeURIComponent(`/${lang}/topusers`)}`}
                className="inline-block shrink-0 border-[3px] border-[var(--ink)] bg-[var(--red)] px-5 py-2.5 text-white no-underline text-center shadow-[4px_4px_0_var(--ink)] hover:bg-[var(--ink)]"
                style={{ ...DISPLAY, fontSize: '12px' }}
              >
                {es ? 'Entrar / Registrarme →' : 'Sign in / Sign up →'}
              </Link>
            </div>
          )}

          {/* Aviso admin */}
          {view?.isAdmin && (
            <div className="mb-6 border-[3px] border-[var(--ink)] bg-[var(--paper-dark)] px-4 py-3" style={{ ...MONO, fontSize: '13px' }}>
              {es
                ? 'Tu cuenta es de administración (Optimal Breaks) y no entra en la clasificación. Aquí ves la misma tabla anónima que ve cualquier visitante.'
                : 'Your account is an admin account (Optimal Breaks) and does not compete in the league. You see the same anonymous table as everyone else.'}
            </div>
          )}

          {/* Tarjeta resumen de tus 7 notas (muy cómoda en móvil) */}
          {me && (
            <div className="mb-6 border-4 border-[var(--ink)] bg-[var(--paper)] shadow-[6px_6px_0_var(--ink)]">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--ink)] text-[var(--paper)] px-4 py-2.5">
                <span style={{ ...HEAD, color: 'var(--yellow)' }}>
                  {es ? 'Tu ficha actual · últimos 30 días' : 'Your current scorecard · last 30 days'}
                </span>
                <span style={{ ...HEAD }}>
                  {me.rank
                    ? es
                      ? `Puesto #${me.rank} de ${view?.totalUsers ?? '—'}`
                      : `Rank #${me.rank} of ${view?.totalUsers ?? '—'}`
                    : es
                      ? 'Sin actividad en los últimos 30 días'
                      : 'No activity in the last 30 days'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8">
                {FACETS.map((f) => (
                  <div
                    key={f.key}
                    className="border-t-[2px] border-r-[2px] border-[var(--ink)] px-3 py-2.5 text-center bg-white"
                  >
                    <div className="opacity-75" style={{ ...HEAD, fontSize: '10px' }}>
                      {es ? f.es : f.en}
                    </div>
                    <div className="mt-1" style={{ ...DISPLAY, fontSize: '18px', lineHeight: 1.1 }}>
                      {fmt1(me.scores[f.key], es)}
                    </div>
                  </div>
                ))}
                <div className="border-t-[2px] border-[var(--ink)] px-3 py-2.5 text-center bg-[var(--acid)]">
                  <div style={{ ...HEAD, fontSize: '10px' }}>Total</div>
                  <div className="mt-1" style={{ ...DISPLAY, fontSize: '20px', lineHeight: 1.1 }}>
                    {fmt2(me.total, es)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="mb-6 border-[3px] border-[var(--ink)] bg-[var(--red)] p-3 text-white" style={{ ...MONO, fontSize: '13px' }}>
              {es ? 'No se pudo cargar la clasificación ahora mismo. Prueba en unos segundos.' : 'Could not load the standings right now. Try again in a moment.'}
            </p>
          )}

          {/* Tabla estilo concurso */}
          <div className="overflow-x-auto border-4 border-[var(--ink)] bg-[var(--paper)] shadow-[8px_8px_0_var(--ink)]">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="bg-[var(--ink)] text-[var(--paper)]">
                  <th className="py-3 pl-3 pr-2 w-14 text-center" style={HEAD}>
                    {es ? 'Pos' : 'Pos'}
                  </th>
                  <th className="py-3 px-3 min-w-[180px]" style={HEAD}>
                    {es ? 'Usuario' : 'User'}
                  </th>
                  {FACETS.map((f) => (
                    <th key={f.key} className="py-3 px-2 text-center whitespace-nowrap" style={HEAD}>
                      {es ? f.es : f.en}
                    </th>
                  ))}
                  <th
                    className="py-3 px-3 text-center border-l-[3px] border-[var(--paper)] bg-[var(--ink)] text-[var(--yellow)] whitespace-nowrap"
                    style={HEAD}
                  >
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading && !view ? (
                  Array.from({ length: 8 }, (_, idx) => (
                    <tr key={idx} className="border-t-[2px] border-[var(--ink)] bg-white">
                      <td colSpan={10} className="py-3.5 px-4 opacity-50" style={{ ...MONO, fontSize: '12px' }}>
                        {es ? 'Cargando clasificación…' : 'Loading standings…'}
                      </td>
                    </tr>
                  ))
                ) : rows.length === 0 ? (
                  <tr className="border-t-[2px] border-[var(--ink)] bg-white">
                    <td colSpan={10} className="py-6 px-4 text-center" style={{ ...MONO, fontSize: '13px' }}>
                      {es ? 'Todavía no hay usuarios activos en los últimos 30 días.' : 'No active users in the last 30 days yet.'}
                    </td>
                  </tr>
                ) : (
                  <>
                    {rows.map((pos) => {
                      const isMe = Boolean(me && me.rank === pos)
                      const isLeader = pos === 1
                      const rowBg = isMe
                        ? 'bg-[var(--yellow)]'
                        : isLeader
                          ? 'bg-[#fffbe0]'
                          : pos % 2 === 0
                            ? 'bg-[var(--paper)]'
                            : 'bg-white'

                      return (
                        <tr key={pos} className={`border-t-[2px] border-[var(--ink)] ${rowBg}`}>
                          <td className="py-3 pl-3 pr-2 text-center">
                            <span
                              className={`inline-flex h-8 w-8 items-center justify-center border-[3px] border-[var(--ink)] text-[14px] ${
                                isMe
                                  ? 'bg-[var(--ink)] text-[var(--yellow)]'
                                  : isLeader
                                    ? 'bg-[var(--yellow)] text-[var(--ink)]'
                                    : 'bg-white text-[var(--ink)]'
                              }`}
                              style={DISPLAY}
                              aria-label={es ? `Posición ${pos}` : `Position ${pos}`}
                            >
                              {pos}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            {isMe ? (
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-block border-2 border-[var(--ink)] bg-[var(--ink)] px-2 py-0.5 text-[var(--yellow)]"
                                  style={{ ...MONO, fontWeight: 700, fontSize: '11px', letterSpacing: '1.5px' }}
                                >
                                  {es ? 'TÚ' : 'YOU'}
                                </span>
                                <span style={{ ...DISPLAY, fontSize: '13px' }}>
                                  {es ? 'Tu cuenta' : 'Your account'}
                                </span>
                              </div>
                            ) : (
                              <span className="opacity-70" style={{ ...MONO, fontWeight: 700, fontSize: '13px' }}>
                                {es ? `Usuario anónimo #${pos}` : `Anonymous user #${pos}`}
                              </span>
                            )}
                          </td>
                          {FACETS.map((f) => (
                            <td
                              key={f.key}
                              className="py-3 px-2 text-center"
                              style={{ ...DISPLAY, fontSize: isMe ? '15px' : '14px' }}
                            >
                              {isMe && me ? (
                                fmt1(me.scores[f.key], es)
                              ) : (
                                <span className="opacity-45" aria-label={es ? 'Oculto' : 'Hidden'}>?</span>
                              )}
                            </td>
                          ))}
                          <td
                            className={`py-3 px-3 text-center border-l-[3px] border-[var(--ink)] ${
                              isMe ? 'bg-[var(--acid)] text-[var(--ink)]' : ''
                            }`}
                            style={{ ...DISPLAY, fontSize: isMe ? '17px' : '15px' }}
                          >
                            {isMe && me ? (
                              fmt2(me.total, es)
                            ) : (
                              <span className="opacity-45" aria-label={es ? 'Oculto' : 'Hidden'}>?</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}

                    {showOutsideRow && me && (
                      <>
                        <tr className="border-t-[3px] border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]">
                          <td colSpan={10} className="py-1.5 px-4 text-center" style={{ ...HEAD, fontSize: '10px', color: 'var(--yellow)' }}>
                            {me.rank
                              ? es
                                ? `• • •   Tu posición actual fuera del Top ${topSize}   • • •`
                                : `• • •   Your current rank outside the Top ${topSize}   • • •`
                              : es
                                ? '• • •   Aún sin actividad en los últimos 30 días   • • •'
                                : '• • •   No activity in the last 30 days yet   • • •'}
                          </td>
                        </tr>
                        <tr className="border-t-[2px] border-[var(--ink)] bg-[var(--yellow)]">
                          <td className="py-3.5 pl-3 pr-2 text-center">
                            <span
                              className={`inline-flex h-8 min-w-8 px-1 items-center justify-center border-[3px] border-[var(--ink)] bg-[var(--ink)] text-[var(--yellow)] ${
                                (me.rank ?? 0) >= 100 ? 'text-[11px]' : 'text-[14px]'
                              }`}
                              style={DISPLAY}
                            >
                              {me.rank ?? '—'}
                            </span>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-block border-2 border-[var(--ink)] bg-[var(--ink)] px-2 py-0.5 text-[var(--yellow)]"
                                style={{ ...MONO, fontWeight: 700, fontSize: '11px', letterSpacing: '1.5px' }}
                              >
                                {es ? 'TÚ' : 'YOU'}
                              </span>
                              <span style={{ ...DISPLAY, fontSize: '13px' }}>
                                {es ? 'Tu cuenta' : 'Your account'}
                              </span>
                            </div>
                          </td>
                          {FACETS.map((f) => (
                            <td key={f.key} className="py-3.5 px-2 text-center" style={{ ...DISPLAY, fontSize: '15px' }}>
                              {fmt1(me.scores[f.key], es)}
                            </td>
                          ))}
                          <td
                            className="py-3.5 px-3 text-center border-l-[3px] border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]"
                            style={{ ...DISPLAY, fontSize: '17px' }}
                          >
                            {fmt2(me.total, es)}
                          </td>
                        </tr>
                      </>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>

          {/* Nota al pie + accesos */}
          <div className="mt-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <p className="m-0 max-w-[680px] opacity-75" style={{ ...MONO, fontSize: '12px', lineHeight: 1.55 }}>
              {es
                ? 'La tabla se actualiza con los últimos 30 días de actividad y no muestra datos ni notas de ningún otro usuario. Las fórmulas de cada columna son secretas.'
                : 'The table refreshes on a rolling 30-day window and never reveals any other user’s identity or scores. The exact formula behind each column is kept secret.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/${lang}/charts`}
                className="inline-block border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-4 py-2 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--yellow)]"
                style={{ ...DISPLAY, fontSize: '11px' }}
              >
                {es ? 'Escuchar novedades →' : 'Listen to releases →'}
              </Link>
              <Link
                href={`/${lang}/votatus20`}
                className="inline-block border-[3px] border-[var(--ink)] bg-[var(--paper)] px-4 py-2 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--paper)]"
                style={{ ...DISPLAY, fontSize: '11px' }}
              >
                {es ? 'Votar temas →' : 'Vote tracks →'}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
