'use client'

// ============================================
// OPTIMAL BREAKS — clasificación del concurso de Parkineo
// Liga de la fase: puntos de usuarios, jurado (5) y total.
// El orden llega del servidor (caché 5 min); el voto propio se suma o
// se resta al momento, sin reordenar la tabla.
// ============================================

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'
import { ParkineoTrackPlayButton, parkineoPreviewItem, PARKINEO_QUEUE } from '@/components/ParkineoTracks'
import {
  PARKINEO_JURY_SEATS,
  PARKINEO_JURY_WEIGHT,
  parkineoContestLabelsLine,
  parkineoContestPhaseMeta,
  parkineoJurySeatLabel,
  type ParkineoContestPoints,
  type ParkineoContestState,
  type ParkineoContestTrack,
  type ParkineoJurySeat,
} from '@/lib/parkineo-tracks'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, textTransform: 'uppercase' } as const
const HEAD = { ...MONO, fontSize: '10px', fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase' } as const

// Pos · play · tema · usuarios · Optimal · Godino · Samay · Frequency · total · votar
const ROW_GRID =
  'grid gap-x-2 sm:gap-x-3 grid-cols-[40px_40px_minmax(0,1fr)_auto] xl:grid-cols-[52px_48px_minmax(160px,1fr)_84px_84px_84px_84px_84px_72px_96px]'

function UsersMark() {
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10 border-2 border-[var(--paper)] bg-[var(--ink)]" aria-hidden="true">
      <circle cx="15" cy="14" r="5" fill="var(--paper)" />
      <circle cx="26" cy="15" r="4" fill="var(--yellow)" />
      <path d="M6 31c1.2-6 5.2-9 9-9s7.8 3 9 9" fill="var(--paper)" />
      <path d="M20 31c.8-4.4 3.6-7 7-7s6.2 2.6 7 7" fill="var(--yellow)" />
    </svg>
  )
}

function ScoreHead({
  label,
  src,
  round,
}: {
  label: string
  src?: string
  round?: boolean
}) {
  return (
    <span className="hidden xl:flex flex-col items-center justify-end gap-1.5 py-1">
      {src ? (
        <Image
          src={src}
          alt=""
          width={40}
          height={40}
          className={`h-10 w-10 border-2 border-[var(--paper)] object-cover ${round ? 'rounded-full object-top' : 'bg-[var(--paper)]'}`}
        />
      ) : (
        <UsersMark />
      )}
      <span className="text-center leading-tight" style={HEAD}>{label}</span>
    </span>
  )
}

const EMPTY: Set<string> = new Set()

function pointsWord(n: number, es: boolean) {
  return n === 1 ? (es ? 'punto' : 'point') : es ? 'puntos' : 'points'
}

function livePoints(
  track: ParkineoContestTrack,
  marked: boolean,
  initial: boolean,
  seat: ParkineoJurySeat | null,
  weight: number,
): ParkineoContestPoints {
  const delta = (marked ? weight : 0) - (initial ? weight : 0)
  const next = {
    points_users: track.points_users + (seat ? 0 : delta),
    points_optimal: track.points_optimal + (seat === 'optimal' ? delta : 0),
    points_godino: track.points_godino + (seat === 'godino' ? delta : 0),
    points_samay: track.points_samay + (seat === 'samay' ? delta : 0),
    points_frequency: track.points_frequency + (seat === 'frequency' ? delta : 0),
    votes: 0,
  }
  next.votes = Math.max(0, next.points_users + next.points_optimal + next.points_godino + next.points_samay + next.points_frequency)
  next.points_users = Math.max(0, next.points_users)
  next.points_optimal = Math.max(0, next.points_optimal)
  next.points_godino = Math.max(0, next.points_godino)
  next.points_samay = Math.max(0, next.points_samay)
  next.points_frequency = Math.max(0, next.points_frequency)
  return next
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

  const [owner, setOwner] = useState<string | null>(null)
  const [initialRaw, setInitial] = useState<Set<string>>(EMPTY)
  const [markedRaw, setMarked] = useState<Set<string>>(EMPTY)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [voteError, setVoteError] = useState<string | null>(null)
  const [ownIds, setOwnIds] = useState<Set<string>>(EMPTY)
  const [voteWeight, setVoteWeight] = useState(1)
  const [voteSeat, setVoteSeat] = useState<ParkineoJurySeat | null>(null)
  const userId = user?.id ?? null
  const mine = userId !== null && owner === userId
  const initial = mine ? initialRaw : EMPTY
  const marked = mine ? markedRaw : EMPTY
  const weight = mine ? voteWeight : 1
  const seat = mine ? voteSeat : null

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    void fetch('/api/parkineo/tracks')
      .then((r) => r.json())
      .then((json: { votes?: string[]; data?: { id: string }[]; voteWeight?: number; voteSeat?: ParkineoJurySeat | null }) => {
        if (cancelled) return
        const set = new Set(json.votes || [])
        setOwner(userId)
        setInitial(set)
        setMarked(new Set(set))
        setOwnIds(new Set((json.data || []).map((row) => row.id)))
        setVoteWeight(json.voteWeight === PARKINEO_JURY_WEIGHT ? PARKINEO_JURY_WEIGHT : 1)
        setVoteSeat(json.voteSeat || null)
      })
      .catch(() => {
        if (cancelled) return
        setOwner(userId)
        setInitial(EMPTY)
        setMarked(EMPTY)
        setOwnIds(EMPTY)
        setVoteWeight(1)
        setVoteSeat(null)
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

  const liveOf = (track: ParkineoContestTrack) =>
    livePoints(track, marked.has(track.id), initial.has(track.id), seat, weight)

  const positions = useMemo(() => {
    const out: Record<string, number> = {}
    for (const track of tracks) out[track.id] = 1 + tracks.filter((other) => other.votes > track.votes).length
    return out
  }, [tracks])
  const tied = (track: ParkineoContestTrack) =>
    tracks.some((other) => other.id !== track.id && other.votes === track.votes)

  const totalPoints = tracks.reduce((sum, track) => sum + liveOf(track).votes, 0)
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
    { label: es ? 'Puntos' : 'Points', value: totalPoints },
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
            <p className="mt-3 mb-0 max-w-[680px]" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
              {votingOpen
                ? es
                  ? `Escucha y vota con tu cuenta. Un voto normal vale 1 punto. Optimal Breaks, Godino, Samay Records y Frequency Fusion valen 5. Nadie vota su propio tema. Al cerrar la fase pasan los ${cut} primeros.`
                  : `Listen and vote with your account. A normal vote is 1 point. Optimal Breaks, Godino, Samay Records and Frequency Fusion are worth 5. Nobody votes for their own track. When the phase closes, the top ${cut} go through.`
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
          <div className="mt-8 overflow-x-auto border-4 border-[var(--ink)] bg-[var(--paper)] shadow-[8px_8px_0_var(--ink)]">
            <div className={`${ROW_GRID} items-end bg-[var(--ink)] text-[var(--paper)] px-3 sm:px-4 py-3`}>
              <span style={HEAD}>{es ? 'Pos' : 'Pos'}</span>
              <span />
              <span style={HEAD}>{es ? 'Tema · productor' : 'Track · producer'}</span>
              <ScoreHead label={es ? 'Usuarios' : 'Users'} />
              {PARKINEO_JURY_SEATS.map((item) => (
                <ScoreHead
                  key={item.seat}
                  label={parkineoJurySeatLabel(item.seat, es, true)}
                  src={item.logo}
                  round={item.round}
                />
              ))}
              <span className="hidden xl:block text-center" style={HEAD}>{es ? 'Total' : 'Total'}</span>
              <span className="text-right" style={HEAD}>
                <span className="xl:hidden">{es ? 'Pts' : 'Pts'}</span>
                <span className="hidden xl:inline">{es ? 'Voto' : 'Vote'}</span>
              </span>
            </div>
            <ol className="m-0 p-0 list-none">
              {tracks.map((track, index) => {
                const pos = positions[track.id] || track.rank
                const inZone = index < cut
                const live = liveOf(track)
                const leader = pos === 1 && live.votes > 0
                const on = marked.has(track.id)
                const own = ownIds.has(track.id)
                const showCutLine = index === cut - 1 && tracks.length > cut
                return (
                  <li key={track.id} id={`tema-${track.slug}`} className="scroll-mt-24">
                    <div
                      className={`${ROW_GRID} items-center px-3 sm:px-4 py-2.5 border-t-[2px] border-[var(--ink)] ${index === 0 ? 'border-t-0' : ''} ${leader ? 'bg-[var(--yellow)]' : ''}`}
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
                        <p className="mt-1 mb-0 xl:hidden" style={{ ...MONO, fontSize: '11px', lineHeight: 1.4 }}>
                          {es ? 'Usu.' : 'Users'} {live.points_users}
                          {' · '}
                          {PARKINEO_JURY_SEATS.map((item) => `${parkineoJurySeatLabel(item.seat, es, true)} ${live[`points_${item.seat}`]}`).join(' · ')}
                        </p>
                      </div>
                      <span className="hidden xl:block text-center" style={{ ...DISPLAY, fontSize: '18px' }}>{live.points_users}</span>
                      {PARKINEO_JURY_SEATS.map((item) => (
                        <span key={item.seat} className="hidden xl:block text-center" style={{ ...DISPLAY, fontSize: '18px' }}>
                          {live[`points_${item.seat}`]}
                        </span>
                      ))}
                      <span className="hidden xl:block text-center" style={{ ...DISPLAY, fontSize: '20px' }}>{live.votes}</span>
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
                            aria-label={`${on ? (es ? `Quitar voto a ${track.title}` : `Remove vote for ${track.title}`) : es ? `Votar ${track.title}` : `Vote for ${track.title}`} (${live.votes} ${pointsWord(live.votes, es)})`}
                            className={`border-[3px] border-[var(--ink)] px-3 py-2 cursor-pointer whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60 ${
                              on ? 'bg-[var(--red)] text-white' : 'bg-[var(--paper)] hover:bg-[var(--yellow)]'
                            }`}
                            style={{ ...MONO, fontWeight: 700, fontSize: '13px' }}
                          >
                            {on ? '♥' : '♡'}
                            <span className="xl:hidden"> {live.votes}</span>
                            <span className="hidden xl:inline">{on ? (es ? ' Votado' : ' Voted') : es ? ' Votar' : ' Vote'}</span>
                          </button>
                        ) : votingOpen ? (
                          <Link
                            href={loginHref}
                            className="inline-block border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3 py-2 text-[var(--ink)] no-underline whitespace-nowrap hover:bg-[var(--yellow)]"
                            style={{ ...MONO, fontWeight: 700, fontSize: '13px' }}
                            aria-label={`${es ? `Entra para votar ${track.title}` : `Sign in to vote for ${track.title}`} (${live.votes} ${pointsWord(live.votes, es)})`}
                          >
                            ♡<span className="xl:hidden"> {live.votes}</span>
                            <span className="hidden xl:inline">{es ? ' Votar' : ' Vote'}</span>
                          </Link>
                        ) : (
                          <span className="xl:hidden" style={{ ...DISPLAY, fontSize: '16px' }}>{live.votes}</span>
                        )}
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
                {es ? 'Empate a puntos' : 'Tied on points'}
              </li>
            </ul>
            <p className="m-0 sm:text-right">
              {allIn
                ? es
                  ? `Ahora mismo hay ${tracks.length} ${tracks.length === 1 ? 'tema' : 'temas'} y caben ${cut}: todos están dentro del corte. `
                  : `There ${tracks.length === 1 ? 'is' : 'are'} ${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'} right now and ${cut} fit: all are inside the cut. `
                : ''}
              {es
                ? `La tabla suma los puntos de cada fase y se actualiza cada pocos minutos. Si hay empate a total, pasa quien tenga más puntos del público. Quedan dos: ${labelsLine}.`
                : `The table adds the points of each phase and refreshes every few minutes. If the total is tied, the track with more public points goes through. Two remain: ${labelsLine}.`}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  )
}
