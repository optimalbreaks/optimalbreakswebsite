'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'
import { usePreviewAudioGated } from '@/hooks/useGatedDeckAudio'
import type { PreviewTrack } from '@/components/DeckAudioProvider'
import {
  PARKINEO_CONTEST_STATE_FALLBACK,
  parkineoContestLabelsLine,
  parkineoContestOpen,
  parkineoContestPhaseLabel,
  parkineoTrackExtFromName,
  parkineoTrackMaxBytes,
  parkineoTrackMime,
  type ParkineoContestState,
  type ParkineoTrackExt,
} from '@/lib/parkineo-tracks'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, textTransform: 'uppercase' } as const
const BTN =
  'inline-block border-[3px] border-[var(--ink)] px-5 py-3 no-underline shadow-[4px_4px_0_var(--ink)] transition-transform hover:-translate-x-[2px] hover:-translate-y-[2px] hover:shadow-[6px_6px_0_var(--ink)] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-x-0 disabled:hover:translate-y-0 disabled:hover:shadow-[4px_4px_0_var(--ink)]'

/** iOS oculta archivos si el selector pide un MIME (`audio/mpeg`, `audio/*`). Solo extensiones. */
const TRACK_ACCEPT = '.mp3,.wav,.wave,.m4a'

function contestFileExt(file: File | null): ParkineoTrackExt | null {
  if (!file) return null
  const fromName = parkineoTrackExtFromName(file.name)
  if (fromName) return fromName
  const type = (file.type || '').toLowerCase()
  if (type === 'audio/mpeg' || type === 'audio/mp3') return 'mp3'
  if (type === 'audio/wav' || type === 'audio/x-wav' || type === 'audio/wave' || type === 'audio/vnd.wave') return 'wav'
  if (type === 'audio/mp4' || type === 'audio/x-m4a' || type === 'audio/m4a' || type === 'audio/aac') return 'm4a'
  return null
}

function formatMb(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`
}

export const PARKINEO_QUEUE = 'parkineo'

export function parkineoPreviewItem(
  track: { id: string; title: string; artist: string; slug?: string },
  lang: string,
  count: boolean,
): PreviewTrack {
  return {
    rowKey: `parkineo-track-${track.id}`,
    src: `/api/parkineo-audio/${track.id}`,
    title: track.title,
    artist: track.artist,
    album: 'Parkineo',
    domId: track.slug ? `tema-${track.slug}` : undefined,
    originPath: `/${lang}/parkineo/concurso`,
    ...(count ? { parkineoTrackId: track.id } : {}),
  }
}

export function ParkineoTrackPlayButton({
  trackId,
  title,
  artist = '',
  queue,
  groupKey,
  className = 'px-3 py-2',
}: {
  trackId: string
  title: string
  artist?: string
  /** Cola completa. Sin ella suena solo este tema y no cuenta como escucha. */
  queue?: PreviewTrack[]
  groupKey?: string
  /** Caja del botón. Por defecto, con relleno; la liga le da un cuadrado fijo. */
  className?: string
}) {
  const { previewQueue, previewIndex, previewGroupKey, previewPlaying, playPreviewQueue, togglePreview } =
    usePreviewAudioGated()
  const rowKey = `parkineo-track-${trackId}`
  const items = queue && queue.length > 0 ? queue : [parkineoPreviewItem({ id: trackId, title, artist }, 'es', false)]
  const index = Math.max(0, items.findIndex((item) => item.rowKey === rowKey))
  const key = groupKey || (queue ? PARKINEO_QUEUE : `parkineo-one-${trackId}`)
  const isActive = previewGroupKey === key && previewQueue[previewIndex]?.rowKey === rowKey

  return (
    <button
      type="button"
      onClick={() => {
        if (isActive) {
          togglePreview()
          return
        }
        playPreviewQueue(items, index, key)
      }}
      aria-label={title}
      className={`border-[3px] border-[var(--ink)] bg-[var(--red)] text-white cursor-pointer ${className}`}
    >
      {/* Dibujado, no el carácter ▶: el iPhone lo pinta como emoji azul. */}
      <svg viewBox="0 0 12 12" className="block h-3 w-3" fill="currentColor" aria-hidden="true">
        {isActive && previewPlaying ? <path d="M2 1h3v10H2zM7 1h3v10H7z" /> : <path d="M2.5 1 11 6 2.5 11z" />}
      </svg>
    </button>
  )
}

/** Formulario del concurso en /parkineo. La clasificación vive en ParkineoContestStandings. */
export default function ParkineoTracks({
  lang,
  state = PARKINEO_CONTEST_STATE_FALLBACK,
}: {
  lang: string
  state?: ParkineoContestState
}) {
  const es = lang === 'es'
  const { user, loading } = useAuth()
  const [artistName, setArtistName] = useState('')
  const [title, setTitle] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasPending, setHasPending] = useState(false)
  const [hasEntry, setHasEntry] = useState(false)
  const [advanced, setAdvanced] = useState(state.phase === 1)
  const contestOpen = parkineoContestOpen(state)
  const phaseLabel = parkineoContestPhaseLabel(state.phase, es)
  const labelsLine = parkineoContestLabelsLine(es)
  const [justSent, setJustSent] = useState(false)

  useEffect(() => {
    if (!user) {
      setHasPending(false)
      setHasEntry(false)
      return
    }
    let cancelled = false
    void fetch('/api/parkineo/tracks')
      .then((r) => r.json())
      .then((json: {
        data?: { status?: string; contest_phase?: number | null }[]
        contest?: { phase?: number; advanced?: boolean }
      }) => {
        if (cancelled) return
        const phase = json.contest?.phase || state.phase
        setHasPending((json.data || []).some((row) => row.status === 'pending'))
        setHasEntry(
          (json.data || []).some(
            (row) => (row.status === 'pending' || row.status === 'published') && row.contest_phase === phase,
          ),
        )
        setAdvanced(json.contest?.advanced ?? phase === 1)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [user, state.phase])

  const submit = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const prepRes = await fetch('/api/parkineo/tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'prepare',
          lang: es ? 'es' : 'en',
          artist_name: artistName,
          title,
          confirm,
          bytes: file.size,
          ext: contestFileExt(file),
          filename: file.name,
        }),
      })
      const prep = await prepRes.json()
      if (!prepRes.ok) {
        setError(prep.error || (es ? 'No se ha podido enviar.' : 'Could not send it.'))
        if (prep.code === 'pending_exists') setHasPending(true)
        if (prep.code === 'entry_exists') setHasEntry(true)
        return
      }
      const ext = contestFileExt(file)
      const put = await fetch(prep.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': ext ? parkineoTrackMime(ext) : file.type || 'audio/mpeg' },
        body: file,
      })
      if (!put.ok) {
        setError(es ? 'No se ha podido subir el archivo.' : 'The file could not be uploaded.')
        return
      }
      const commitRes = await fetch('/api/parkineo/tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'commit',
          lang: es ? 'es' : 'en',
          artist_name: artistName,
          title,
          confirm,
          path: prep.path,
        }),
      })
      const committed = await commitRes.json()
      if (!commitRes.ok) {
        setError(committed.error || (es ? 'No se ha podido enviar.' : 'Could not send it.'))
        if (committed.code === 'pending_exists') setHasPending(true)
        if (committed.code === 'entry_exists') setHasEntry(true)
        return
      }
      setHasPending(true)
      setHasEntry(true)
      setJustSent(true)
      setTitle('')
      setFile(null)
      setConfirm(false)
    } catch {
      setError(es ? 'No se ha podido enviar.' : 'Could not send it.')
    } finally {
      setBusy(false)
    }
  }


  const loginHref = `/${lang}/login?next=${encodeURIComponent(`/${lang}/parkineo#tema`)}`
  const fileExt = contestFileExt(file)
  const fileMax = fileExt ? parkineoTrackMaxBytes(fileExt) : 0
  const ready = Boolean(artistName.trim() && title.trim() && file && confirm && fileExt && file.size <= fileMax)
  const fileHint = !file
    ? null
    : !fileExt
      ? es ? 'Tiene que ser un .mp3, un .wav o un .m4a.' : 'It has to be a .mp3, a .wav or a .m4a.'
      : file.size > fileMax
        ? es ? `Pesa más de ${formatMb(fileMax)}.` : `It is over ${formatMb(fileMax)}.`
        : file.name

  return (
    <div>
      <section id="tema" className="scroll-mt-24 px-4 sm:px-6 py-12 sm:py-16 border-b-[5px] border-[var(--ink)] bg-[var(--yellow)]">
        <div className="mx-auto max-w-[1280px] grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
          <div>
            <h2 className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(26px, 4vw, 44px)', lineHeight: 0.95, letterSpacing: '-1px' }}>
              {es ? (
                <>
                  Concurso de
                  <br />
                  productores
                </>
              ) : (
                <>
                  Producers
                  <br />
                  contest
                </>
              )}
            </h2>
            <p className="mt-4 mb-0 max-w-[560px]" style={{ ...MONO, fontSize: '16px', lineHeight: 1.6 }}>
              {es
                ? `Si produces breakbeat y todavía no tienes sello, manda un tema inédito. Lo escuchamos y, si entra, suena aquí y la gente lo vota. Hay tres ganadores, todos por igual: cada uno publica en ${labelsLine}, según el acuerdo entre los sellos.`
                : `If you produce breakbeat and you are not on a label yet, send an unreleased track. We listen and, if it goes in, it plays here and people vote. There are three winners, all equal: each one is released on ${labelsLine}, as the labels agree.`}
            </p>
            <p className="mt-3 mb-0" style={{ ...MONO, fontSize: '13px', fontWeight: 700 }}>
              {es ? `Fase actual: ${phaseLabel}` : `Current phase: ${phaseLabel}`}
            </p>
            <h3 className="mt-6 mb-0" style={{ ...DISPLAY, fontSize: '16px', lineHeight: 1.2 }}>
              {es ? 'Bases' : 'Rules'}
            </h3>
            <ul className="mt-3 mb-0 pl-5 max-w-[560px]" style={{ ...MONO, fontSize: '14px', lineHeight: 1.6 }}>
              {(es
                ? [
                    'Un tema inédito de breakbeat, producido por ti.',
                    'Sin voces ni samples de otros sin permiso. Un remix con vocales con copyright no entra, tampoco en la primera fase.',
                    'Un tema por productor y fase. MP3, WAV o M4A de 1 a 15 minutos. El WAV se guarda tal cual. MP3 25 MB, M4A 50 MB, WAV 250 MB.',
                    'Lo escuchamos antes de publicarlo. Podemos no publicarlo o quitarlo.',
                    'Vota el público con su cuenta: de media estrella a cinco, de mitad en mitad. Una nota por tema y cuenta. Para votar hacen falta 20 temas guardados en los últimos 30 días, y para puntuar un tema hay que haberlo escuchado en la web al menos 30 segundos. Quien tiene un tema en el concurso no vota.',
                    'Pasan 20, luego 10, 5 y 3. En la final quedan tres ganadores, todos por igual.',
                    `Los tres finalistas se publican en sello: ${labelsLine}.`,
                    'Las fechas de cada fase se anuncian aquí. No hay un día de cierre fijo.',
                  ]
                : [
                    'One unreleased breakbeat track, produced by you.',
                    'No vocals or samples from other people without permission. A remix with copyrighted vocals does not go in, not even in the first phase.',
                    'One track per producer and phase. MP3, WAV or M4A from 1 to 15 minutes. The WAV is stored as it is. MP3 25 MB, M4A 50 MB, WAV 250 MB.',
                    'We listen before it goes public. We may choose not to publish it, or take it down.',
                    'The public votes with their account: from half a star to five, in half-star steps. One rating per track and account. Voting needs 20 tracks saved in the last 30 days, and to rate a track you need to have listened to at least 30 seconds of it on the site. Contestants do not vote.',
                    '20 go through, then 10, 5 and 3. The final leaves three winners, all equal.',
                    `The three finalists are released on a label: ${labelsLine}.`,
                    'Dates for each phase are announced here. There is no fixed closing day.',
                  ]
              ).map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
            <p className="mt-5 mb-0 flex flex-wrap gap-4" style={{ ...MONO, fontSize: '14px', fontWeight: 700 }}>
              <Link href={`/${lang}/parkineo/detalles-concurso`} className="text-[var(--red)] no-underline hover:underline">
                {es ? 'Bases completas →' : 'Full contest rules →'}
              </Link>
              <Link href={`/${lang}/parkineo/concurso`} className="text-[var(--red)] no-underline hover:underline">
                {es ? 'Ver la clasificación →' : 'See the standings →'}
              </Link>
            </p>
          </div>
          <div>
            {loading ? (
              <p className="m-0" style={MONO}>{es ? 'Cargando…' : 'Loading…'}</p>
            ) : !user ? (
              <div className="border-4 border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-7 shadow-[8px_8px_0_var(--ink)]">
                <p className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(20px, 2.6vw, 26px)', lineHeight: 1.1 }}>
                  {es ? 'Entra y manda el tema' : 'Sign in and send the track'}
                </p>
                <p className="mt-3 mb-0" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
                  {es
                    ? 'Con la misma cuenta de guardar temas. Un MP3, un WAV o un M4A, de un minuto a 15.'
                    : 'With the same account you use to save tracks. One MP3, WAV or M4A, from a minute to 15.'}
                </p>
                <Link href={loginHref} className={`${BTN} mt-5 bg-[var(--red)] text-white`} style={{ ...DISPLAY, letterSpacing: '1px' }}>
                  {es ? 'Entrar y mandar →' : 'Sign in and send →'}
                </Link>
              </div>
            ) : !contestOpen ? (
              <div className="border-4 border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-7 shadow-[8px_8px_0_var(--ink)]">
                <p className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(20px, 2.6vw, 26px)', lineHeight: 1.1 }}>
                  {es ? 'Fase cerrada' : 'Phase closed'}
                </p>
                <p className="mt-3 mb-0" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
                  {es
                    ? 'Esta fase ya no admite temas. Las fechas de la siguiente se anuncian en esta página.'
                    : 'This phase is no longer accepting tracks. Dates for the next one are announced on this page.'}
                </p>
              </div>
            ) : !advanced ? (
              <div className="border-4 border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-7 shadow-[8px_8px_0_var(--ink)]">
                <p className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(20px, 2.6vw, 26px)', lineHeight: 1.1 }}>
                  {es ? 'Esta fase es para quien ha pasado' : 'This phase is for those who went through'}
                </p>
                <p className="mt-3 mb-0" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
                  {es
                    ? 'Solo mandan tema nuevo quienes han pasado el corte. La clasificación está en la página del concurso.'
                    : 'Only producers who made the cut send a new track. The standings are on the contest page.'}
                </p>
              </div>
            ) : hasPending ? (
              <div className="border-4 border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-7 shadow-[8px_8px_0_var(--ink)]">
                <p className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(20px, 2.6vw, 26px)', lineHeight: 1.1 }}>
                  {justSent ? (es ? 'Tema en cola' : 'Track in the queue') : es ? 'Ya tienes uno en cola' : 'You already have one in the queue'}
                </p>
                <p className="mt-3 mb-0" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
                  {es
                    ? 'Lo escuchamos antes de publicarlo. El estado está en tu cuenta. Es un tema por productor y fase: si no entra, podrás mandar otro.'
                    : 'We listen before it goes public. The status is in your account. It is one track per producer and phase: if it does not go in, you can send another.'}
                </p>
                <Link href={`/${lang}/mi-cuenta/parkineo`} className="mt-4 inline-block text-[var(--red)]" style={{ ...MONO, fontWeight: 700 }}>
                  {es ? 'Ver mi cuenta →' : 'See my account →'}
                </Link>
              </div>
            ) : hasEntry ? (
              <div className="border-4 border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-7 shadow-[8px_8px_0_var(--ink)]">
                <p className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(20px, 2.6vw, 26px)', lineHeight: 1.1 }}>
                  {es ? 'Ya estás en el concurso' : 'You are in the contest'}
                </p>
                <p className="mt-3 mb-0" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
                  {es
                    ? 'Tu tema ya está publicado y se puede votar en esta fase. Es uno por productor y fase. Pásalo para que lo voten.'
                    : 'Your track is published and can be voted on in this phase. It is one per producer. Share it so people vote.'}
                </p>
              </div>
            ) : (
              <form
                className="border-4 border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-7 shadow-[8px_8px_0_var(--ink)]"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!busy && ready) void submit()
                }}
              >
                <h3 className="m-0" style={{ ...DISPLAY, fontSize: '22px', lineHeight: 1.1 }}>
                  {es ? 'Manda tu tema al concurso' : 'Send your track to the contest'}
                </h3>
                <label className="mt-4 block" style={{ ...MONO, fontSize: '12px', fontWeight: 700 }}>
                  {es ? 'Tu nombre' : 'Your name'}
                  <input
                    value={artistName}
                    onChange={(e) => setArtistName(e.target.value)}
                    maxLength={60}
                    required
                    className="mt-1 w-full border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3 py-2"
                    style={{ ...MONO, fontSize: '15px', fontWeight: 400 }}
                  />
                </label>
                <label className="mt-4 block" style={{ ...MONO, fontSize: '12px', fontWeight: 700 }}>
                  {es ? 'Título del tema' : 'Track title'}
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={120}
                    required
                    className="mt-1 w-full border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3 py-2"
                    style={{ ...MONO, fontSize: '15px', fontWeight: 400 }}
                  />
                </label>
                <label className="mt-4 block" style={{ ...MONO, fontSize: '12px', fontWeight: 700 }}>
                  {es ? 'Archivo' : 'File'}
                  <input
                    type="file"
                    accept={TRACK_ACCEPT}
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="mt-1 block w-full"
                    style={{ ...MONO, fontSize: '14px', fontWeight: 400 }}
                  />
                  <span className="mt-1 block font-normal">
                    {es
                      ? 'En el móvil, ábrelo desde Archivos. MP3, WAV o M4A. El WAV se guarda tal cual, sin convertirlo.'
                      : 'On a phone, pick it from Files. MP3, WAV or M4A. The WAV is stored as it is, with no conversion.'}
                  </span>
                  {fileHint ? <span className="mt-1 block font-normal">{fileHint}</span> : null}
                </label>
                <label className="mt-5 flex items-start gap-3 cursor-pointer" style={{ ...MONO, fontSize: '13px', lineHeight: 1.5 }}>
                  <input
                    type="checkbox"
                    checked={confirm}
                    onChange={(e) => setConfirm(e.target.checked)}
                    className="mt-[2px] h-5 w-5 shrink-0 accent-[var(--red)]"
                  />
                  <span>
                    {es
                      ? 'Este tema lo he producido yo, es breakbeat y es inédito. No lleva voces ni samples de otros sin permiso. Acepto las bases del concurso. Optimal Breaks puede escucharlo y, si entra, publicarlo aquí para que se vote. Puede no publicarlo o quitarlo.'
                      : 'I produced this track, it is breakbeat and it is unreleased. It has no vocals or samples from other people without permission. I accept the contest rules. Optimal Breaks may listen to it and, if it goes in, publish it here so people can vote. They may choose not to publish it, or take it down.'}
                  </span>
                </label>
                {error ? (
                  <p role="alert" className="mt-4 mb-0 p-3 bg-[var(--red)] text-white" style={{ ...MONO, fontSize: '13px' }}>{error}</p>
                ) : null}
                <button
                  type="submit"
                  disabled={busy || !ready}
                  className={`${BTN} mt-5 w-full sm:w-auto bg-[var(--red)] text-white cursor-pointer`}
                  style={{ ...DISPLAY, letterSpacing: '1px' }}
                >
                  {busy ? (es ? 'Subiendo el tema…' : 'Uploading the track…') : es ? 'Mandar tema' : 'Send track'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
