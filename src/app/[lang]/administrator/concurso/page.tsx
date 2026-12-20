'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ParkineoTrackPlayButton } from '@/components/ParkineoTracks'
import {
  formatTrackLength,
  parkineoInContest,
  parkineoContestPhaseLabel,
  PARKINEO_CONTEST_LAST_PHASE,
  parkineoContestPhaseMeta,
  parkineoTrackCycleLabel,
  parkineoJurySeatLabel,
  formatParkineoPoints,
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
}

type JuryRow = {
  seat: ParkineoJurySeat
  user_id: string | null
  email: string | null
}

type Tab = 'pending' | 'phase' | 'outside' | 'rejected'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif" } as const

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

export default function ContestAdminPage() {
  const params = useParams<{ lang: string }>()
  const lang = params.lang || 'es'
  const [tracks, setTracks] = useState<TrackRow[] | null>(null)
  const [contest, setContest] = useState<ParkineoContestState | null>(null)
  const [jury, setJury] = useState<JuryRow[]>([])
  const [juryEmail, setJuryEmail] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('pending')
  const [rejecting, setRejecting] = useState<string | null>(null)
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
    const nextJury = (json.jury || []) as JuryRow[]
    setJury(nextJury)
    setJuryEmail(Object.fromEntries(nextJury.map((row) => [row.seat, row.email || ''])))
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const pending = (tracks || []).filter((row) => row.status === 'pending')
  const inPhase = (tracks || []).filter((row) => row.status === 'published' && row.contest_phase === contest?.phase)
  const outside = (tracks || []).filter((row) => row.status === 'published' && row.contest_phase !== contest?.phase)
  const rejected = (tracks || []).filter((row) => row.status === 'rejected')

  useEffect(() => {
    if (tabReady || tracks === null) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTab(pending.length > 0 ? 'pending' : 'phase')
    setTabReady(true)
  }, [pending.length, tracks, tabReady])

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
        setNotice(`Corte hecho. Pasan ${json.advanced ?? 0}. Fase ${json.phase}.`)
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
      await load()
    } finally {
      setBusy(null)
    }
  }

  const visible = tab === 'pending' ? pending : tab === 'phase' ? inPhase : tab === 'outside' ? outside : rejected
  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'pending', label: 'Cola', count: pending.length },
    { id: 'phase', label: 'En la fase', count: inPhase.length },
    { id: 'outside', label: 'Fuera', count: outside.length },
    { id: 'rejected', label: 'Descartados', count: rejected.length },
  ]

  return (
    <div>
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[2px]" style={MONO}>Parkineo</p>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h1 className="m-0 text-[28px] leading-none sm:text-[34px]" style={{ ...DISPLAY, fontWeight: 900, textTransform: 'uppercase' }}>
          Concurso
        </h1>
        <Link href={`/${lang}/administrator/parkineo`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">
          Ir a sesiones
        </Link>
      </div>
      <p className="mb-5 max-w-[44rem] text-[13px] leading-relaxed" style={MONO}>
        Escucha cada MP3 antes de publicarlo. Hasta entonces no sale en{' '}
        <Link href={`/${lang}/parkineo/concurso`}>/{lang}/parkineo/concurso</Link> y no se vota.
        Un tema por productor y fase. Descarga el archivo para mandárselo a quien no entra en el panel.
      </p>

      {contest ? (
        <section className="mb-5 border-4 border-[var(--ink)] bg-[#fffef6] p-4" style={{ boxShadow: '4px 4px 0 var(--ink)' }}>
          <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Fase', value: String(contest.phase), hint: parkineoContestPhaseLabel(contest.phase, true) },
              { label: contest.phase === PARKINEO_CONTEST_LAST_PHASE ? 'Final' : 'Pasan', value: contest.phase === PARKINEO_CONTEST_LAST_PHASE ? '3 ganadores' : String(parkineoContestPhaseMeta(contest.phase).cut), hint: parkineoContestPhaseMeta(contest.phase).nextEs },
              { label: 'Envíos', value: contest.submissions_open ? 'Abiertos' : 'Cerrados', hint: 'Los productores mandan tema' },
              { label: 'Votación', value: contest.voting_open ? 'Abierta' : 'Cerrada', hint: `${inPhase.length} en la fase` },
            ].map((card) => (
              <div key={card.label} className="border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3 py-3">
                <p className="m-0 text-[10px] font-bold uppercase tracking-wider opacity-60" style={MONO}>{card.label}</p>
                <p className="mt-1 mb-0 text-xl font-black leading-none" style={DISPLAY}>{card.value}</p>
                <p className="mt-1 mb-0 text-[11px] opacity-70" style={MONO}>{card.hint}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy === 'contest'}
              onClick={() => void contestAction({ action: 'phase', submissions_open: !contest.submissions_open })}
              className="admin-btn admin-btn--ghost admin-btn--sm"
            >
              {contest.submissions_open ? 'Cerrar envíos' : 'Abrir envíos'}
            </button>
            <button
              type="button"
              disabled={busy === 'contest'}
              onClick={() => void contestAction({ action: 'phase', voting_open: !contest.voting_open })}
              className="admin-btn admin-btn--ghost admin-btn--sm"
            >
              {contest.voting_open ? 'Cerrar votación' : 'Abrir votación'}
            </button>
            {contest.phase < PARKINEO_CONTEST_LAST_PHASE ? (
              <button
                type="button"
                disabled={busy === 'contest'}
                onClick={() => {
                  if (window.confirm(`¿Pasar el corte de la fase ${contest.phase}? Pasan ${parkineoContestPhaseMeta(contest.phase).cut}.`)) {
                    void contestAction({ action: 'advance' })
                  }
                }}
                className="admin-btn admin-btn--yellow admin-btn--sm"
              >
                Pasar el corte
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="mb-5 border-4 border-[var(--ink)] bg-[var(--paper)] p-4" style={{ boxShadow: '4px 4px 0 var(--ink)' }}>
        <h2 className="mt-0 mb-2 text-[18px] leading-none" style={{ ...DISPLAY, fontWeight: 800, textTransform: 'uppercase' }}>
          Votos cualificados · estrellas
        </h2>
        <p className="mt-0 mb-4 text-[13px] leading-relaxed" style={MONO}>
          El público pone de media a cinco estrellas; la columna de usuarios es la media. Estas seis cuentas suman su nota entera. Optimal Breaks, Godino, Jan-B, Dirty Kitchen Rave y Samay Records ya están fichados.
          Frequency Fusion se vincula aquí cuando tenga cuenta en la web, con el email de esa cuenta.
        </p>
        <div className="grid gap-3">
          {PARKINEO_JURY_SEATS.map((item) => {
            const row = jury.find((entry) => entry.seat === item.seat)
            return (
              <form
                key={item.seat}
                className="grid gap-2 sm:grid-cols-[160px_minmax(0,1fr)_auto_auto] sm:items-center"
                onSubmit={(event) => {
                  event.preventDefault()
                  void contestAction({ action: 'jury', seat: item.seat, email: juryEmail[item.seat] || '' })
                }}
              >
                <span className="text-[12px] font-bold uppercase tracking-wider" style={MONO}>
                  {parkineoJurySeatLabel(item.seat, true)}
                </span>
                <input
                  type="email"
                  value={juryEmail[item.seat] || ''}
                  onChange={(event) => setJuryEmail((prev) => ({ ...prev, [item.seat]: event.target.value }))}
                  placeholder="email de la cuenta"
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

      <div className="mb-5 flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`admin-btn admin-btn--sm ${tab === item.id ? 'admin-btn--yellow' : 'admin-btn--ghost'}`}
          >
            {item.label} · {item.count}
          </button>
        ))}
      </div>

      {notice ? <p className="mb-4 border-[3px] border-[var(--ink)] bg-[var(--yellow)] p-3" style={MONO}>{notice}</p> : null}
      {error ? <p className="mb-4 bg-[var(--red)] p-3 text-white" style={MONO}>{error}</p> : null}
      {tracks === null ? <p style={MONO}>Cargando…</p> : null}

      {tab === 'pending' ? (
        <p className="mb-4 text-[13px]" style={MONO}>Escúchalos antes de publicarlos. Publicar los saca en la clasificación.</p>
      ) : null}
      {tab === 'outside' ? (
        <p className="mb-4 text-[13px]" style={MONO}>
          Publicados que no están en esta fase. Si el productor elige uno, mételo aquí. Un tema por cuenta y fase.
        </p>
      ) : null}

      {tracks && visible.length === 0 ? (
        <p style={{ ...MONO, fontSize: '13px' }}>
          {tab === 'pending' ? 'No hay temas en cola.' : tab === 'phase' ? 'Todavía no hay temas publicados en esta fase.' : tab === 'outside' ? 'No hay temas fuera.' : 'No hay temas descartados.'}
        </p>
      ) : null}

      <div className="grid gap-4">
        {visible.map((track) => {
          const eligible = parkineoInContest(track.created_at)
          return (
            <article key={track.id} className="border-4 border-[var(--ink)] bg-[var(--paper)] p-4" style={{ boxShadow: '4px 4px 0 var(--ink)' }}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span
                      className={`border-[2px] border-[var(--ink)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        track.status === 'pending' ? 'bg-[var(--yellow)]' : track.status === 'published' ? 'bg-[var(--ink)] text-white' : 'bg-[var(--paper)]'
                      }`}
                      style={MONO}
                    >
                      {track.status === 'pending' ? 'En cola' : track.status === 'published' ? 'Publicado' : 'Descartado'}
                    </span>
                    <span className="text-[11px] uppercase tracking-wider opacity-70" style={MONO}>
                      {formatTrackLength(track.duration_seconds)}
                      {' · '}
                      {formatParkineoPoints(track.votes || 0)} {track.votes === 1 ? 'punto' : 'puntos'}
                      {` · usu. ${formatParkineoPoints(track.points_users || 0)} (${track.votes_users || 0} ${track.votes_users === 1 ? 'nota' : 'notas'}) · OB ${formatParkineoPoints(track.points_optimal || 0)} · Godino ${formatParkineoPoints(track.points_godino || 0)} · Jan-B ${formatParkineoPoints(track.points_janb || 0)} · Samay ${formatParkineoPoints(track.points_samay || 0)} · Freq. ${formatParkineoPoints(track.points_frequency || 0)} · DKR ${formatParkineoPoints(track.points_dkr || 0)}`}
                      {track.contest_phase ? ` · fase ${track.contest_phase}` : ' · fuera'}
                      {eligible ? '' : ' · anterior al concurso'}
                      {parkineoTrackCycleLabel(track.cycle, true) ? ` · ${parkineoTrackCycleLabel(track.cycle, true)}` : ''}
                      {madridStamp(track.created_at) ? ` · ${madridStamp(track.created_at)}` : ''}
                    </span>
                  </div>
                  <h2 className="mt-0 mb-1 text-[20px] leading-tight" style={{ ...DISPLAY, fontWeight: 800, textTransform: 'uppercase' }}>
                    {track.title}
                  </h2>
                  <p className="m-0 text-[13px] leading-relaxed" style={MONO}>
                    {track.artist_name}
                    <br />
                    {track.account_name || 'Sin nombre'}{track.account_email ? ` · ${track.account_email}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ParkineoTrackPlayButton trackId={track.id} title={track.title} artist={track.artist_name} />
                  <a
                    href={`/api/admin/parkineo/tracks/${track.id}/file`}
                    className="admin-btn admin-btn--ghost admin-btn--sm no-underline"
                  >
                    Descargar archivo
                  </a>
                </div>
              </div>
              <div className="mt-3">
                <Link href={`/${lang}/administrator/users/${track.user_id}`} className="admin-btn admin-btn--ghost admin-btn--sm no-underline">Cuenta</Link>
              </div>
              {track.reject_reason ? <p className="mt-2 mb-0 text-[13px]" style={MONO}>{track.reject_reason}</p> : null}
              {rejecting === track.id ? (
                <label className="mt-3 block text-[11px]" style={MONO}>
                  Nota al descartar (la ve en su cuenta)
                  <input
                    value={reasons[track.id] ?? track.reject_reason ?? ''}
                    onChange={(e) => setReasons((prev) => ({ ...prev, [track.id]: e.target.value }))}
                    maxLength={280}
                    className="mt-1 w-full border-[3px] border-[var(--ink)] bg-[var(--paper)] px-2 py-2"
                    style={{ ...MONO, fontSize: '13px' }}
                  />
                </label>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {tab === 'pending' ? (
                  <button type="button" disabled={busy === track.id} onClick={() => void decide(track.id, 'publish')} className="admin-btn admin-btn--yellow">
                    {eligible ? 'Publicar en la fase' : 'Publicar fuera'}
                  </button>
                ) : null}
                {tab === 'outside' ? (
                  <button type="button" disabled={busy === track.id} onClick={() => void decide(track.id, 'admit')} className="admin-btn admin-btn--yellow">
                    Meter en la fase
                  </button>
                ) : null}
                {tab === 'phase' ? (
                  <button type="button" disabled={busy === track.id} onClick={() => void decide(track.id, 'withdraw')} className="admin-btn admin-btn--ghost">
                    Sacar de la fase
                  </button>
                ) : null}
                {track.status !== 'rejected' ? (
                  rejecting === track.id ? (
                    <>
                      <button type="button" disabled={busy === track.id} onClick={() => void decide(track.id, 'reject')} className="admin-btn">
                        Confirmar descarte
                      </button>
                      <button type="button" onClick={() => setRejecting(null)} className="admin-btn admin-btn--ghost">
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={busy === track.id} onClick={() => setRejecting(track.id)} className="admin-btn admin-btn--ghost">
                      Descartar
                    </button>
                  )
                ) : (
                  <button type="button" disabled={busy === track.id} onClick={() => void decide(track.id, 'publish')} className="admin-btn admin-btn--yellow">
                    Publicar
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
