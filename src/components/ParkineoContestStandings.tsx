'use client'

// ============================================
// OPTIMAL BREAKS — clasificación del concurso de Parkineo
// Liga de la fase: media de estrellas del público, nota entera del jurado y total.
// El orden llega del servidor (caché 5 min). Al guardar una nota, el servidor devuelve
// los puntos vivos de ese tema y se pintan sin reordenar la tabla.
// Filas: naranja quien va primero, amarillo dentro del corte, blanco fuera.
// ============================================

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { guestPlaybackDenied } from '@/lib/saves-gate'
import { useAuth } from '@/components/AuthProvider'
import { ParkineoTrackPlayButton, parkineoPreviewItem, PARKINEO_QUEUE } from '@/components/ParkineoTracks'
import CountryBadge from '@/components/CountryBadge'
import {
  PARKINEO_LISTEN_EVENT,
  parkineoListenSnapshot,
  seedParkineoListens,
  type ParkineoListenDetail,
} from '@/lib/track-play-log'
import {
  PARKINEO_JURY_SEATS,
  PARKINEO_LISTEN_MIN_SECONDS,
  formatParkineoPoints, formatParkineoAverage, PARKINEO_HIDDEN_JURY_SCORE,
  parkineoContestJuryLine,
  parkineoContestPhaseLabel,
  parkineoContestPhaseMeta,
  parkineoJurySeatLabel,
  type ParkineoContestPublicPoints,
  type ParkineoContestState,
  type ParkineoContestTrack,
  type ParkineoJurySeat,
} from '@/lib/parkineo-tracks'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, textTransform: 'uppercase' } as const
const HEAD = { ...MONO, fontSize: '10px', fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase' } as const

const HEAD_FACE = { ...MONO, fontWeight: 700, textTransform: 'uppercase' } as const

// Desde 768 px, una fila: pos · play · tema · usuarios · una columna por asiento del
// jurado (PARKINEO_JURY_SEATS) · total · puntuación. Por debajo la tabla cabe entera en
// un móvil de 360 px sin desplazarse: la fila tiene dos líneas. Arriba, pos · tema · las
// notas · total; debajo, el play (bajo la posición) y las estrellas (bajo las notas). El
// el total ocupa las dos líneas; en móvil el productor baja a la segunda, junto al play,
// para que el título tenga todo el ancho (21 dic 2026: «HELICOPTER» se partía en
// «HELICOPT / ER»). Las celdas se colocan a mano en móvil (`CELL`)
// y vuelven al orden natural en `md`. Con siete notas, en el móvil van más juntas.
const ROW_GRID =
  'grid gap-x-0 gap-y-1 md:gap-x-1.5 md:gap-y-0 lg:gap-x-2 xl:gap-x-3 px-1 md:px-3 lg:px-4 grid-cols-[28px_minmax(0,1fr)_repeat(7,21px)_40px] md:grid-cols-[36px_36px_minmax(0,1fr)_repeat(7,38px)_50px_148px] lg:grid-cols-[40px_40px_minmax(0,1fr)_repeat(7,48px)_58px_156px] xl:grid-cols-[52px_48px_minmax(0,1fr)_repeat(7,68px)_72px_176px]'

const CELL = {
  pos: 'col-start-1 row-start-1 md:col-auto md:row-auto',
  play: 'col-start-1 row-start-2 md:col-auto md:row-auto',
  title: 'col-start-2 row-start-1 self-center pl-1 md:pl-0 md:col-auto md:row-auto',
  artist: 'col-start-2 row-start-2 self-center pl-1 md:hidden',
  users: 'col-start-3 row-start-1 md:col-auto md:row-auto',
  jury: [
    'col-start-4 row-start-1 md:col-auto md:row-auto',
    'col-start-5 row-start-1 md:col-auto md:row-auto',
    'col-start-6 row-start-1 md:col-auto md:row-auto',
    'col-start-7 row-start-1 md:col-auto md:row-auto',
    'col-start-8 row-start-1 md:col-auto md:row-auto',
    'col-start-9 row-start-1 md:col-auto md:row-auto',
  ],
  total: 'col-start-10 row-start-1 row-span-2 self-stretch md:col-auto md:row-auto',
  stars: 'col-start-3 col-span-7 row-start-2 md:col-auto md:row-auto',
} as const

const SCORE_CELL = 'flex items-center justify-center text-center text-[10px] md:text-[15px] lg:text-[16px] xl:text-[18px]'
const LOGO_SIZE = 'h-[19px] w-[19px] md:h-8 md:w-8 xl:h-10 xl:w-10'

const STAR_PATH =
  'M12 1.6 14.7 8.4 22.2 9.1 16.5 14.1 18.2 21.4 12 17.6 5.8 21.4 7.5 14.1 1.8 9.1 9.3 8.4 Z'

// Naranja y amarillo de la web al 50 %, sobre el papel: se ven sin tapar las estrellas.
// Tailwind 3 no admite opacidad sobre var(): van en hex.
const ROW_LEADER = 'bg-[#e85d04]/50'
const ROW_IN_CUT = 'bg-[#f7e733]/50'

// La columna Total va entre dos rayas, de la cabecera al final. El margen negativo
// se come el relleno de la fila para que las rayas no se corten entre filas. En el móvil
// el Total es la última columna: llega al borde de la tabla y solo lleva la raya izquierda.
const TOTAL_CELL = 'flex justify-center self-stretch border-l-[3px] -mr-1.5 md:mr-0 md:border-r-[3px] text-center'

function UsersMark() {
  return (
    <svg viewBox="0 0 40 40" className={`${LOGO_SIZE} rounded-full border-2 border-[var(--paper)] bg-[var(--ink)]`} aria-hidden="true">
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
    <span className="flex flex-col items-center justify-end gap-1 py-1" title={label}>
      {src ? (
        <Image
          src={src}
          alt={label}
          width={40}
          height={40}
          className={`${LOGO_SIZE} rounded-full border-2 border-[var(--paper)] object-cover ${round ? 'object-top' : 'bg-[var(--paper)]'}`}
        />
      ) : (
        <UsersMark />
      )}
      <span className="hidden lg:block text-center leading-tight text-[9px] xl:text-[10px] tracking-[0.3px] xl:tracking-[0.6px]" style={HEAD_FACE}>{label}</span>
    </span>
  )
}

/** `soft` = nota que señala el ratón y aún no está guardada: rojo aclarado. */
function StarGlyph({ fill, soft }: { fill: number; soft?: boolean }) {
  const clipId = `star-${useId().replace(/:/g, '')}`
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6 md:h-7 md:w-7 xl:h-8 xl:w-8"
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
 * `locked` = aún no ha escuchado 30 segundos del tema: las estrellas van apagadas y
 * el texto de debajo dice cuánto lleva. El clic llega igual a `onPick`, que lo explica
 * (y deja quitar una nota que ya estaba puesta).
 */
function StarRating({
  value,
  disabled,
  preview,
  locked,
  label,
  es,
  onPick,
}: {
  value: number
  disabled?: boolean
  preview?: boolean
  locked?: string
  label: string
  es: boolean
  onPick?: (rating: number) => void
}) {
  const [hover, setHover] = useState(0)
  const pending = !locked && hover > 0 && hover !== value
  const shown = (locked ? 0 : hover) || value
  const pick = (rating: number) => {
    setHover(0)
    onPick?.(value === rating ? 0 : rating)
  }
  const caption = preview
    ? (es ? 'Entra para votar' : 'Sign in to vote')
    : locked
      ? locked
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
        className={`inline-flex items-center justify-center ${locked ? 'opacity-50' : ''}`}
        onPointerMove={(event) => {
          if (event.pointerType !== 'mouse' || locked || (disabled && !preview)) return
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
            <span key={star} className="relative inline-flex h-7 w-7 xl:h-8 xl:w-8 items-center justify-center">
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
          className={`pointer-events-none absolute left-1/2 top-full mt-1 md:mt-1.5 -translate-x-1/2 whitespace-nowrap text-[var(--ink)] ${pending ? 'underline' : ''}`}
          style={{ ...MONO, fontSize: '10px', fontWeight: 700, lineHeight: 1, letterSpacing: '0.3px' }}
        >
          {caption}
        </span>
      ) : null}
    </div>
  )
}

/**
 * La nota más baja es 0,5: un 0 en una columna es «todavía sin nota» y se pinta con raya.
 * Un juez que ya puntuó llega como -1 (nota oculta) y se pinta «?».
 */
function scoreOrDash(value: number): string {
  if (value < 0) return '?'
  return value > 0 ? formatParkineoPoints(value) : '–'
}

const EMPTY_RATINGS: Record<string, number> = {}
const EMPTY_IDS: Set<string> = new Set()

/**
 * Puntos que se pintan. `fresh` son los que devolvió el servidor al guardar la última
 * nota. Un juez ve su columna como el público («?» o raya, al momento): su nota ya
 * está en las estrellas. El total llega del servidor, que conoce las notas ocultas.
 */
function ContestArtistName({
  lang,
  name,
  slug,
  country,
}: {
  lang: string
  name: string
  slug?: string | null
  country?: string | null
}) {
  const label = slug ? (
    <Link href={`/${lang}/artists/${slug}`} className="text-[var(--ink)] underline decoration-[var(--red)] underline-offset-2 hover:text-[var(--red)]">
      {name}
    </Link>
  ) : (
    name
  )
  return (
    <span className="inline-flex max-w-full items-center gap-1 align-middle">
      {country ? <CountryBadge country={country} lang={lang} size="xs" variant="plain" showLabel={false} className="shrink-0" /> : null}
      <span className="min-w-0 truncate">{label}</span>
    </span>
  )
}

function livePoints(
  track: ParkineoContestTrack,
  fresh: ParkineoContestPublicPoints | undefined,
  current: number,
  seat: ParkineoJurySeat | null,
): ParkineoContestPublicPoints {
  const base = fresh || track
  const next: ParkineoContestPublicPoints = { ...base, votes: base.votes }
  if (seat) next[`points_${seat}`] = current > 0 ? PARKINEO_HIDDEN_JURY_SCORE : 0
  return next
}

export default function ParkineoContestStandings({
  lang,
  tracks,
  state,
  notes,
  closedPhase,
}: {
  lang: string
  tracks: ParkineoContestTrack[]
  state: ParkineoContestState
  notes: number
  /** Tabla de una fase ya cerrada: mismas columnas, sin votar. Sin esto es la fase viva. */
  closedPhase?: number
}) {
  const es = lang === 'es'
  const { user } = useAuth()
  const closed = closedPhase != null
  const phase = closed ? closedPhase : state.phase
  const cut = parkineoContestPhaseMeta(phase).cut
  const votingOpen = !closed && state.voting_open
  // En una fase cerrada manda quién pasó de verdad. Si ese dato no llega, los `cut` primeros.
  const anyAdvanced = closed && tracks.some((track) => track.advanced)
  const inCut = (track: ParkineoContestTrack, index: number) =>
    anyAdvanced ? Boolean(track.advanced) : index < cut
  const passedCount = tracks.filter(inCut).length
  const queueKey = closed ? `${PARKINEO_QUEUE}-fase-${phase}` : PARKINEO_QUEUE

  const [owner, setOwner] = useState<string | null>(null)
  const [markedRaw, setMarked] = useState<Record<string, number>>(EMPTY_RATINGS)
  const [fresh, setFresh] = useState<Record<string, ParkineoContestPublicPoints>>({})
  const [voteError, setVoteError] = useState<string | null>(null)
  // Nota confirmada por el servidor, nota que quiere el último clic y guardado en curso, por tema.
  const savedRef = useRef<Record<string, number>>({})
  const wantedRef = useRef<Record<string, number>>({})
  const savingRef = useRef<Record<string, boolean>>({})
  const [ownIds, setOwnIds] = useState<Set<string>>(EMPTY_IDS)
  const [voteSeat, setVoteSeat] = useState<ParkineoJurySeat | null>(null)
  // Concursante con tema en la lista: no vota (el jurado sí, aunque compita).
  const [contestantRaw, setContestant] = useState(false)
  // Notas propias guardadas desde que cargó la página: la casilla «Votos» las suma sin esperar a la caché.
  const [notesDelta, setNotesDelta] = useState(0)
  // Segundos escuchados de cada tema por esta cuenta: lo guardado en el servidor
  // (`confirmed`) abre las estrellas; `seconds` es lo que lleva la pestaña.
  const [heard, setHeard] = useState<Record<string, { seconds: number; confirmed: number }>>({})
  const userId = user?.id ?? null
  const mine = userId !== null && owner === userId
  const marked = mine ? markedRaw : EMPTY_RATINGS
  const seat = mine ? voteSeat : null
  const contestant = mine && contestantRaw

  useEffect(() => {
    if (!userId || closed) return
    let cancelled = false
    void fetch('/api/parkineo/tracks')
      .then((r) => r.json())
      .then((json: { ratings?: Record<string, number>; data?: { id: string }[]; voteSeat?: ParkineoJurySeat | null; contestant?: boolean; listened?: Record<string, number> }) => {
        if (cancelled) return
        seedParkineoListens(userId, json.listened || {})
        setHeard(parkineoListenSnapshot())
        const ratings = json.ratings || {}
        savedRef.current = { ...ratings }
        wantedRef.current = { ...ratings }
        setOwner(userId)
        setMarked({ ...ratings })
        setOwnIds(new Set((json.data || []).map((row) => row.id)))
        setVoteSeat(json.voteSeat || null)
        setContestant(Boolean(json.contestant))
      })
      .catch(() => {
        if (cancelled) return
        savedRef.current = {}
        wantedRef.current = {}
        setOwner(userId)
        setMarked(EMPTY_RATINGS)
        setOwnIds(EMPTY_IDS)
        setVoteSeat(null)
        setContestant(false)
      })
    return () => {
      cancelled = true
    }
  }, [userId, closed])

  useEffect(() => {
    if (closed) return
    const onListen = (event: Event) => {
      const detail = (event as CustomEvent<ParkineoListenDetail>).detail
      if (!detail?.id) return
      setHeard((prev) => ({ ...prev, [detail.id]: { seconds: detail.seconds, confirmed: detail.confirmed } }))
    }
    window.addEventListener(PARKINEO_LISTEN_EVENT, onListen)
    return () => window.removeEventListener(PARKINEO_LISTEN_EVENT, onListen)
  }, [closed])

  const listenedEnough = (id: string) => (heard[id.toLowerCase()]?.confirmed || 0) >= PARKINEO_LISTEN_MIN_SECONDS
  const listenNotice = (id: string) => {
    const got = Math.min(PARKINEO_LISTEN_MIN_SECONDS - 1, heard[id.toLowerCase()]?.seconds || 0)
    return es
      ? `Para puntuar un tema hay que escucharlo aquí al menos ${PARKINEO_LISTEN_MIN_SECONDS} segundos. De este llevas ${got}: dale al play.`
      : `To rate a track you need to listen to at least ${PARKINEO_LISTEN_MIN_SECONDS} seconds of it here. You have ${got} of this one: press play.`
  }

  const queue = useMemo(
    () => tracks.map((track) => parkineoPreviewItem(
      { id: track.id, title: track.title, artist: track.artist_name, slug: track.slug },
      lang,
      true,
    )),
    [tracks, lang],
  )

  const liveOf = (track: ParkineoContestTrack) =>
    livePoints(track, fresh[track.id], marked[track.id] || 0, seat)

  const allIn = tracks.length > 0 && passedCount === tracks.length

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
    if (!user || !mine || contestant || ownIds.has(id) || !votingOpen) return
    // Sin 30 segundos escuchados no se pone ni se cambia la nota; quitarla sí se puede.
    if (rating > 0 && !listenedEnough(id)) {
      setVoteError(listenNotice(id))
      return
    }
    setVoteError(null)
    wantedRef.current[id] = rating
    showRating(id, rating)
    if (savingRef.current[id]) return
    savingRef.current[id] = true
    try {
      for (;;) {
        const next = wantedRef.current[id] || 0
        const before = savedRef.current[id] || 0
        if (next === before) break
        const res = await fetch('/api/parkineo/tracks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'vote', id, rating: next }),
        })
        const json: { code?: string; points?: ParkineoContestPublicPoints | null } = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.code === 'self_vote' || json.code === 'contestant_vote' || json.code === 'saves_required' || json.code === 'listen_required' ? json.code : String(res.status))
        savedRef.current[id] = next
        if (before === 0 && next > 0) setNotesDelta((n) => n + 1)
        if (before > 0 && next === 0) setNotesDelta((n) => n - 1)
        const points = json.points
        if (points) setFresh((prev) => ({ ...prev, [id]: points }))
      }
    } catch (err) {
      const back = savedRef.current[id] || 0
      wantedRef.current[id] = back
      showRating(id, back)
      setVoteError(
        err instanceof Error && err.message === 'self_vote'
          ? (es ? 'No puedes votar tu propio tema.' : 'You cannot vote for your own track.')
          : err instanceof Error && err.message === 'contestant_vote'
            ? (es ? 'Quien tiene un tema en el concurso no vota.' : 'Contestants do not vote.')
            : err instanceof Error && err.message === 'listen_required'
              ? listenNotice(id)
            : err instanceof Error && err.message === 'saves_required'
              ? (es ? 'Para votar hacen falta 20 temas guardados en los últimos 30 días.' : 'You need 20 tracks saved in the last 30 days to vote.')
              : (es ? 'No se ha podido guardar la nota. Prueba otra vez.' : 'The rating could not be saved. Try again.'),
      )
    } finally {
      savingRef.current[id] = false
    }
  }

  const phaseName = `${es ? 'Fase' : 'Phase'} ${phase} · ${parkineoContestPhaseLabel(phase, es)}`
  const stats = [
    { label: es ? 'Temas' : 'Tracks', value: tracks.length },
    { label: es ? 'Votos' : 'Votes', value: String(Math.max(0, notes + notesDelta)) },
    closed
      ? { label: es ? 'Pasaron' : 'Went through', value: passedCount }
      : { label: phase === 5 ? (es ? 'Final' : 'Final') : es ? 'Pasan' : 'Go through', value: phase === 5 ? '3' : cut },
  ]

  return (
    <section id={closed ? `fase-${phase}` : 'temas'} className="scroll-mt-24 px-4 sm:px-6 py-12 sm:py-16 border-b-[5px] border-[var(--ink)]">
      <div className="mx-auto max-w-[1280px]">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p
              className={`m-0 mb-3 inline-block border-[3px] border-[var(--ink)] px-3 py-1 ${closed ? 'bg-[var(--paper-dark)]' : 'bg-[var(--yellow)]'}`}
              style={{ ...MONO, fontSize: '12px', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}
            >
              {closed ? (es ? 'Fase cerrada' : 'Closed phase') : phaseName}
            </p>
            <h2 className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(26px, 4vw, 44px)', lineHeight: 1, letterSpacing: '-1px' }}>
              {closed ? phaseName : es ? 'Clasificación' : 'Standings'}
            </h2>
            <p className="mt-3 mb-0 max-w-[680px]" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
              {closed
                ? es
                  ? `Esta fase terminó y ya no se vota. La tabla queda como acabó: ${passedCount === 1 ? 'pasó 1 tema' : `pasaron ${passedCount} temas`} a la siguiente.`
                  : `This phase is over and voting is closed. The table stays as it finished: ${passedCount === 1 ? '1 track went' : `${passedCount} tracks went`} through to the next one.`
                : votingOpen
                  ? es
                    ? `Escucha y pon de media a cinco estrellas, de mitad en mitad. La columna de usuarios es la media del público. ${parkineoContestJuryLine(true)} ponen su nota, que pesa lo mismo. El total es la media, sobre 5, de las columnas que ya tienen nota: quien aún no ha puntuado no cuenta. Para votar hacen falta 20 temas guardados en los últimos 30 días, y para puntuar un tema hay que haberlo escuchado aquí al menos ${PARKINEO_LISTEN_MIN_SECONDS} segundos. Quien tiene un tema en el concurso no vota. Al cerrar la fase pasan los ${cut} primeros.`
                    : `Listen and give half a star up to five. The users column is the public average. ${parkineoContestJuryLine(false)} give their rating, which weighs the same. The total is the average, out of 5, of the columns that already have a rating: anyone who has not rated yet does not count. Voting needs 20 tracks saved in the last 30 days, and to rate a track you need to have listened to at least ${PARKINEO_LISTEN_MIN_SECONDS} seconds of it here. Contestants do not vote. When the phase closes, the top ${cut} go through.`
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
            <div className="min-w-[320px] md:min-w-0">
              <div className={`${ROW_GRID} items-end bg-[var(--ink)] text-[var(--paper)] py-3`}>
                <span style={HEAD}>{es ? 'Pos' : 'Pos'}</span>
                <span className="hidden md:block" />
                <span style={HEAD}>
                  {es ? 'Tema' : 'Track'}
                  <span className="hidden md:inline">{es ? ' · productor' : ' · producer'}</span>
                </span>
                <ScoreHead label={es ? 'Usuarios' : 'Users'} />
                {PARKINEO_JURY_SEATS.map((item) => (
                  <ScoreHead
                    key={item.seat}
                    label={parkineoJurySeatLabel(item.seat, es, true)}
                    src={item.logo}
                    round={item.round}
                  />
                ))}
                <span className={`${TOTAL_CELL} items-end -my-3 pb-3 md:px-1 border-[var(--paper)]`} style={HEAD}>{es ? 'Total' : 'Total'}</span>
                <span className="hidden md:block text-center" style={HEAD}>
                  {closed ? (es ? 'Resultado' : 'Result') : es ? 'Puntuación' : 'Rating'}
                </span>
              </div>
              <ol className="m-0 p-0 list-none">
                {tracks.map((track, index) => {
                  const pos = track.rank || index + 1
                  const inZone = inCut(track, index)
                  const live = liveOf(track)
                  const leader = index === 0 && live.votes > 0
                  const rowTone = leader ? ROW_LEADER : inZone ? ROW_IN_CUT : 'bg-white'
                  const rating = marked[track.id] || 0
                  const own = ownIds.has(track.id)
                  const heardSeconds = Math.min(PARKINEO_LISTEN_MIN_SECONDS - 1, heard[track.id.toLowerCase()]?.seconds || 0)
                  const locked = !votingOpen || !mine || listenedEnough(track.id)
                    ? undefined
                    : rating > 0
                      ? (es ? `Tu nota: ${formatParkineoPoints(rating)} · escucha ${PARKINEO_LISTEN_MIN_SECONDS} s` : `Your rating: ${formatParkineoPoints(rating)} · listen ${PARKINEO_LISTEN_MIN_SECONDS} s`)
                      : heardSeconds > 0
                        ? (es ? `Escuchado: ${heardSeconds} de ${PARKINEO_LISTEN_MIN_SECONDS} s` : `Listened: ${heardSeconds} of ${PARKINEO_LISTEN_MIN_SECONDS} s`)
                        : (es ? `Escucha ${PARKINEO_LISTEN_MIN_SECONDS} s para puntuar` : `Listen ${PARKINEO_LISTEN_MIN_SECONDS} s to rate`)
                  const nextTrack = tracks[index + 1]
                  const showCutLine = anyAdvanced
                    ? inZone && Boolean(nextTrack) && !tracks.slice(index + 1).some((row, i) => inCut(row, index + 1 + i))
                    : index === cut - 1 && tracks.length > cut
                  return (
                    <li key={track.id} id={`tema-${track.slug}`} className="scroll-mt-24">
                      <div
                        className={`${ROW_GRID} items-center pt-3 pb-5 md:py-3.5 border-t-[2px] border-[var(--ink)] ${index === 0 ? 'border-t-0' : ''} ${rowTone}`}
                      >
                        <span
                          className={`${CELL.pos} flex h-7 w-7 md:h-9 md:w-9 lg:h-10 lg:w-10 items-center justify-center border-[3px] border-[var(--ink)] ${
                            inZone ? 'bg-white' : 'bg-[var(--paper-dark)]'
                          } ${pos >= 100 ? 'text-[10px] md:text-[12px]' : 'text-[13px] md:text-[16px]'}`}
                          style={DISPLAY}
                          aria-label={es ? `Posición ${pos}` : `Position ${pos}`}
                        >
                          {pos}
                        </span>
                        <span className={`${CELL.play} flex`}>
                          <ParkineoTrackPlayButton
                            trackId={track.id}
                            title={track.title}
                            artist={track.artist_name}
                            queue={queue}
                            groupKey={queueKey}
                            className="flex h-7 w-7 md:h-9 md:w-9 lg:h-10 lg:w-10 items-center justify-center p-0"
                          />
                        </span>
                        <div className={`${CELL.title} min-w-0`}>
                          <p className="m-0 line-clamp-3 break-words lg:truncate" style={{ ...DISPLAY, fontSize: 'clamp(11px, 1.6vw, 17px)', lineHeight: 1.2 }}>
                            {track.title}
                          </p>
                          <p className="mt-1 mb-0 hidden truncate md:block" style={{ ...MONO, fontSize: '12px' }}>
                            <ContestArtistName lang={lang} name={track.artist_name} slug={track.artist_slug} country={track.country} />
                          </p>
                        </div>
                        <p className={`${CELL.artist} m-0 min-w-0 truncate`} style={{ ...MONO, fontSize: '12px' }}>
                          <ContestArtistName lang={lang} name={track.artist_name} slug={track.artist_slug} country={track.country} />
                        </p>
                        <span className={`${CELL.users} ${SCORE_CELL}`} style={DISPLAY}>{scoreOrDash(live.points_users)}</span>
                        {PARKINEO_JURY_SEATS.map((item, seatIndex) => (
                          <span key={item.seat} className={`${CELL.jury[seatIndex] || ''} ${SCORE_CELL}`} style={DISPLAY}>
                            {scoreOrDash(live[`points_${item.seat}`])}
                          </span>
                        ))}
                        <span className={`${CELL.total} ${TOTAL_CELL} items-center -mt-3 -mb-5 md:-my-3.5 border-[var(--ink)] text-[13px] md:text-[18px] lg:text-[20px]`} style={DISPLAY}>
                          {formatParkineoAverage(live.votes)}
                        </span>
                        <div className={`${CELL.stars} flex items-center justify-center self-stretch`}>
                          {closed ? (
                            <span
                              className={`inline-block border-[3px] border-[var(--ink)] px-2 py-1 whitespace-nowrap ${inZone ? 'bg-[var(--acid)]' : 'bg-[var(--paper-dark)]'}`}
                              style={{ ...MONO, fontWeight: 700, fontSize: '11px', letterSpacing: '1px', textTransform: 'uppercase' }}
                            >
                              {inZone ? (es ? 'Pasa' : 'Through') : es ? 'Fuera' : 'Out'}
                            </span>
                          ) : user && own ? (
                            <span
                              className="inline-block border-[3px] border-[var(--ink)] bg-[var(--paper-dark)] px-2 py-1 whitespace-nowrap"
                              style={{ ...MONO, fontWeight: 700, fontSize: '11px' }}
                            >
                              {es ? 'Tu tema' : 'Your track'}
                            </span>
                          ) : user && contestant ? (
                            <span
                              className="inline-block border-[3px] border-[var(--ink)] bg-[var(--paper-dark)] px-2 py-1 whitespace-nowrap"
                              style={{ ...MONO, fontWeight: 700, fontSize: '11px' }}
                              title={es ? 'Quien tiene un tema en el concurso no vota' : 'Contestants do not vote'}
                            >
                              {es ? 'No votas' : 'No vote'}
                            </span>
                          ) : user ? (
                            <StarRating
                              value={rating}
                              disabled={!votingOpen || !mine}
                              locked={locked}
                              es={es}
                              label={es ? `Puntuación para ${track.title}` : `Rating for ${track.title}`}
                              onPick={(next) => void rateTrack(track.id, next)}
                            />
                          ) : votingOpen ? (
                            <button
                              type="button"
                              onClick={() => guestPlaybackDenied('contest')}
                              className="inline-flex self-start cursor-pointer border-0 bg-transparent p-0"
                              title={es ? 'Entra para puntuar' : 'Sign in to rate'}
                            >
                              <StarRating
                                value={0}
                                preview
                                es={es}
                                label={es ? `Entra para puntuar ${track.title}` : `Sign in to rate ${track.title}`}
                              />
                            </button>
                          ) : (
                            <span style={{ ...DISPLAY, fontSize: '16px' }}>{formatParkineoAverage(live.votes)}</span>
                          )}
                        </div>
                      </div>
                      {showCutLine ? (
                        <div
                          className="flex items-center gap-3 px-1.5 md:px-3 lg:px-4 py-1 bg-[var(--red)] text-white"
                          role="separator"
                          aria-label={
                            closed
                              ? (es ? `Línea de corte: pasaron ${passedCount}` : `Cut line: ${passedCount} went through`)
                              : es ? `Línea de corte: pasan ${cut}` : `Cut line: ${cut} go through`
                          }
                        >
                          <span style={{ ...MONO, fontSize: '11px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase' }}>
                            {closed
                              ? (es ? `▲ Línea de corte · pasaron ${passedCount}` : `▲ Cut line · ${passedCount} went through`)
                              : es ? `▲ Línea de corte · pasan ${cut}` : `▲ Cut line · ${cut} go through`}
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
                <span className={`inline-block h-4 w-4 border-2 border-[var(--ink)] ${ROW_LEADER}`} aria-hidden="true" />
                {closed ? (es ? 'Quedó primero' : 'Finished first') : es ? 'Va primero' : 'Leading'}
              </li>
              <li className="flex items-center gap-2">
                <span className={`inline-block h-4 w-4 border-2 border-[var(--ink)] ${ROW_IN_CUT}`} aria-hidden="true" />
                {closed
                  ? (es ? `Pasó el corte (${passedCount})` : `Went through (${passedCount})`)
                  : es ? `Dentro del corte (${cut})` : `Inside the cut (${cut})`}
              </li>
              {allIn ? null : (
                <li className="flex items-center gap-2">
                  <span className="inline-block h-4 w-4 border-2 border-[var(--ink)] bg-white" aria-hidden="true" />
                  {es ? 'Fuera del corte' : 'Outside the cut'}
                </li>
              )}
            </ul>
            <p className="m-0 sm:text-right">
              {allIn && !closed
                ? es
                  ? `Ahora mismo hay ${tracks.length} ${tracks.length === 1 ? 'tema' : 'temas'} y caben ${cut}: todos están dentro del corte. `
                  : `There ${tracks.length === 1 ? 'is' : 'are'} ${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'} right now and ${cut} fit: all are inside the cut. `
                : ''}
              {closed
                ? es
                  ? 'El total es la media sobre 5 de quien ya ha puntuado. Esta fase ya no cambia.'
                  : 'The total is the average out of 5 of whoever has rated. This phase no longer changes.'
                : es
                  ? `El total es la media sobre 5 de quien ya ha puntuado, y se actualiza cada pocos minutos.`
                  : `The total is the average out of 5 of whoever has rated, and refreshes every few minutes.`}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  )
}
