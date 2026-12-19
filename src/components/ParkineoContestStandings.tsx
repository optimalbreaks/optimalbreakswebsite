'use client'

// ============================================
// OPTIMAL BREAKS — clasificación del concurso de Parkineo
// Vista de liga: posición, tema, votos y línea de corte de la fase.
// El orden llega del servidor (caché 5 min); el voto propio se suma o
// se resta al momento, sin reordenar la tabla.
// ============================================

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'
import { ParkineoTrackPlayButton, parkineoPreviewItem, PARKINEO_QUEUE } from '@/components/ParkineoTracks'
import {
  formatTrackLength,
  parkineoContestLabelsLine,
  parkineoContestPhaseMeta,
  type ParkineoContestState,
  type ParkineoContestTrack,
} from '@/lib/parkineo-tracks'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, textTransform: 'uppercase' } as const
const HEAD = { ...MONO, fontSize: '11px', fontWeight: 700, letterSpacing: '1.5px', textTransform: 'uppercase' } as const

// Pos · play · tema · duración · votos · votar
const ROW_GRID =
  'grid items-center gap-x-3 sm:gap-x-4 grid-cols-[40px_40px_minmax(0,1fr)_auto] sm:grid-cols-[56px_48px_minmax(0,1fr)_64px_minmax(120px,180px)_auto]'

const EMPTY: Set<string> = new Set()

function votesWord(n: number, es: boolean) {
  return n === 1 ? (es ? 'voto' : 'vote') : es ? 'votos' : 'votes'
}

export default function ParkineoContestStandings({
  lang,
  tracks,
  state,
}: {
  lang: string
  tracks: ParkineoContestTrack[]
  state: ParkineoContestState
}) {
  const es = lang === 'es'
  const { user } = useAuth()
  const cut = parkineoContestPhaseMeta(state.phase).cut
  const votingOpen = state.voting_open
  const labelsLine = parkineoContestLabelsLine(es)

  // Votos de la cuenta al cargar (ya están dentro del recuento del servidor) y ahora.
  // Se guardan con la cuenta que los leyó: al salir, la tabla deja de marcarlos.
  const [owner, setOwner] = useState<string | null>(null)
  const [initialRaw, setInitial] = useState<Set<string>>(EMPTY)
  const [markedRaw, setMarked] = useState<Set<string>>(EMPTY)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [voteError, setVoteError] = useState<string | null>(null)
  const [ownIds, setOwnIds] = useState<Set<string>>(EMPTY)
  const userId = user?.id ?? null
  const mine = userId !== null && owner === userId
  const initial = mine ? initialRaw : EMPTY
  const marked = mine ? markedRaw : EMPTY

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    void fetch('/api/parkineo/tracks')
      .then((r) => r.json())
      .then((json: { votes?: string[]; data?: { id: string }[] }) => {
        if (cancelled) return
        const set = new Set(json.votes || [])
        setOwner(userId)
        setInitial(set)
        setMarked(new Set(set))
        setOwnIds(new Set((json.data || []).map((row) => row.id)))
      })
      .catch(() => {
        if (cancelled) return
        setOwner(userId)
        setInitial(EMPTY)
        setMarked(EMPTY)
        setOwnIds(EMPTY)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const queue = useMemo(
    () => tracks.map((track) => parkineoPreviewItem(
      { id: track.id, title: track.title, artist: track.artist_name, slug: track.slug },
      lang,
      true,
    )),
    [tracks, lang],
  )

  const liveVotes = (track: ParkineoContestTrack) =>
    Math.max(0, track.votes + (marked.has(track.id) ? 1 : 0) - (initial.has(track.id) ? 1 : 0))

  // Posición compartida en empate, como en una liga: 1, 2, 2, 4…
  const positions = useMemo(() => {
    const out: Record<string, number> = {}
    for (const track of tracks) out[track.id] = 1 + tracks.filter((other) => other.votes > track.votes).length
    return out
  }, [tracks])
  const tied = (track: ParkineoContestTrack) =>
    tracks.some((other) => other.id !== track.id && other.votes === track.votes)

  const totalVotes = tracks.reduce((sum, track) => sum + liveVotes(track), 0)
  const maxVotes = Math.max(1, ...tracks.map(liveVotes))
  const allIn = tracks.length > 0 && tracks.length <= cut

  const toggleVote = async (id: string) => {
    if (!user || !mine || busyId || ownIds.has(id)) return
    const was = marked.has(id)
    setBusyId(id)
    setVoteError(null)
    setMarked((prev) => {
      const next = new Set(prev)
      if (was) next.delete(id)
      else next.add(id)
      return next
    })
    try {
      const res = await fetch('/api/parkineo/tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'vote', id }),
      })
      const json = await res.json().catch(() => ({} as { code?: string }))
      if (!res.ok) throw new Error(json.code === 'self_vote' ? 'self_vote' : String(res.status))
    } catch (err) {
      setMarked((prev) => {
        const next = new Set(prev)
        if (was) next.add(id)
        else next.delete(id)
        return next
      })
      setVoteError(
        err instanceof Error && err.message === 'self_vote'
          ? (es ? 'No puedes votar tu propio tema.' : 'You cannot vote for your own track.')
          : (es ? 'No se ha podido guardar el voto. Prueba otra vez.' : 'The vote could not be saved. Try again.'),
      )
    } finally {
      setBusyId(null)
    }
  }

  const loginHref = `/${lang}/login?next=${encodeURIComponent(`/${lang}/parkineo/concurso`)}`

  const stats = [
    { label: es ? 'Temas' : 'Tracks', value: tracks.length },
    { label: es ? 'Votos' : 'Votes', value: totalVotes },
    { label: state.phase === 5 ? (es ? 'Final' : 'Final') : es ? 'Pasan' : 'Go through', value: state.phase === 5 ? (es ? '1º y 2º' : '1st and 2nd') : cut },
  ]

  return (
    <section id="temas" className="scroll-mt-24 px-4 sm:px-6 py-12 sm:py-16 border-b-[5px] border-[var(--ink)]">
      <div className="mx-auto max-w-[1280px]">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(26px, 4vw, 44px)', lineHeight: 1, letterSpacing: '-1px' }}>
              {es ? 'Clasificación' : 'Standings'}
            </h2>
            <p className="mt-3 mb-0 max-w-[620px]" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
              {votingOpen
                ? es
                  ? `Escucha, vota con tu cuenta y mira quién va delante. Nadie vota su propio tema. Al cerrar la fase pasan los ${cut} primeros.`
                  : `Listen, vote with your account and see who is ahead. Nobody votes for their own track. When the phase closes, the top ${cut} go through.`
                : es
                  ? 'La votación de esta fase está cerrada. La tabla queda como terminó.'
                  : 'Voting for this phase is closed. The table stays as it finished.'}
            </p>
          </div>
          <dl className="m-0 grid grid-cols-3 border-[3px] border-[var(--ink)] bg-[var(--paper)] shadow-[4px_4px_0_var(--ink)]">
            {stats.map((stat, index) => (
              <div key={stat.label} className={`px-4 py-2 text-center ${index > 0 ? 'border-l-[3px] border-[var(--ink)]' : ''}`}>
                <dt style={HEAD}>{stat.label}</dt>
                <dd className="m-0" style={{ ...DISPLAY, fontSize: '24px', lineHeight: 1.1 }}>{stat.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {voteError ? (
          <p role="alert" className="mt-6 mb-0 p-3 bg-[var(--red)] text-white" style={{ ...MONO, fontSize: '13px' }}>
            {voteError}
          </p>
        ) : null}

        {tracks.length === 0 ? (
          <div className="mt-8 border-4 border-dashed border-[var(--ink)] bg-[var(--paper)] p-6 sm:p-8 max-w-[640px]">
            <p className="m-0" style={{ ...DISPLAY, fontSize: '20px', lineHeight: 1.15 }}>
              {es ? 'La tabla está vacía' : 'The table is empty'}
            </p>
            <p className="mt-3 mb-0" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
              {es ? 'Todavía no hay temas publicados en esta fase. El primero puede ser el tuyo.' : 'No tracks are published in this phase yet. The first one can be yours.'}
            </p>
            <Link href={`/${lang}/parkineo#tema`} className="mt-4 inline-block text-[var(--red)]" style={{ ...MONO, fontWeight: 700 }}>
              {es ? 'Mandar un tema →' : 'Send a track →'}
            </Link>
          </div>
        ) : (
          <div className="mt-8 border-4 border-[var(--ink)] bg-[var(--paper)] shadow-[8px_8px_0_var(--ink)]">
            <div className={`${ROW_GRID} bg-[var(--ink)] text-[var(--paper)] px-3 sm:px-4 py-2`} aria-hidden="true">
              <span style={HEAD}>{es ? 'Pos' : 'Pos'}</span>
              <span />
              <span style={HEAD}>{es ? 'Tema · productor' : 'Track · producer'}</span>
              <span className="hidden sm:block text-right" style={HEAD}>{es ? 'Dur.' : 'Len.'}</span>
              <span className="hidden sm:block" style={HEAD}>{es ? 'Votos' : 'Votes'}</span>
              <span className="text-right" style={HEAD}>
                <span className="sm:hidden">{es ? 'Votos' : 'Votes'}</span>
                <span className="hidden sm:inline">{es ? 'Voto' : 'Vote'}</span>
              </span>
            </div>
            <ol className="m-0 p-0 list-none">
              {tracks.map((track, index) => {
                const pos = positions[track.id] || track.rank
                const inZone = index < cut
                const leader = pos === 1 && liveVotes(track) > 0
                const votes = liveVotes(track)
                const on = marked.has(track.id)
                const own = ownIds.has(track.id)
                const showCutLine = index === cut - 1 && tracks.length > cut
                return (
                  <li key={track.id} id={`tema-${track.slug}`} className="scroll-mt-24">
                    <div
                      className={`${ROW_GRID} px-3 sm:px-4 py-2.5 border-t-[2px] border-[var(--ink)] ${index === 0 ? 'border-t-0' : ''} ${leader ? 'bg-[var(--yellow)]' : ''}`}
                    >
                      <span
                        className={`flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center border-[3px] border-[var(--ink)] ${
                          inZone ? 'bg-[var(--acid)]' : 'bg-[var(--paper-dark)]'
                        }`}
                        style={{ ...DISPLAY, fontSize: pos >= 100 ? '14px' : '18px' }}
                        aria-label={es ? `Posición ${pos}${tied(track) ? ', empatado' : ''}` : `Position ${pos}${tied(track) ? ', tied' : ''}`}
                      >
                        {pos}
                        {tied(track) ? <span style={{ fontSize: '11px' }}>=</span> : null}
                      </span>
                      <ParkineoTrackPlayButton
                        trackId={track.id}
                        title={track.title}
                        artist={track.artist_name}
                        queue={queue}
                        groupKey={PARKINEO_QUEUE}
                      />
                      <div className="min-w-0">
                        <p className="m-0 line-clamp-2 break-words sm:truncate" style={{ ...DISPLAY, fontSize: 'clamp(13px, 1.6vw, 17px)', lineHeight: 1.2 }}>
                          {track.title}
                        </p>
                        <p className="mt-1 mb-0 truncate" style={{ ...MONO, fontSize: '13px' }}>
                          {track.artist_name}
                        </p>
                      </div>
                      <span className="hidden sm:block text-right" style={{ ...MONO, fontSize: '13px' }}>
                        {formatTrackLength(track.duration_seconds)}
                      </span>
                      <div className="hidden sm:flex items-center gap-2">
                        <span className="w-9 text-right" style={{ ...DISPLAY, fontSize: '16px' }}>{votes}</span>
                        <span className="relative h-3 flex-1 border-2 border-[var(--ink)] bg-[var(--paper)]" aria-hidden="true">
                          <span
                            className="absolute inset-y-0 left-0 bg-[var(--red)] transition-[width] duration-300"
                            style={{ width: `${Math.round((votes / maxVotes) * 100)}%` }}
                          />
                        </span>
                      </div>
                      <div className="justify-self-end">
                        {user && own ? (
                          <span
                            className="inline-block border-[3px] border-[var(--ink)] bg-[var(--paper-dark)] px-3 py-2 whitespace-nowrap"
                            style={{ ...MONO, fontWeight: 700, fontSize: '13px' }}
                          >
                            {es ? 'Tu tema' : 'Your track'}
                          </span>
                        ) : user ? (
                          <button
                            type="button"
                            onClick={() => void toggleVote(track.id)}
                            disabled={!votingOpen || busyId === track.id || !mine}
                            aria-pressed={on}
                            aria-label={`${on ? (es ? `Quitar voto a ${track.title}` : `Remove vote for ${track.title}`) : es ? `Votar ${track.title}` : `Vote for ${track.title}`} (${votes} ${votesWord(votes, es)})`}
                            className={`border-[3px] border-[var(--ink)] px-3 py-2 cursor-pointer whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60 ${
                              on ? 'bg-[var(--red)] text-white' : 'bg-[var(--paper)] hover:bg-[var(--yellow)]'
                            }`}
                            style={{ ...MONO, fontWeight: 700, fontSize: '13px' }}
                          >
                            {on ? '♥' : '♡'}
                            <span className="sm:hidden"> {votes}</span>
                            <span className="hidden md:inline">{on ? (es ? ' Votado' : ' Voted') : es ? ' Votar' : ' Vote'}</span>
                          </button>
                        ) : votingOpen ? (
                          <Link
                            href={loginHref}
                            className="inline-block border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3 py-2 text-[var(--ink)] no-underline whitespace-nowrap hover:bg-[var(--yellow)]"
                            style={{ ...MONO, fontWeight: 700, fontSize: '13px' }}
                            aria-label={`${es ? `Entra para votar ${track.title}` : `Sign in to vote for ${track.title}`} (${votes} ${votesWord(votes, es)})`}
                          >
                            ♡<span className="sm:hidden"> {votes}</span>
                            <span className="hidden md:inline">{es ? ' Votar' : ' Vote'}</span>
                          </Link>
                        ) : null}
                      </div>
                    </div>
                    {showCutLine ? (
                      <div
                        className="flex items-center gap-3 px-3 sm:px-4 py-1 bg-[var(--red)] text-white"
                        role="separator"
                        aria-label={es ? `Línea de corte: pasan ${cut}` : `Cut line: ${cut} go through`}
                      >
                        <span style={{ ...MONO, fontSize: '11px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase' }}>
                          {es ? `▲ Línea de corte · pasan ${cut}` : `▲ Cut line · ${cut} go through`}
                        </span>
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ol>
          </div>
        )}

        {tracks.length > 0 ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start" style={{ ...MONO, fontSize: '13px', lineHeight: 1.6 }}>
            <ul className="m-0 p-0 list-none flex flex-wrap gap-x-5 gap-y-2">
              <li className="flex items-center gap-2">
                <span className="inline-block h-4 w-4 border-2 border-[var(--ink)] bg-[var(--acid)]" aria-hidden="true" />
                {es ? `Dentro del corte (${cut})` : `Inside the cut (${cut})`}
              </li>
              <li className="flex items-center gap-2">
                <span className="inline-block h-4 w-4 border-2 border-[var(--ink)] bg-[var(--yellow)]" aria-hidden="true" />
                {es ? 'Va primero' : 'Leading'}
              </li>
              <li className="flex items-center gap-2">
                <span aria-hidden="true" style={{ fontWeight: 700 }}>=</span>
                {es ? 'Empate a votos' : 'Tied on votes'}
              </li>
            </ul>
            <p className="m-0 sm:text-right">
              {allIn
                ? es
                  ? `Ahora mismo hay ${tracks.length} ${tracks.length === 1 ? 'tema' : 'temas'} y caben ${cut}: todos están dentro del corte. `
                  : `There ${tracks.length === 1 ? 'is' : 'are'} ${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'} right now and ${cut} fit: all are inside the cut. `
                : ''}
              {es
                ? `La tabla es el voto del público y se actualiza cada pocos minutos. En el corte también opinan los sellos y Optimal Breaks. Quedan dos: ${labelsLine}.`
                : `The table is the public vote and refreshes every few minutes. The labels and Optimal Breaks also have a say in the cut. Two remain: ${labelsLine}.`}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  )
}
