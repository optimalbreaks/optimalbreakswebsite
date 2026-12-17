'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'
import { usePreviewAudioGated } from '@/hooks/useGatedDeckAudio'
import type { PreviewTrack } from '@/components/DeckAudioProvider'
import {
  formatTrackLength,
  PARKINEO_CONTEST,
  PARKINEO_TRACK_MAX_BYTES,
  parkineoContestCloseLabel,
  parkineoContestOpen,
  parkineoInContest,
  parkineoTrackCycleLabel,
  type ParkineoTrackPublic,
} from '@/lib/parkineo-tracks'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, textTransform: 'uppercase' } as const
const BTN =
  'inline-block border-[3px] border-[var(--ink)] px-5 py-3 no-underline shadow-[4px_4px_0_var(--ink)] transition-transform hover:-translate-x-[2px] hover:-translate-y-[2px] hover:shadow-[6px_6px_0_var(--ink)] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-x-0 disabled:hover:translate-y-0 disabled:hover:shadow-[4px_4px_0_var(--ink)]'

const PARKINEO_QUEUE = 'parkineo'

function parkineoPreviewItem(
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
    originPath: `/${lang}/parkineo`,
    ...(count ? { parkineoTrackId: track.id } : {}),
  }
}

export function ParkineoTrackPlayButton({
  trackId,
  title,
  artist = '',
  queue,
  groupKey,
}: {
  trackId: string
  title: string
  artist?: string
  /** Cola completa. Sin ella suena solo este tema y no cuenta como escucha. */
  queue?: PreviewTrack[]
  groupKey?: string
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
      className="border-[3px] border-[var(--ink)] bg-[var(--red)] text-white px-3 py-2 cursor-pointer"
      style={{ ...DISPLAY, fontSize: '13px', letterSpacing: '0.5px' }}
    >
      {isActive && previewPlaying ? '❚❚' : '▶'}
    </button>
  )
}

export default function ParkineoTracks({
  lang,
  tracks,
}: {
  lang: string
  tracks: ParkineoTrackPublic[]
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
  const contestOpen = parkineoContestOpen()
  const closeLabel = parkineoContestCloseLabel(es)
  const [justSent, setJustSent] = useState(false)
  const [marked, setMarked] = useState<Set<string>>(new Set())
  const queue = useMemo(
    () => tracks.map((track) => parkineoPreviewItem(
      { id: track.id, title: track.title, artist: track.artist_name, slug: track.slug },
      lang,
      true,
    )),
    [tracks, lang],
  )

  useEffect(() => {
    if (!user) {
      setHasPending(false)
      setHasEntry(false)
      setMarked(new Set())
      return
    }
    let cancelled = false
    void fetch('/api/parkineo/tracks')
      .then((r) => r.json())
      .then((json: { data?: { status?: string; created_at?: string }[]; votes?: string[] }) => {
        if (cancelled) return
        setHasPending((json.data || []).some((row) => row.status === 'pending'))
        setHasEntry(
          (json.data || []).some(
            (row) => (row.status === 'pending' || row.status === 'published') && parkineoInContest(row.created_at),
          ),
        )
        setMarked(new Set(json.votes || []))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [user])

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
        }),
      })
      const prep = await prepRes.json()
      if (!prepRes.ok) {
        setError(prep.error || (es ? 'No se ha podido enviar.' : 'Could not send it.'))
        if (prep.code === 'pending_exists') setHasPending(true)
        if (prep.code === 'entry_exists') setHasEntry(true)
        return
      }
      const put = await fetch(prep.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'audio/mpeg' },
        body: file,
      })
      if (!put.ok) {
        setError(es ? 'No se ha podido subir el MP3.' : 'The MP3 could not be uploaded.')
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

  const toggleMark = async (id: string) => {
    if (!user) return
    const was = marked.has(id)
    setMarked((prev) => {
      const next = new Set(prev)
      if (was) next.delete(id)
      else next.add(id)
      return next
    })
    const res = await fetch('/api/parkineo/tracks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'vote', id }),
    })
    if (!res.ok) {
      setMarked((prev) => {
        const next = new Set(prev)
        if (was) next.add(id)
        else next.delete(id)
        return next
      })
    }
  }

  const loginHref = `/${lang}/login?next=${encodeURIComponent(`/${lang}/parkineo#tema`)}`
  const ready = artistName.trim() && title.trim() && file && confirm && file.size <= PARKINEO_TRACK_MAX_BYTES
  const fileHint = !file
    ? null
    : file.size > PARKINEO_TRACK_MAX_BYTES
      ? es ? 'Pesa más de 25 MB.' : 'It is over 25 MB.'
      : !file.name.toLowerCase().endsWith('.mp3')
        ? es ? 'Tiene que ser un .mp3.' : 'It has to be a .mp3.'
        : file.name

  return (
    <div>
      <section id="tema" className="scroll-mt-24 px-4 sm:px-6 py-12 sm:py-16 border-b-[5px] border-[var(--ink)] bg-[var(--yellow)]">
        <div className="mx-auto max-w-[1280px] grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
          <div>
            <h2 className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(26px, 4vw, 44px)', lineHeight: 0.95, letterSpacing: '-1px' }}>
              {es ? `Concurso: tu tema en ${PARKINEO_CONTEST.label}` : `Contest: your track on ${PARKINEO_CONTEST.label}`}
            </h2>
            <p className="mt-4 mb-0 max-w-[560px]" style={{ ...MONO, fontSize: '16px', lineHeight: 1.6 }}>
              {es
                ? `Si produces breakbeat y todavía no tienes sello, manda un tema inédito. Lo escuchamos y, si entra, suena aquí y la gente lo vota con el corazón. El tema con más votos al cierre se publica en ${PARKINEO_CONTEST.label}, sello español.`
                : `If you produce breakbeat and you are not on a label yet, send an unreleased track. We listen and, if it goes in, it plays here and people vote for it with the heart. The track with the most votes at the close is released on ${PARKINEO_CONTEST.label}, a Spanish label.`}
            </p>
            <h3 className="mt-6 mb-0" style={{ ...DISPLAY, fontSize: '16px', lineHeight: 1.2 }}>
              {es ? 'Bases' : 'Rules'}
            </h3>
            <ul className="mt-3 mb-0 pl-5 max-w-[560px]" style={{ ...MONO, fontSize: '14px', lineHeight: 1.6 }}>
              {(es
                ? [
                    'Un tema inédito de breakbeat, producido por ti.',
                    'Uno por productor. MP3 de 1 a 15 minutos, 25 MB como mucho.',
                    'Lo escuchamos antes de publicarlo. Podemos no publicarlo o quitarlo.',
                    'Vota el público con su cuenta: un voto por tema y cuenta.',
                    `Se puede mandar y votar hasta el ${closeLabel}, a las 23:59 (hora de Madrid).`,
                    `Gana el tema con más votos al cierre. Su publicación en ${PARKINEO_CONTEST.label} se cierra con el sello y con su autor.`,
                  ]
                : [
                    'One unreleased breakbeat track, produced by you.',
                    'One per producer. MP3 from 1 to 15 minutes, 25 MB at most.',
                    'We listen before it goes public. We may choose not to publish it, or take it down.',
                    'The public votes with their account: one vote per track and account.',
                    `You can send and vote until ${closeLabel}, 23:59 (Madrid time).`,
                    `The track with the most votes at the close wins. Its release on ${PARKINEO_CONTEST.label} is agreed with the label and its author.`,
                  ]
              ).map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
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
                    ? 'Con la misma cuenta de guardar temas. Un MP3, de un minuto a 15.'
                    : 'With the same account you use to save tracks. One MP3, from a minute to 15.'}
                </p>
                <Link href={loginHref} className={`${BTN} mt-5 bg-[var(--red)] text-white`} style={{ ...DISPLAY, letterSpacing: '1px' }}>
                  {es ? 'Entrar y mandar →' : 'Sign in and send →'}
                </Link>
              </div>
            ) : !contestOpen ? (
              <div className="border-4 border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-7 shadow-[8px_8px_0_var(--ink)]">
                <p className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(20px, 2.6vw, 26px)', lineHeight: 1.1 }}>
                  {es ? 'Concurso cerrado' : 'Contest closed'}
                </p>
                <p className="mt-3 mb-0" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
                  {es
                    ? `Se cerró el ${closeLabel}. Ya no se pueden mandar temas ni votar. Pronto contamos quién gana.`
                    : `It closed on ${closeLabel}. Tracks can no longer be sent and voting is over. We will announce the winner soon.`}
                </p>
              </div>
            ) : hasPending ? (
              <div className="border-4 border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-7 shadow-[8px_8px_0_var(--ink)]">
                <p className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(20px, 2.6vw, 26px)', lineHeight: 1.1 }}>
                  {justSent ? (es ? 'Tema en cola' : 'Track in the queue') : es ? 'Ya tienes uno en cola' : 'You already have one in the queue'}
                </p>
                <p className="mt-3 mb-0" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
                  {es
                    ? 'Lo escuchamos antes de publicarlo. El estado está en tu cuenta. El concurso es de un tema por productor: si no entra, podrás mandar otro.'
                    : 'We listen before it goes public. The status is in your account. The contest is one track per producer: if it does not go in, you can send another.'}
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
                    ? `Tu tema ya está publicado y se puede votar hasta el ${closeLabel}. Es uno por productor. Pásalo para que lo voten.`
                    : `Your track is published and can be voted on until ${closeLabel}. It is one per producer. Share it so people vote.`}
                </p>
              </div>
            ) : (
              <form
                className="border-4 border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-7 shadow-[8px_8px_0_var(--ink)]"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!busy && ready && file?.name.toLowerCase().endsWith('.mp3')) void submit()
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
                  MP3
                  <input
                    type="file"
                    accept=".mp3,audio/mpeg"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="mt-1 block w-full"
                    style={{ ...MONO, fontSize: '14px', fontWeight: 400 }}
                  />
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
                      ? 'Este tema lo he producido yo, es breakbeat y es inédito. Acepto las bases del concurso. Optimal Breaks puede escucharlo y, si entra, publicarlo aquí para que se vote. Puede no publicarlo o quitarlo.'
                      : 'I produced this track, it is breakbeat and it is unreleased. I accept the contest rules. Optimal Breaks may listen to it and, if it goes in, publish it here so people can vote. They may choose not to publish it, or take it down.'}
                  </span>
                </label>
                {error ? (
                  <p role="alert" className="mt-4 mb-0 p-3 bg-[var(--red)] text-white" style={{ ...MONO, fontSize: '13px' }}>{error}</p>
                ) : null}
                <button
                  type="submit"
                  disabled={busy || !ready || !file?.name.toLowerCase().endsWith('.mp3')}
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

      <section id="temas" className="scroll-mt-24 px-4 sm:px-6 py-12 sm:py-16 border-b-[5px] border-[var(--ink)]">
        <div className="mx-auto max-w-[1280px]">
          <h2 className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(26px, 4vw, 44px)', lineHeight: 1, letterSpacing: '-1px' }}>
            {es ? 'Los temas' : 'The tracks'}
            {tracks.length > 0 ? (
              <span className="ml-3 border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-2 py-1 align-middle" style={{ ...MONO, fontSize: '13px', fontWeight: 700 }}>
                {tracks.length}
              </span>
            ) : null}
          </h2>
          <p className="mt-4 mb-0 max-w-[620px]" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
            {contestOpen
              ? es
                ? `Vota con el corazón los que te gusten. El que más votos tenga el ${closeLabel} se publica en ${PARKINEO_CONTEST.label}.`
                : `Vote with the heart for the ones you like. The one with the most votes on ${closeLabel} is released on ${PARKINEO_CONTEST.label}.`
              : es
                ? 'La votación del concurso está cerrada.'
                : 'Contest voting is closed.'}
          </p>
          {tracks.length === 0 ? (
            <p className="mt-4 mb-0 max-w-[560px]" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
              {es ? 'Todavía no hay temas publicados. El primero puede ser el tuyo.' : 'No tracks published yet. The first one can be yours.'}
            </p>
          ) : (
            <ul className="mt-8 mb-0 p-0 list-none grid gap-4">
              {tracks.map((track) => {
                const cycle = parkineoTrackCycleLabel(track.cycle, es)
                const on = marked.has(track.id)
                return (
                  <li key={track.id} id={`tema-${track.slug}`} className="border-4 border-[var(--ink)] bg-[var(--paper)] p-4 shadow-[4px_4px_0_var(--ink)]">
                    <div className="flex flex-wrap items-center gap-3">
                      <ParkineoTrackPlayButton
                        trackId={track.id}
                        title={track.title}
                        artist={track.artist_name}
                        queue={queue}
                        groupKey={PARKINEO_QUEUE}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="m-0" style={{ ...DISPLAY, fontSize: '18px', lineHeight: 1.15 }}>
                          {track.title}
                        </p>
                        <p className="mt-1 mb-0" style={{ ...MONO, fontSize: '13px' }}>
                          {track.artist_name}
                          {' · '}
                          {formatTrackLength(track.duration_seconds)}
                          {cycle ? ` · ${cycle}` : ''}
                        </p>
                      </div>
                      {user ? (
                        <button
                          type="button"
                          onClick={() => void toggleMark(track.id)}
                          disabled={!contestOpen}
                          aria-pressed={on}
                          className={`border-[3px] border-[var(--ink)] px-3 py-2 cursor-pointer ${on ? 'bg-[var(--red)] text-white' : 'bg-[var(--paper)]'}`}
                          style={{ ...MONO, fontWeight: 700, fontSize: '13px' }}
                        >
                          {on ? (es ? '♥ Votado' : '♥ Voted') : es ? '♡ Votar' : '♡ Vote'}
                        </button>
                      ) : (
                        <Link href={loginHref} className="border-[3px] border-[var(--ink)] px-3 py-2 text-[var(--ink)] no-underline" style={{ ...MONO, fontWeight: 700, fontSize: '13px' }}>
                          {es ? '♡ Votar' : '♡ Vote'}
                        </Link>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
