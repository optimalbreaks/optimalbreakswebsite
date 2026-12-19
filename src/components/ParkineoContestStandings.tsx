'use client'

// ============================================
// OPTIMAL BREAKS — clasificación del concurso de Parkineo
// Liga de la fase: media de estrellas del público, nota entera del jurado y total.
// El orden llega del servidor (caché 5 min); la nota propia se suma al momento,
// sin reordenar la tabla.
// ============================================

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'
import { ParkineoTrackPlayButton, parkineoPreviewItem, PARKINEO_QUEUE } from '@/components/ParkineoTracks'
import {
  PARKINEO_JURY_SEATS,
  formatParkineoPoints,
  parkineoContestLabelsLine,
  parkineoContestPhaseMeta,
  parkineoContestTotal,
  parkineoJurySeatLabel,
  roundParkineoPoints,
  type ParkineoContestPoints,
  type ParkineoContestState,
  type ParkineoContestTrack,
  type ParkineoJurySeat,
} from '@/lib/parkineo-tracks'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, textTransform: 'uppercase' } as const
const HEAD = { ...MONO, fontSize: '10px', fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase' } as const

// Pos · play · tema · usuarios · Optimal · Godino · Samay · Frequency · total · puntuación
const ROW_GRID =
  'grid gap-x-1 sm:gap-x-2 xl:gap-x-3 grid-cols-[32px_32px_minmax(108px,1fr)_40px_40px_40px_40px_40px_48px_128px] sm:grid-cols-[40px_40px_minmax(140px,1fr)_56px_56px_56px_56px_56px_56px_156px] xl:grid-cols-[52px_48px_minmax(160px,1fr)_84px_84px_84px_84px_84px_72px_176px]'

const STAR_PATH =
  'M12 1.6 14.7 8.4 22.2 9.1 16.5 14.1 18.2 21.4 12 17.6 5.8 21.4 7.5 14.1 1.8 9.1 9.3 8.4 Z'

const TOTAL_SHADE = {
  background: 'linear-gradient(180deg, rgba(214,40,40,0.42) 0%, rgba(214,40,40,0.16) 55%, rgba(214,40,40,0.06) 100%)',
} as const

const TOTAL_SHADE_HEAD = {
  background: 'linear-gradient(180deg, rgba(214,40,40,0.72) 0%, rgba(214,40,40,0.28) 100%)',
} as const

function UsersMark() {
  return (
    <svg viewBox="0 0 40 40" className="h-7 w-7 sm:h-8 sm:w-8 xl:h-10 xl:w-10 border-2 border-[var(--paper)] bg-[var(--ink)]" aria-hidden="true">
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
    <span className="flex flex-col items-center justify-end gap-1 py-1">
      {src ? (
        <Image
          src={src}
          alt=""
          width={40}
          height={40}
          className={`h-7 w-7 sm:h-8 sm:w-8 xl:h-10 xl:w-10 border-2 border-[var(--paper)] object-cover ${round ? 'rounded-full object-top' : 'bg-[var(--paper)]'}`}
        />
      ) : (
        <UsersMark />
      )}
      <span className="text-center leading-tight" style={HEAD}>{label}</span>
    </span>
  )
}

/** `soft` = nota que señala el ratón y aún no está guardada: rojo aclarado. */
function StarGlyph({ fill, soft }: { fill: number; soft?: boolean }) {
  const clipId = `star-${useId().replace(/:/g, '')}`
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[22px] w-[22px] sm:h-7 sm:w-7 xl:h-8 xl:w-8"
      aria-hidden="true"
      style={{ filter: 'drop-shadow(2px 2px 0 var(--ink))' }}
    >
      <path d={STAR_PATH} fill="var(--paper)" stroke="var(--ink)" strokeWidth="2.2" strokeLinejoin="miter" />
      {fill > 0 ? (
        <>
          <clipPath id={clipId}>
            <rect x="0" y="0" width={fill >= 1 ? 24 : 12} height="24" />
          </clipPath>
          <path d={STAR_PATH} fill="var(--red)" fillOpacity={soft ? 0.45 : 1} clipPath={`url(#${clipId})`} />
          <path d={STAR_PATH} fill="none" stroke="var(--ink)" strokeWidth="2.2" strokeLinejoin="miter" />
        </>
      ) : null}
    </svg>
  )
}

/**
 * Cinco estrellas de media en media. Al pasar el ratón se colorean hasta donde está
 * (y se apagan al volver hacia la izquierda); la nota solo se guarda con el clic.
 * La nota guardada va en rojo lleno y la que señala el ratón, aclarada: así no se
 * confunden. Debajo, el número de la guardada (o el de la que se daría al pulsar).
 * `preview` pinta las estrellas sin botones: quien no tiene sesión las ve moverse
 * y el clic lo recoge el enlace que las envuelve.
 */
function StarRating({
  value,
  disabled,
  preview,
  label,
  es,
  onPick,
}: {
  value: number
  disabled?: boolean
  preview?: boolean
  label: string
  es: boolean
  onPick?: (rating: number) => void
}) {
  const [hover, setHover] = useState(0)
  const pending = hover > 0 && hover !== value
  const shown = hover || value
  const pick = (rating: number) => {
    setHover(0)
    onPick?.(value === rating ? 0 : rating)
  }
  const caption = preview
    ? (es ? 'Entra para votar' : 'Sign in to vote')
    : pending
      ? `${es ? 'Pulsa' : 'Click'}: ${formatParkineoPoints(hover)}`
      : value > 0
        ? `${es ? 'Tu nota' : 'Your rating'}: ${formatParkineoPoints(value)}`
        : disabled
          ? ''
          : (es ? 'Sin nota' : 'Not rated')
  return (
    <div className="relative inline-flex flex-col items-center self-start">
      <div
        role={preview ? 'img' : 'radiogroup'}
        aria-label={label}
        className="inline-flex items-center justify-center"
        onPointerMove={(event) => {
          if (event.pointerType !== 'mouse' || (disabled && !preview)) return
          const box = event.currentTarget.getBoundingClientRect()
          if (box.width <= 0) return
          const halves = Math.ceil(((event.clientX - box.left) / box.width) * 10)
          const next = Math.min(5, Math.max(0.5, halves / 2))
          setHover((prev) => (prev === next ? prev : next))
        }}
        onPointerLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const fill = shown >= star ? 1 : shown >= star - 0.5 ? 0.5 : 0
          return (
            <span key={star} className="relative inline-flex h-[22px] w-[22px] sm:h-7 sm:w-7 xl:h-8 xl:w-8 items-center justify-center">
              <StarGlyph fill={fill} soft={pending} />
              {preview ? null : (
                <>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={value === star - 0.5}
                    aria-label={`${star - 0.5}`}
                    disabled={disabled}
                    onClick={() => pick(star - 0.5)}
                    className="absolute -inset-y-1.5 left-0 w-1/2 cursor-pointer disabled:cursor-not-allowed"
                  />
                  <button
                    type="button"
                    role="radio"
                    aria-checked={value === star}
                    aria-label={`${star}`}
                    disabled={disabled}
                    onClick={() => pick(star)}
                    className="absolute -inset-y-1.5 right-0 w-1/2 cursor-pointer disabled:cursor-not-allowed"
                  />
                </>
              )}
            </span>
          )
        })}
      </div>
      {caption ? (
        <span
          aria-hidden={preview ? undefined : true}
          className={`pointer-events-none absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap ${pending ? 'text-[var(--red)]' : 'text-[var(--ink)]'}`}
          style={{ ...MONO, fontSize: '10px', fontWeight: 700, lineHeight: 1, letterSpacing: '0.3px' }}
        >
          {caption}
        </span>
      ) : null}
    </div>
  )
}

const EMPTY_RATINGS: Record<string, number> = {}
const EMPTY_IDS: Set<string> = new Set()

function livePoints(
  track: ParkineoContestTrack,
  current: number,
  initial: number,
  seat: ParkineoJurySeat | null,
): ParkineoContestPoints {
  const next = {
    points_users: track.points_users,
    votes_users: track.votes_users,
    points_optimal: track.points_optimal,
    points_godino: track.points_godino,
    points_samay: track.points_samay,
    points_frequency: track.points_frequency,
    votes: track.votes,
  }
  if (seat) {
    next[`points_${seat}`] = current
  } else if (current !== initial) {
    let sum = track.points_users * track.votes_users
    let count = track.votes_users
    if (initial > 0) {
      sum -= initial
      count -= 1
    }
    if (current > 0) {
      sum += current
      count += 1
    }
    next.votes_users = Math.max(0, count)
    next.points_users = next.votes_users ? roundParkineoPoints(Math.max(0, sum) / next.votes_users) : 0
  }
  next.points_optimal = Math.max(0, next.points_optimal)
  next.points_godino = Math.max(0, next.points_godino)
  next.points_samay = Math.max(0, next.points_samay)
  next.points_frequency = Math.max(0, next.points_frequency)
  next.votes = parkineoContestTotal(next)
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
  const [initialRaw, setInitial] = useState<Record<string, number>>(EMPTY_RATINGS)
  const [markedRaw, setMarked] = useState<Record<string, number>>(EMPTY_RATINGS)
  const [voteError, setVoteError] = useState<string | null>(null)
  // Nota confirmada por el servidor, nota que quiere el último clic y guardado en curso, por tema.
  const savedRef = useRef<Record<string, number>>({})
  const wantedRef = useRef<Record<string, number>>({})
  const savingRef = useRef<Record<string, boolean>>({})
  const [ownIds, setOwnIds] = useState<Set<string>>(EMPTY_IDS)
  const [voteSeat, setVoteSeat] = useState<ParkineoJurySeat | null>(null)
  const userId = user?.id ?? null
  const mine = userId !== null && owner === userId
  const initial = mine ? initialRaw : EMPTY_RATINGS
  const marked = mine ? markedRaw : EMPTY_RATINGS
  const seat = mine ? voteSeat : null

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    void fetch('/api/parkineo/tracks')
      .then((r) => r.json())
      .then((json: { ratings?: Record<string, number>; data?: { id: string }[]; voteSeat?: ParkineoJurySeat | null }) => {
        if (cancelled) return
        const ratings = json.ratings || {}
        savedRef.current = { ...ratings }
        wantedRef.current = { ...ratings }
        setOwner(userId)
        setInitial(ratings)
        setMarked({ ...ratings })
        setOwnIds(new Set((json.data || []).map((row) => row.id)))
        setVoteSeat(json.voteSeat || null)
      })
      .catch(() => {
        if (cancelled) return
        savedRef.current = {}
        wantedRef.current = {}
        setOwner(userId)
        setInitial(EMPTY_RATINGS)
        setMarked(EMPTY_RATINGS)
        setOwnIds(EMPTY_IDS)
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
    livePoints(track, marked[track.id] || 0, initial[track.id] || 0, seat)

  const positions = useMemo(() => {
    const out: Record<string, number> = {}
    for (const track of tracks) out[track.id] = 1 + tracks.filter((other) => other.votes > track.votes).length
    return out
  }, [tracks])
  const tied = (track: ParkineoContestTrack) =>
    tracks.some((other) => other.id !== track.id && other.votes === track.votes)

  const totalPoints = tracks.reduce((sum, track) => sum + liveOf(track).votes, 0)
  const allIn = tracks.length > 0 && tracks.length <= cut

  const showRating = (id: string, rating: number) =>
    setMarked((prev) => {
      const next = { ...prev }
      if (rating > 0) next[id] = rating
      else delete next[id]
      return next
    })

  // Un clic nunca se pierde: si llega mientras se guarda el anterior, queda como la
  // nota deseada y se manda al terminar. Gana siempre el último clic.
  const rateTrack = async (id: string, rating: number) => {
    if (!user || !mine || ownIds.has(id) || !votingOpen) return
    setVoteError(null)
    wantedRef.current[id] = rating
    showRating(id, rating)
    if (savingRef.current[id]) return
    savingRef.current[id] = true
    try {
      for (;;) {
        const next = wantedRef.current[id] || 0
        if (next === (savedRef.current[id] || 0)) break
        const res = await fetch('/api/parkineo/tracks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'vote', id, rating: next }),
        })
        const json = await res.json().catch(() => ({} as { code?: string }))
        if (!res.ok) throw new Error(json.code === 'self_vote' ? 'self_vote' : String(res.status))
        savedRef.current[id] = next
      }
    } catch (err) {
      const back = savedRef.current[id] || 0
      wantedRef.current[id] = back
      showRating(id, back)
      setVoteError(
        err instanceof Error && err.message === 'self_vote'
          ? (es ? 'No puedes votar tu propio tema.' : 'You cannot vote for your own track.')
          : (es ? 'No se ha podido guardar la nota. Prueba otra vez.' : 'The rating could not be saved. Try again.'),
      )
    } finally {
      savingRef.current[id] = false
    }
  }

  const loginHref = `/${lang}/login?next=${encodeURIComponent(`/${lang}/parkineo/concurso`)}`

  const stats = [
    { label: es ? 'Temas' : 'Tracks', value: tracks.length },
    { label: es ? 'Puntos' : 'Points', value: formatParkineoPoints(totalPoints) },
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
                  ? `Escucha y pon de media a cinco estrellas, de mitad en mitad. La columna de usuarios es la media del público. Optimal Breaks, Godino, Samay Records y Frequency Fusion suman su nota entera. Nadie vota su propio tema. Al cerrar la fase pasan los ${cut} primeros.`
                  : `Listen and give half a star up to five. The users column is the public average. Optimal Breaks, Godino, Samay Records and Frequency Fusion add their full rating. Nobody votes for their own track. When the phase closes, the top ${cut} go through.`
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
            <div className="min-w-[660px] sm:min-w-[820px] xl:min-w-0">
              <div className={`${ROW_GRID} items-end bg-[var(--ink)] text-[var(--paper)] px-2 sm:px-4 py-3`}>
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
                <span className="flex items-end justify-center self-stretch px-1 text-center" style={{ ...HEAD, ...TOTAL_SHADE_HEAD }}>{es ? 'Total' : 'Total'}</span>
                <span className="text-center" style={HEAD}>{es ? 'Puntuación' : 'Rating'}</span>
              </div>
              <ol className="m-0 p-0 list-none">
                {tracks.map((track, index) => {
                  const pos = positions[track.id] || track.rank
                  const inZone = index < cut
                  const live = liveOf(track)
                  const leader = pos === 1 && live.votes > 0
                  const rating = marked[track.id] || 0
                  const own = ownIds.has(track.id)
                  const showCutLine = index === cut - 1 && tracks.length > cut
                  return (
                    <li key={track.id} id={`tema-${track.slug}`} className="scroll-mt-24">
                      <div
                        className={`${ROW_GRID} items-center px-2 sm:px-4 py-3.5 border-t-[2px] border-[var(--ink)] ${index === 0 ? 'border-t-0' : ''} ${leader ? 'bg-[var(--yellow)]' : ''}`}
                      >
                        <span
                          className={`flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center border-[3px] border-[var(--ink)] ${
                            inZone ? 'bg-[var(--acid)]' : 'bg-[var(--paper-dark)]'
                          }`}
                          style={{ ...DISPLAY, fontSize: pos >= 100 ? '12px' : '16px' }}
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
                          <p className="m-0 line-clamp-2 break-words sm:truncate" style={{ ...DISPLAY, fontSize: 'clamp(12px, 1.6vw, 17px)', lineHeight: 1.2 }}>
                            {track.title}
                          </p>
                          <p className="mt-1 mb-0 truncate" style={{ ...MONO, fontSize: '12px' }}>
                            {track.artist_name}
                          </p>
                        </div>
                        <span className="flex items-center justify-center text-center" style={{ ...DISPLAY, fontSize: '18px' }}>{formatParkineoPoints(live.points_users)}</span>
                        {PARKINEO_JURY_SEATS.map((item) => (
                          <span key={item.seat} className="flex items-center justify-center text-center" style={{ ...DISPLAY, fontSize: '18px' }}>
                            {formatParkineoPoints(live[`points_${item.seat}`])}
                          </span>
                        ))}
                        <span className="flex items-center justify-center self-stretch text-center" style={{ ...DISPLAY, fontSize: '20px', ...TOTAL_SHADE }}>
                          {formatParkineoPoints(live.votes)}
                        </span>
                        <div className="flex items-center justify-center self-stretch">
                          {user && own ? (
                            <span
                              className="inline-block border-[3px] border-[var(--ink)] bg-[var(--paper-dark)] px-2 py-1 whitespace-nowrap"
                              style={{ ...MONO, fontWeight: 700, fontSize: '11px' }}
                            >
                              {es ? 'Tu tema' : 'Your track'}
                            </span>
                          ) : user ? (
                            <StarRating
                              value={rating}
                              disabled={!votingOpen || !mine}
                              es={es}
                              label={es ? `Puntuación para ${track.title}` : `Rating for ${track.title}`}
                              onPick={(next) => void rateTrack(track.id, next)}
                            />
                          ) : votingOpen ? (
                            <Link
                              href={loginHref}
                              className="inline-flex self-start no-underline"
                              title={es ? 'Entra para puntuar' : 'Sign in to rate'}
                            >
                              <StarRating
                                value={0}
                                preview
                                es={es}
                                label={es ? `Entra para puntuar ${track.title}` : `Sign in to rate ${track.title}`}
                              />
                            </Link>
                          ) : (
                            <span style={{ ...DISPLAY, fontSize: '16px' }}>{formatParkineoPoints(live.votes)}</span>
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
                ? `La tabla suma la media del público y las notas del jurado, y se actualiza cada pocos minutos. Si hay empate a total, pasa quien tenga más media del público. Quedan dos: ${labelsLine}.`
                : `The table adds the public average and the jury ratings, and refreshes every few minutes. If the total is tied, the track with the higher public average goes through. Two remain: ${labelsLine}.`}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  )
}
