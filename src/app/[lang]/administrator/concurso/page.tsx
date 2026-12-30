'use client'

import { Fragment, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ParkineoTrackPlayButton } from '@/components/ParkineoTracks'
import CountryBadge from '@/components/CountryBadge'
import {
  compareParkineoContestPoints,
  formatTrackLength,
  parkineoInContest,
  parkineoContestPhaseLabel,
  PARKINEO_CONTEST_LAST_PHASE,
  parkineoContestPhaseMeta,
  parkineoJurySeatLabel,
  formatParkineoPoints, formatParkineoAverage,
  PARKINEO_JURY_SEATS,
  type ParkineoContestState,
  type ParkineoJurySeat,
} from '@/lib/parkineo-tracks'

type TrackRow = {
  id: string
  user_id: string
  artist_name: string
  title: string
  duration_seconds: number
  status: 'pending' | 'published' | 'rejected'
  reject_reason: string | null
  published_at: string | null
  cycle: string | null
  contest_phase: number | null
  created_at: string
  votes: number
  points_users: number
  votes_users?: number
  points_optimal: number
  points_godino: number
  points_janb: number
  points_samay: number
  points_frequency: number
  points_dkr: number
  account_name: string | null
  account_email: string | null
  country?: string | null
}

type JuryRow = {
  seat: ParkineoJurySeat
  user_id: string | null
  email: string | null
}

type AdvanceRow = { user_id: string; phase: number }

/** `closed-2` es la tabla de la fase 2, ya cerrada. */
type Tab = 'pending' | 'live' | 'outside' | 'rejected' | 'jury' | `closed-${number}`

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif" } as const
const LABEL = 'm-0 text-[10px] font-bold uppercase tracking-wider opacity-60'

// Cabecera corta de cada asiento: la columna mide 40 px en un portátil.
const SEAT_ABBR: Record<ParkineoJurySeat, string> = {
  dkr: 'DKR',
  frequency: 'Freq.',
  godino: 'Godino',
  janb: 'Jan-B',
  optimal: 'OB',
  samay: 'Samay',
}

// Pos · play · tema · usuarios + seis asientos · total · acciones. Por debajo de `lg`, las notas van en una línea bajo el tema.
const ROW_GRID =
  'grid items-center gap-x-2 px-2 sm:px-3 grid-cols-[28px_36px_minmax(0,1fr)_48px_36px] lg:grid-cols-[32px_36px_minmax(0,1fr)_repeat(7,40px)_52px_36px] xl:grid-cols-[36px_40px_minmax(0,1fr)_repeat(7,58px)_68px_40px]'

function madridStamp(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  }).format(d)
}

/** La nota más baja es 0,5: un 0 es «todavía sin nota». */
function scoreOrDash(value: number | undefined): string {
  return value && value > 0 ? formatParkineoPoints(value) : '–'
}

function pointsOf(row: TrackRow) {
  return {
    points_users: row.points_users || 0,
    votes_users: row.votes_users || 0,
    points_optimal: row.points_optimal || 0,
    points_godino: row.points_godino || 0,
    points_janb: row.points_janb || 0,
    points_samay: row.points_samay || 0,
    points_frequency: row.points_frequency || 0,
    points_dkr: row.points_dkr || 0,
    votes: row.votes || 0,
    published_at: row.published_at,
    id: row.id,
  }
}

/** Mismo orden que la clasificación pública y que el corte. */
function rankRows(rows: TrackRow[]): TrackRow[] {
  return [...rows].sort((a, b) => compareParkineoContestPoints(pointsOf(a), pointsOf(b)))
}

/** Notas de una fase: las del público y las del jurado (la casilla «Votos» de la web). */
function notesOf(rows: TrackRow[]): number {
  return rows.reduce((sum, row) => {
    const jury = PARKINEO_JURY_SEATS.filter((item) => (row[`points_${item.seat}`] || 0) > 0).length
    return sum + (row.votes_users || 0) + jury
  }, 0)
}

export default function ContestAdminPage() {
  const params = useParams<{ lang: string }>()
  const lang = params.lang || 'es'
  const [tracks, setTracks] = useState<TrackRow[] | null>(null)
  const [contest, setContest] = useState<ParkineoContestState | null>(null)
  const [advances, setAdvances] = useState<AdvanceRow[]>([])
  const [jury, setJury] = useState<JuryRow[]>([])
  const [juryEmail, setJuryEmail] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('pending')
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [confirmCut, setConfirmCut] = useState(false)
  const [tabReady, setTabReady] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    const res = await fetch('/api/admin/parkineo/tracks')
    const json = await res.json()
    if (!res.ok) {
      setError(json.error || 'No se ha podido cargar el concurso')
      setTracks([])
      return
    }
    setTracks(json.data || [])
    setContest(json.contest || null)
    setAdvances(json.advances || [])
    const nextJury = (json.jury || []) as JuryRow[]
    setJury(nextJury)
    setJuryEmail(Object.fromEntries(nextJury.map((row) => [row.seat, row.email || ''])))
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const all = tracks || []
  const livePhase = contest?.phase ?? 1
  const pending = all.filter((row) => row.status === 'pending')
  const published = all.filter((row) => row.status === 'published')
  const inPhase = rankRows(published.filter((row) => row.contest_phase === livePhase))
  // Publicados que no compiten en ninguna fase: los de antes del concurso y los que se sacaron.
  const outside = published.filter((row) => row.contest_phase == null || row.contest_phase > livePhase)
  const rejected = all.filter((row) => row.status === 'rejected')
  // Fases cerradas con temas, de la más reciente a la más antigua: igual que en la web.
  const closedPhases: { phase: number; rows: TrackRow[] }[] = []
  for (let phase = livePhase - 1; phase >= 1; phase--) {
    const rows = rankRows(published.filter((row) => row.contest_phase === phase))
    if (rows.length) closedPhases.push({ phase, rows })
  }

  useEffect(() => {
    if (tabReady || tracks === null) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTab(pending.length > 0 ? 'pending' : 'live')
    setTabReady(true)
  }, [pending.length, tracks, tabReady])

  const isLast = livePhase >= PARKINEO_CONTEST_LAST_PHASE
  const cut = parkineoContestPhaseMeta(livePhase).cut
  const passing = inPhase.slice(0, cut)
  const staying = inPhase.slice(cut)
  const queueInPhase = pending.filter((row) => row.contest_phase === livePhase).length
  const cutBlocked = queueInPhase > 0
    ? `Quedan ${queueInPhase} ${queueInPhase === 1 ? 'tema' : 'temas'} en cola de esta fase. Publícalos o descártalos antes.`
    : inPhase.length === 0
      ? 'No hay ningún tema en la fase: nadie podría mandar tema en la siguiente.'
      : null

  const contestAction = async (body: Record<string, unknown>) => {
    setBusy('contest')
    setError(null)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/parkineo/tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error || 'No se ha guardado')
        return
      }
      if (body.action === 'advance') {
        const closed = Number(json.phase) - 1
        setNotice(`Corte hecho. Pasan ${json.advanced ?? 0}. La fase ${closed} queda cerrada, con su tabla y sus votos, y se abre la fase ${json.phase}.`)
        setConfirmCut(false)
        setTab(`closed-${closed}`)
      }
      if (body.action === 'jury') {
        setNotice(body.email ? 'Cuenta cualificada guardada. Su nota de estrellas suma entera.' : 'Asiento del jurado vacío.')
      }
      await load()
    } finally {
      setBusy(null)
    }
  }

  const decide = async (id: string, action: 'publish' | 'reject' | 'admit' | 'withdraw') => {
    setBusy(id)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/parkineo/tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action, reason: reasons[id] || '' }),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error || 'No se ha guardado')
        return
      }
      const mailNote = json.mail === 'sent'
        ? ' Le hemos escrito para que lo difunda.'
        : json.mail === 'skipped_no_email'
          ? ' No le hemos escrito: el correo de la cuenta no está confirmado.'
          : json.mail
            ? ' El correo no ha salido.'
            : ''
      if (action === 'publish') setNotice(`Publicado. Si es de este concurso, entra en la fase y se puede votar.${mailNote}`)
      if (action === 'admit') setNotice(`Metido en la fase. Ya sale en la clasificación.${mailNote}`)
      if (action === 'withdraw') setNotice('Fuera de la fase. El archivo sigue publicado, pero no compite.')
      if (action === 'reject') setNotice('Descartado. La nota la ve en su cuenta.')
      setRejecting(null)
      setOpenRow(null)
      await load()
    } finally {
      setBusy(null)
    }
  }

  const closedTab = tab.startsWith('closed-') ? closedPhases.find((item) => `closed-${item.phase}` === tab) : undefined
  // Una pestaña de fase cerrada que ya no existe cae en la fase viva.
  const shown: Tab = tab.startsWith('closed-') && !closedTab ? 'live' : tab
  const tabs: { id: Tab; label: string; count?: string; alert?: boolean }[] = [
    { id: 'pending', label: 'Cola', count: String(pending.length), alert: pending.length > 0 },
    { id: 'live', label: `Fase ${livePhase} · en juego`, count: String(inPhase.length) },
    ...closedPhases.map((item) => ({ id: `closed-${item.phase}` as Tab, label: `Fase ${item.phase} · cerrada`, count: String(item.rows.length) })),
    { id: 'outside', label: 'Fuera de concurso', count: String(outside.length) },
    { id: 'rejected', label: 'Descartados', count: String(rejected.length) },
    { id: 'jury', label: 'Jurado', count: `${jury.filter((row) => row.user_id).length}/${PARKINEO_JURY_SEATS.length}` },
  ]

  /** Nota al descartar y sus dos botones. Se usa en las tarjetas y en la fila abierta de una tabla. */
  const rejectControls = (track: TrackRow, small: boolean) => {
    const size = small ? ' admin-btn--sm' : ''
    if (rejecting !== track.id) {
      return (
        <button type="button" disabled={busy === track.id} onClick={() => setRejecting(track.id)} className={`admin-btn admin-btn--ghost${size}`}>
          Descartar
        </button>
      )
    }
    return (
      <div className="w-full">
        <label className="block text-[11px]" style={MONO}>
          Nota al descartar (la ve en su cuenta)
          <input
            value={reasons[track.id] ?? track.reject_reason ?? ''}
            onChange={(e) => setReasons((prev) => ({ ...prev, [track.id]: e.target.value }))}
            maxLength={280}
            autoFocus
            className="mt-1 w-full border-[3px] border-[var(--ink)] bg-[var(--paper)] px-2 py-2"
            style={{ ...MONO, fontSize: '13px' }}
          />
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={busy === track.id} onClick={() => void decide(track.id, 'reject')} className={`admin-btn${size}`}>
            Confirmar descarte
          </button>
          <button type="button" onClick={() => setRejecting(null)} className={`admin-btn admin-btn--ghost${size}`}>
            Cancelar
          </button>
        </div>
      </div>
    )
  }

  const fileLinks = (track: TrackRow) => (
    <>
      <a href={`/api/admin/parkineo/tracks/${track.id}/file`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">
        Descargar archivo
      </a>
      <Link href={`/${lang}/administrator/users/${track.user_id}`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">
        Cuenta
      </Link>
    </>
  )

  /** Tabla de liga de una fase: la viva (con acciones) o una cerrada (queda como terminó). */
  const phaseTable = (rows: TrackRow[], phase: number, closed: boolean) => {
    const phaseCut = parkineoContestPhaseMeta(phase).cut
    const passedUsers = new Set(advances.filter((row) => row.phase === phase + 1).map((row) => row.user_id))
    // En una fase cerrada manda quién pasó de verdad. Si ese dato no llega, los `cut` primeros.
    const known = closed && rows.some((row) => passedUsers.has(row.user_id))
    const inCut = (row: TrackRow, index: number) => (known ? passedUsers.has(row.user_id) : index < phaseCut)
    const passed = rows.filter(inCut).length
    const lastInCut = rows.reduce((last, row, index) => (inCut(row, index) ? index : last), -1)
    const final = phase >= PARKINEO_CONTEST_LAST_PHASE

    return (
      <>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="m-0 text-[18px] leading-tight" style={{ ...DISPLAY, fontWeight: 800, textTransform: 'uppercase' }}>
              Fase {phase} · {parkineoContestPhaseLabel(phase, true)}
              <span
                className={`ml-2 inline-block border-[2px] border-[var(--ink)] px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider ${closed ? 'bg-[var(--paper-dark)]' : 'bg-[var(--yellow)]'}`}
                style={MONO}
              >
                {closed ? 'Cerrada' : 'En juego'}
              </span>
            </h2>
            <p className="mt-1 mb-0 text-[13px]" style={MONO}>
              {rows.length} {rows.length === 1 ? 'tema' : 'temas'} · {notesOf(rows)} votos ·{' '}
              {closed
                ? `pasaron ${passed}`
                : final
                  ? 'salen 3 ganadores'
                  : `pasan los ${phaseCut} primeros`}
              {closed ? '. Ya no se vota: la tabla queda como terminó.' : ''}
            </p>
          </div>
          <Link href={`/${lang}/parkineo/concurso${closed ? `#fase-${phase}` : '#temas'}`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">
            Verla en la web
          </Link>
        </div>

        {rows.length === 0 ? (
          <p className="border-4 border-dashed border-[var(--ink)] p-4 text-[13px]" style={MONO}>
            Todavía no hay temas publicados en esta fase. Cuando publiques uno de la cola, sale aquí.
          </p>
        ) : (
          <div className="border-4 border-[var(--ink)] bg-[var(--paper)]" style={{ boxShadow: '4px 4px 0 var(--ink)' }}>
            <div className={`${ROW_GRID} bg-[var(--ink)] py-2 text-[var(--paper)]`}>
              <span className="text-[10px] font-bold uppercase tracking-wider" style={MONO}>Pos</span>
              <span />
              <span className="text-[10px] font-bold uppercase tracking-wider" style={MONO}>Tema · productor · cuenta</span>
              <span className="hidden text-center text-[10px] font-bold uppercase tracking-wider lg:block" style={MONO} title="Media del público y, debajo, cuántas notas">Usu.</span>
              {PARKINEO_JURY_SEATS.map((item) => (
                <span
                  key={item.seat}
                  className="hidden truncate text-center text-[10px] font-bold uppercase lg:block"
                  style={MONO}
                  title={parkineoJurySeatLabel(item.seat, true)}
                >
                  {SEAT_ABBR[item.seat]}
                </span>
              ))}
              <span className="text-center text-[10px] font-bold uppercase tracking-wider" style={MONO}>Total</span>
              <span />
            </div>
            <ol className="m-0 list-none p-0">
              {rows.map((track, index) => {
                const inside = inCut(track, index)
                const open = openRow === track.id
                const juryGiven = PARKINEO_JURY_SEATS.filter((item) => (track[`points_${item.seat}`] || 0) > 0)
                return (
                  <Fragment key={track.id}>
                    <li className={`border-t-[2px] border-[var(--ink)] ${inside ? 'bg-[#f7e733]/25' : 'bg-white'}`}>
                      <div className={`${ROW_GRID} py-2`}>
                        <span
                          className={`flex h-7 w-7 items-center justify-center border-[2px] border-[var(--ink)] text-[12px] ${inside ? 'bg-white' : 'bg-[var(--paper-dark)]'}`}
                          style={{ ...DISPLAY, fontWeight: 800 }}
                        >
                          {index + 1}
                        </span>
                        <ParkineoTrackPlayButton
                          trackId={track.id}
                          title={track.title}
                          artist={track.artist_name}
                          className="flex h-8 w-8 items-center justify-center p-0"
                        />
                        <div className="min-w-0">
                          <p className="m-0 line-clamp-2 break-words text-[14px] leading-tight lg:line-clamp-1" style={{ ...DISPLAY, fontWeight: 800, textTransform: 'uppercase' }}>
                            {track.title}
                          </p>
                          <p className="m-0 truncate text-[12px]" style={MONO}>
                            {closed ? (
                              <span className={`mr-2 inline-block border-[2px] border-[var(--ink)] px-1.5 text-[10px] font-bold uppercase tracking-wider ${inside ? 'bg-[var(--acid)]' : 'bg-[var(--paper-dark)]'}`}>
                                {inside ? 'Pasa' : 'Fuera'}
                              </span>
                            ) : null}
                            {track.country ? (
                              <CountryBadge country={track.country} lang={lang} size="xs" variant="plain" showLabel={false} className="mr-1 inline-flex align-middle" />
                            ) : null}
                            {track.artist_name}
                            <span className="opacity-60">{track.account_email ? ` · ${track.account_email}` : ''}</span>
                          </p>
                          <p className="mt-1 mb-0 text-[11px] leading-snug lg:hidden" style={MONO}>
                            Usuarios {scoreOrDash(track.points_users)} ({track.votes_users || 0} {track.votes_users === 1 ? 'nota' : 'notas'})
                            {juryGiven.length
                              ? juryGiven.map((item) => ` · ${SEAT_ABBR[item.seat]} ${formatParkineoPoints(track[`points_${item.seat}`])}`).join('')
                              : ' · jurado sin notas'}
                          </p>
                        </div>
                        <span className="hidden text-center lg:block">
                          <span className="block text-[13px] leading-none" style={{ ...DISPLAY, fontWeight: 700 }}>{scoreOrDash(track.points_users)}</span>
                          <span className="block text-[10px] opacity-60" style={MONO} title="Notas del público">
                            {track.votes_users || 0} {track.votes_users === 1 ? 'nota' : 'notas'}
                          </span>
                        </span>
                        {PARKINEO_JURY_SEATS.map((item) => (
                          <span key={item.seat} className="hidden text-center text-[13px] lg:block" style={{ ...DISPLAY, fontWeight: 700 }}>
                            {scoreOrDash(track[`points_${item.seat}`])}
                          </span>
                        ))}
                        <span className="text-center text-[15px] xl:text-[17px]" style={{ ...DISPLAY, fontWeight: 900 }}>
                          {formatParkineoAverage(track.votes || 0)}
                        </span>
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-label={open ? `Cerrar las opciones de ${track.title}` : `Opciones de ${track.title}`}
                          title="Opciones"
                          onClick={() => {
                            setOpenRow(open ? null : track.id)
                            setRejecting(null)
                          }}
                          className={`flex h-8 w-8 items-center justify-center border-[2px] border-[var(--ink)] text-[16px] leading-none cursor-pointer ${open ? 'bg-[var(--ink)] text-[var(--paper)]' : 'bg-[var(--paper)]'}`}
                          style={MONO}
                        >
                          {open ? '×' : '⋯'}
                        </button>
                      </div>
                      {open ? (
                        <div className="border-t-[2px] border-dashed border-[var(--ink)] bg-[#fffef6] px-3 py-3">
                          <p className="mt-0 mb-2 text-[12px]" style={MONO}>
                            {track.account_name || 'Sin nombre'}{track.account_email ? ` · ${track.account_email}` : ''}
                            {' · '}{formatTrackLength(track.duration_seconds)}
                            {madridStamp(track.created_at) ? ` · enviado el ${madridStamp(track.created_at)}` : ''}
                          </p>
                          <div className="flex flex-wrap items-start gap-2">
                            {fileLinks(track)}
                            {closed ? null : (
                              <button
                                type="button"
                                disabled={busy === track.id}
                                onClick={() => void decide(track.id, 'withdraw')}
                                className="admin-btn admin-btn--ghost admin-btn--sm"
                                title="Sigue publicado, pero deja de competir"
                              >
                                Sacar de la fase
                              </button>
                            )}
                            {rejectControls(track, true)}
                          </div>
                          {closed ? (
                            <p className="mt-2 mb-0 text-[11px] opacity-70" style={MONO}>
                              Compitió en una fase cerrada y no se mueve a otra. Descartarlo lo quita de la web; sus votos se guardan.
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                    {index === lastInCut && index < rows.length - 1 ? (
                      <li className="bg-[var(--red)] px-3 py-1 text-[10px] font-bold uppercase tracking-[2px] text-white" style={MONO} role="separator">
                        ▲ Línea de corte · {closed ? `pasaron ${passed}` : `pasan ${phaseCut}`}
                      </li>
                    ) : null}
                  </Fragment>
                )
              })}
            </ol>
          </div>
        )}
        <p className="mt-3 mb-0 text-[12px] opacity-70" style={MONO}>
          Es la misma tabla que ve el público, en el mismo orden. Aquí sale además cuántas notas del público tiene cada tema; en la web no.
        </p>
      </>
    )
  }

  /** Tarjeta de un tema que no está en ninguna tabla: cola, fuera de concurso o descartado. */
  const trackCard = (track: TrackRow, kind: 'pending' | 'outside' | 'rejected') => {
    const eligible = parkineoInContest(track.created_at)
    const closedOrigin = track.contest_phase != null && track.contest_phase < livePhase
    return (
      <article key={track.id} className="border-4 border-[var(--ink)] bg-[var(--paper)] p-3 sm:p-4" style={{ boxShadow: '4px 4px 0 var(--ink)' }}>
        <div className="flex flex-wrap items-center gap-3">
          <ParkineoTrackPlayButton
            trackId={track.id}
            title={track.title}
            artist={track.artist_name}
            className="flex h-11 w-11 shrink-0 items-center justify-center p-0"
          />
          <div className="min-w-0 flex-1 basis-[220px]">
            <h2 className="m-0 text-[17px] leading-tight" style={{ ...DISPLAY, fontWeight: 800, textTransform: 'uppercase' }}>
              {track.title}
            </h2>
            <p className="mt-1 mb-0 text-[13px] leading-snug" style={MONO}>
              {track.country ? (
                <CountryBadge country={track.country} lang={lang} size="xs" variant="plain" showLabel={false} className="mr-1 inline-flex align-middle" />
              ) : null}
              {track.artist_name} · {formatTrackLength(track.duration_seconds)}
              {madridStamp(track.created_at) ? ` · enviado el ${madridStamp(track.created_at)}` : ''}
              {eligible ? '' : ' · anterior al concurso'}
            </p>
            <p className="m-0 text-[12px] opacity-70" style={MONO}>
              {track.account_name || 'Sin nombre'}{track.account_email ? ` · ${track.account_email}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {kind === 'pending' ? (
              <button type="button" disabled={busy === track.id} onClick={() => void decide(track.id, 'publish')} className="admin-btn admin-btn--yellow">
                {eligible ? `Publicar en la fase ${livePhase}` : 'Publicar fuera de concurso'}
              </button>
            ) : null}
            {kind === 'outside' ? (
              <button type="button" disabled={busy === track.id} onClick={() => void decide(track.id, 'admit')} className="admin-btn admin-btn--yellow">
                Meter en la fase {livePhase}
              </button>
            ) : null}
            {kind === 'rejected' ? (
              <button type="button" disabled={busy === track.id} onClick={() => void decide(track.id, 'publish')} className="admin-btn admin-btn--yellow">
                {closedOrigin
                  ? `Volver a publicar en la fase ${track.contest_phase}`
                  : eligible ? `Publicar en la fase ${livePhase}` : 'Publicar fuera de concurso'}
              </button>
            ) : null}
          </div>
        </div>
        {track.reject_reason && rejecting !== track.id ? (
          <p className="mt-3 mb-0 border-l-4 border-[var(--red)] pl-3 text-[13px]" style={MONO}>Nota: {track.reject_reason}</p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-start gap-2">
          {fileLinks(track)}
          {kind === 'rejected' ? null : rejectControls(track, true)}
        </div>
      </article>
    )
  }

  const cardList = (rows: TrackRow[], kind: 'pending' | 'outside' | 'rejected', intro: string, empty: string) => (
    <>
      <p className="mt-0 mb-4 max-w-[46rem] text-[13px] leading-relaxed" style={MONO}>{intro}</p>
      {rows.length === 0 ? (
        <p className="border-4 border-dashed border-[var(--ink)] p-4 text-[13px]" style={MONO}>{empty}</p>
      ) : (
        <div className="grid gap-3">{rows.map((track) => trackCard(track, kind))}</div>
      )}
    </>
  )

  return (
    <div>
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[2px]" style={MONO}>Parkineo</p>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h1 className="m-0 text-[28px] leading-none sm:text-[34px]" style={{ ...DISPLAY, fontWeight: 900, textTransform: 'uppercase' }}>
          Concurso
        </h1>
        <div className="flex flex-wrap gap-2">
          <Link href={`/${lang}/parkineo/concurso`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">
            Ver la clasificación pública
          </Link>
          <Link href={`/${lang}/administrator/parkineo`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">
            Ir a sesiones
          </Link>
        </div>
      </div>

      {contest ? (
        <section className="mb-5 border-4 border-[var(--ink)] bg-[#fffef6] p-4" style={{ boxShadow: '4px 4px 0 var(--ink)' }}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className={LABEL} style={MONO}>Fase en juego</p>
              <p className="mt-1 mb-0 text-[22px] leading-none sm:text-[26px]" style={{ ...DISPLAY, fontWeight: 900, textTransform: 'uppercase' }}>
                Fase {livePhase} de {PARKINEO_CONTEST_LAST_PHASE} · {parkineoContestPhaseLabel(livePhase, true)}
              </p>
              <p className="mt-2 mb-0 text-[13px]" style={MONO}>
                {inPhase.length} {inPhase.length === 1 ? 'tema compite' : 'temas compiten'} · {notesOf(inPhase)} votos ·{' '}
                {isLast ? 'salen 3 ganadores' : `pasan los ${cut} primeros`}
                {pending.length > 0 ? ` · ${pending.length} en cola` : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              {[
                {
                  label: 'Envíos',
                  on: contest.submissions_open,
                  value: contest.submissions_open ? 'Abiertos' : 'Cerrados',
                  patch: { submissions_open: !contest.submissions_open },
                },
                {
                  label: 'Votación',
                  on: contest.voting_open,
                  value: contest.voting_open ? 'Abierta' : 'Cerrada',
                  patch: { voting_open: !contest.voting_open },
                },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-3 border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3 py-2">
                  <div>
                    <p className={LABEL} style={MONO}>{item.label}</p>
                    <p className="mt-0.5 mb-0 flex items-center gap-2 text-[15px] leading-none" style={{ ...DISPLAY, fontWeight: 800 }}>
                      <span className={`inline-block h-2.5 w-2.5 border-[2px] border-[var(--ink)] ${item.on ? 'bg-[var(--acid)]' : 'bg-[var(--red)]'}`} aria-hidden="true" />
                      {item.value}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy === 'contest'}
                    onClick={() => void contestAction({ action: 'phase', ...item.patch })}
                    className="admin-btn admin-btn--ghost admin-btn--sm"
                  >
                    {item.on ? 'Cerrar' : 'Abrir'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {isLast ? (
            <p className="mt-4 mb-0 border-t-[3px] border-dashed border-[var(--ink)] pt-4 text-[13px]" style={MONO}>
              Es la final: no hay más cortes. Al cerrar la votación, los tres primeros de la tabla son los ganadores.
            </p>
          ) : confirmCut ? (
            <div className="mt-4 border-t-[3px] border-dashed border-[var(--ink)] pt-4">
              <p className="mt-0 mb-3 text-[15px]" style={{ ...DISPLAY, fontWeight: 800, textTransform: 'uppercase' }}>
                ¿Pasar el corte de la fase {livePhase}?
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className={LABEL} style={MONO}>Pasan a la fase {livePhase + 1} · {passing.length}</p>
                  <ol className="mt-1 mb-0 list-decimal pl-6 text-[13px] leading-relaxed" style={MONO}>
                    {passing.map((row) => (
                      <li key={row.id}>{row.artist_name} — {row.title} ({formatParkineoAverage(row.votes || 0)})</li>
                    ))}
                  </ol>
                </div>
                <div>
                  <p className={LABEL} style={MONO}>Se quedan en la fase {livePhase} · {staying.length}</p>
                  {staying.length === 0 ? (
                    <p className="mt-1 mb-0 text-[13px]" style={MONO}>Nadie: hay menos temas que plazas.</p>
                  ) : (
                    <ol className="mt-1 mb-0 list-decimal pl-6 text-[13px] leading-relaxed" start={passing.length + 1} style={MONO}>
                      {staying.map((row) => (
                        <li key={row.id}>{row.artist_name} — {row.title} ({formatParkineoAverage(row.votes || 0)})</li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
              <p className="mt-3 mb-3 max-w-[46rem] text-[13px] leading-relaxed" style={MONO}>
                La tabla de la fase {livePhase} se queda en la web, debajo de la nueva, con todos sus temas y sus votos, y ya no se vota.
                Se abre la fase {livePhase + 1} con envíos y votación abiertos; los que pasan mandan un tema nuevo. Desde este panel no se deshace.
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy === 'contest'} onClick={() => void contestAction({ action: 'advance' })} className="admin-btn">
                  Sí, pasar el corte
                </button>
                <button type="button" disabled={busy === 'contest'} onClick={() => setConfirmCut(false)} className="admin-btn admin-btn--ghost">
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t-[3px] border-dashed border-[var(--ink)] pt-4">
              <p className="m-0 max-w-[44rem] text-[13px] leading-relaxed" style={MONO}>
                <strong>Pasar el corte</strong> cierra la fase {livePhase} y abre la {livePhase + 1}. Antes de hacerlo verás quién pasa y quién no.
                {cutBlocked ? <span className="block text-[var(--red)]">{cutBlocked}</span> : null}
              </p>
              <button
                type="button"
                disabled={busy === 'contest' || Boolean(cutBlocked)}
                onClick={() => setConfirmCut(true)}
                className="admin-btn admin-btn--yellow admin-btn--sm"
              >
                Pasar el corte…
              </button>
            </div>
          )}
        </section>
      ) : null}

      {notice ? <p className="mb-4 border-[3px] border-[var(--ink)] bg-[var(--yellow)] p-3" style={MONO}>{notice}</p> : null}
      {error ? <p className="mb-4 bg-[var(--red)] p-3 text-white" style={MONO}>{error}</p> : null}

      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Temas del concurso">
        {(tracks === null ? [] : tabs).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={shown === item.id}
            onClick={() => {
              setTab(item.id)
              setOpenRow(null)
              setRejecting(null)
            }}
            className={`admin-btn admin-btn--sm ${shown === item.id ? 'admin-btn--yellow' : 'admin-btn--ghost'}`}
          >
            {item.label}
            {item.count != null ? (
              <span className={`border-[2px] border-[var(--ink)] px-1.5 ${item.alert ? 'bg-[var(--red)] text-white' : 'bg-[var(--paper)] text-[var(--ink)]'}`}>
                {item.count}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {tracks === null ? <p style={MONO}>Cargando…</p> : null}

      {tracks && shown === 'pending'
        ? cardList(
            pending,
            'pending',
            'Temas recién mandados. Escúchalos antes de publicarlos: hasta entonces no salen en la web y no se votan. Un tema por productor y fase.',
            'No hay temas en cola.',
          )
        : null}

      {tracks && shown === 'live' ? phaseTable(inPhase, livePhase, false) : null}

      {tracks && closedTab ? phaseTable(closedTab.rows, closedTab.phase, true) : null}

      {tracks && shown === 'outside'
        ? cardList(
            outside,
            'outside',
            'Publicados que no compiten en ninguna fase: los de antes del concurso y los que sacaste de una fase. Si el productor elige uno, mételo en la fase. Los temas de una fase cerrada no están aquí: tienen su propia pestaña.',
            'No hay temas fuera de concurso.',
          )
        : null}

      {tracks && shown === 'rejected'
        ? cardList(
            rejected,
            'rejected',
            'Temas descartados. No salen en la web. Puedes volver a publicarlos.',
            'No hay temas descartados.',
          )
        : null}

      {shown === 'jury' ? (
        <section className="border-4 border-[var(--ink)] bg-[var(--paper)] p-4" style={{ boxShadow: '4px 4px 0 var(--ink)' }}>
          <h2 className="mt-0 mb-2 text-[18px] leading-none" style={{ ...DISPLAY, fontWeight: 800, textTransform: 'uppercase' }}>
            Votos cualificados · estrellas
          </h2>
          <p className="mt-0 mb-4 max-w-[46rem] text-[13px] leading-relaxed" style={MONO}>
            El público pone de media a cinco estrellas; la columna de usuarios es la media. Estas seis cuentas suman su nota entera.
            Un asiento se vincula con el email de una cuenta que ya exista en la web.
          </p>
          <div className="grid gap-3">
            {PARKINEO_JURY_SEATS.map((item) => {
              const row = jury.find((entry) => entry.seat === item.seat)
              return (
                <form
                  key={item.seat}
                  className="grid gap-2 sm:grid-cols-[190px_minmax(0,1fr)_auto_auto] sm:items-center"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void contestAction({ action: 'jury', seat: item.seat, email: juryEmail[item.seat] || '' })
                  }}
                >
                  <span className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider" style={MONO}>
                    <span
                      className={`inline-block h-2.5 w-2.5 shrink-0 border-[2px] border-[var(--ink)] ${row?.user_id ? 'bg-[var(--acid)]' : 'bg-[var(--red)]'}`}
                      title={row?.user_id ? 'Vinculado' : 'Sin cuenta'}
                    />
                    {parkineoJurySeatLabel(item.seat, true)}
                  </span>
                  <input
                    type="email"
                    value={juryEmail[item.seat] || ''}
                    onChange={(event) => setJuryEmail((prev) => ({ ...prev, [item.seat]: event.target.value }))}
                    placeholder={row?.user_id ? 'email de la cuenta' : 'sin cuenta: escribe el email'}
                    className="border-[3px] border-[var(--ink)] bg-[#fffef6] px-3 py-2"
                    style={MONO}
                  />
                  <button type="submit" disabled={busy === 'contest'} className="admin-btn admin-btn--yellow admin-btn--sm">
                    Guardar
                  </button>
                  <button
                    type="button"
                    disabled={busy === 'contest' || !row?.user_id}
                    onClick={() => void contestAction({ action: 'jury', seat: item.seat, email: '' })}
                    className="admin-btn admin-btn--ghost admin-btn--sm"
                  >
                    Quitar
                  </button>
                </form>
              )
            })}
          </div>
        </section>
      ) : null}
    </div>
  )
}
