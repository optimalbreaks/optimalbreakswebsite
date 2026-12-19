'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ParkineoTrackPlayButton } from '@/components/ParkineoTracks'
import {
  formatTrackLength,
  parkineoInContest,
  parkineoContestPhaseLabel,
  parkineoContestPhaseMeta,
  parkineoTrackCycleLabel,
  type ParkineoContestState,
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
  account_name: string | null
  account_email: string | null
}

const MONO = { fontFamily: "'Courier Prime', monospace" } as const

export default function ContestAdminPage() {
  const params = useParams<{ lang: string }>()
  const lang = params.lang || 'es'
  const [tracks, setTracks] = useState<TrackRow[] | null>(null)
  const [contest, setContest] = useState<ParkineoContestState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)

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
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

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
      if (action === 'publish') setNotice('Publicado. Si es de este concurso, entra en la fase y se puede votar.')
      if (action === 'admit') setNotice('Metido en la fase. Ya sale en la clasificación.')
      if (action === 'withdraw') setNotice('Fuera de la fase. El archivo sigue publicado, pero no compite.')
      await load()
    } finally {
      setBusy(null)
    }
  }

  const pending = (tracks || []).filter((row) => row.status === 'pending')
  const inPhase = (tracks || []).filter((row) => row.status === 'published' && row.contest_phase === contest?.phase)
  const outside = (tracks || []).filter((row) => row.status === 'published' && row.contest_phase !== contest?.phase)
  const rejected = (tracks || []).filter((row) => row.status === 'rejected')

  const card = (track: TrackRow, mode: 'pending' | 'phase' | 'outside' | 'rejected') => {
    const eligible = parkineoInContest(track.created_at)
    return (
      <article key={track.id} className="border-4 border-[var(--ink)] bg-[var(--paper)] p-4">
        <p className="m-0" style={{ ...MONO, fontSize: '11px', letterSpacing: '1px' }}>
          {track.status === 'pending' ? 'EN COLA' : track.status === 'published' ? 'PUBLICADO' : 'DESCARTADO'}
          {' · '}
          {formatTrackLength(track.duration_seconds)}
          {' · '}
          {track.votes} {track.votes === 1 ? 'voto' : 'votos'}
          {track.contest_phase ? ` · fase ${track.contest_phase}` : ' · fuera del concurso'}
          {eligible ? '' : ' · anterior al concurso'}
          {parkineoTrackCycleLabel(track.cycle, true) ? ` · ${parkineoTrackCycleLabel(track.cycle, true)}` : ''}
        </p>
        <h3 className="mt-1 mb-1" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 800, fontSize: '18px', textTransform: 'uppercase' }}>
          {track.title}
        </h3>
        <p className="m-0" style={{ ...MONO, fontSize: '13px', lineHeight: 1.5 }}>
          {track.artist_name}
          <br />
          {track.account_name || 'Sin nombre'}{track.account_email ? ` · ${track.account_email}` : ''}
          {' · '}
          <Link href={`/${lang}/administrator/users/${track.user_id}`}>Cuenta</Link>
        </p>
        <div className="mt-3">
          <ParkineoTrackPlayButton trackId={track.id} title={track.title} artist={track.artist_name} />
        </div>
        {track.reject_reason ? (
          <p className="mt-2 mb-0" style={{ ...MONO, fontSize: '13px' }}>{track.reject_reason}</p>
        ) : null}
        {mode !== 'rejected' ? (
          <label className="block mt-3" style={{ ...MONO, fontSize: '11px' }}>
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
          {mode === 'pending' ? (
            <button
              type="button"
              disabled={busy === track.id}
              onClick={() => void decide(track.id, 'publish')}
              className="border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-3 py-2 cursor-pointer"
              style={{ ...MONO, fontWeight: 700 }}
            >
              {eligible ? 'Publicar en la fase' : 'Publicar fuera del concurso'}
            </button>
          ) : null}
          {mode === 'outside' ? (
            <button
              type="button"
              disabled={busy === track.id}
              onClick={() => void decide(track.id, 'admit')}
              className="border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-3 py-2 cursor-pointer"
              style={{ ...MONO, fontWeight: 700 }}
            >
              Meter en la fase
            </button>
          ) : null}
          {mode === 'phase' ? (
            <button
              type="button"
              disabled={busy === track.id}
              onClick={() => void decide(track.id, 'withdraw')}
              className="border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3 py-2 cursor-pointer"
              style={{ ...MONO, fontWeight: 700 }}
            >
              Sacar de la fase
            </button>
          ) : null}
          {track.status !== 'rejected' ? (
            <button
              type="button"
              disabled={busy === track.id}
              onClick={() => void decide(track.id, 'reject')}
              className="border-[3px] border-[var(--ink)] bg-[var(--red)] px-3 py-2 text-white cursor-pointer"
              style={{ ...MONO, fontWeight: 700 }}
            >
              Descartar
            </button>
          ) : null}
        </div>
      </article>
    )
  }

  return (
    <div>
      <h1 style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '32px', textTransform: 'uppercase', marginTop: 0 }}>
        Concurso
      </h1>
      <p style={{ ...MONO, fontSize: '13px', lineHeight: 1.6 }}>
        Aquí se escuchan los MP3 del concurso de productores amateurs. Hasta que no se publican, no salen en{' '}
        <Link href={`/${lang}/parkineo/concurso`}>/{lang}/parkineo/concurso</Link> y no se pueden votar.
        Un tema por productor y fase. Los mandados antes del 17 dic 2026 no entran solos en la fase 1: si el productor elige uno, se mete desde «Fuera del concurso».
        Las sesiones de Parkineo siguen en <Link href={`/${lang}/administrator/parkineo`}>Parkineo</Link>.
      </p>
      {notice ? <p className="p-3 bg-[var(--yellow)] border-[3px] border-[var(--ink)]" style={MONO}>{notice}</p> : null}
      {error ? <p className="p-3 bg-[var(--red)] text-white" style={MONO}>{error}</p> : null}

      {contest ? (
        <section className="mb-8 border-4 border-[var(--ink)] bg-[var(--paper)] p-4">
          <p className="mt-0 mb-3" style={{ ...MONO, fontSize: '13px', lineHeight: 1.6 }}>
            Fase {contest.phase} · {parkineoContestPhaseLabel(contest.phase, true)}.
            {' '}
            {parkineoContestPhaseMeta(contest.phase).nextEs}.
            {' '}
            Envíos {contest.submissions_open ? 'abiertos' : 'cerrados'}.
            {' '}
            Votación {contest.voting_open ? 'abierta' : 'cerrada'}.
            {' '}
            {pending.length} en cola. {inPhase.length} en la fase.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy === 'contest'}
              onClick={() => void contestAction({ action: 'phase', submissions_open: !contest.submissions_open })}
              className="border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3 py-2 cursor-pointer"
              style={{ ...MONO, fontWeight: 700 }}
            >
              {contest.submissions_open ? 'Cerrar envíos' : 'Abrir envíos'}
            </button>
            <button
              type="button"
              disabled={busy === 'contest'}
              onClick={() => void contestAction({ action: 'phase', voting_open: !contest.voting_open })}
              className="border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3 py-2 cursor-pointer"
              style={{ ...MONO, fontWeight: 700 }}
            >
              {contest.voting_open ? 'Cerrar votación' : 'Abrir votación'}
            </button>
            {contest.phase < 4 ? (
              <button
                type="button"
                disabled={busy === 'contest'}
                onClick={() => {
                  if (window.confirm(`¿Pasar el corte de la fase ${contest.phase}? Pasan ${parkineoContestPhaseMeta(contest.phase).cut}.`)) {
                    void contestAction({ action: 'advance' })
                  }
                }}
                className="border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-3 py-2 cursor-pointer"
                style={{ ...MONO, fontWeight: 700 }}
              >
                Pasar el corte
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {tracks === null ? <p style={MONO}>Cargando…</p> : null}

      <h2 className="mt-8" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '22px', textTransform: 'uppercase' }}>
        Cola
      </h2>
      <p style={{ ...MONO, fontSize: '13px', lineHeight: 1.6 }}>
        Escúchalos antes de publicarlos. Publicar los saca en la clasificación.
      </p>
      {pending.length === 0 ? <p style={{ ...MONO, fontSize: '13px' }}>No hay temas en cola.</p> : <div className="grid gap-4">{pending.map((track) => card(track, 'pending'))}</div>}

      <h2 className="mt-10" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '22px', textTransform: 'uppercase' }}>
        En la fase
      </h2>
      {inPhase.length === 0 ? <p style={{ ...MONO, fontSize: '13px' }}>Todavía no hay temas publicados en esta fase.</p> : <div className="grid gap-4">{inPhase.map((track) => card(track, 'phase'))}</div>}

      <h2 className="mt-10" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '22px', textTransform: 'uppercase' }}>
        Fuera del concurso
      </h2>
      <p style={{ ...MONO, fontSize: '13px', lineHeight: 1.6 }}>
        Publicados que no están en esta fase. Si el productor elige uno, se mete desde aquí. Un tema por cuenta y fase.
      </p>
      {outside.length === 0 ? <p style={{ ...MONO, fontSize: '13px' }}>No hay temas fuera.</p> : <div className="grid gap-4">{outside.map((track) => card(track, 'outside'))}</div>}

      {rejected.length > 0 ? (
        <>
          <h2 className="mt-10" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '22px', textTransform: 'uppercase' }}>
            Descartados
          </h2>
          <div className="grid gap-4">{rejected.map((track) => card(track, 'rejected'))}</div>
        </>
      ) : null}
    </div>
  )
}
