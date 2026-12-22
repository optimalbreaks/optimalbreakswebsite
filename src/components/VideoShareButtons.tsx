// ============================================
// OPTIMAL BREAKS — Botones R / F (vídeo para Instagram / Facebook)
//
// Solo admins (el que lo monta decide). Genérico: recibe cómo generar el vídeo
// y cómo escribir el texto del post, y se encarga del estado, el progreso, el
// portapapeles y el compartir/descargar:
//  · R → vídeo vertical 1080×1920. En móvil, si el render termina sin gesto del
//    usuario, queda «↗ R» y el segundo toque comparte y copia el texto (iOS lo exige).
//  · F → vídeo horizontal 1920×1080: se descarga y copia el texto con el enlace.
// El texto (GPT‑5.6, con plantilla de respaldo) se pide a la vez que se dibuja el vídeo.
// Lo usan las sesiones y el blog (ShareButtons), el Top 100 y cada semana de New Releases.
// Con `audio` (resumen de /topreleases), R y F abren antes el selector de fragmento
// (`AudioSegmentPicker`), como los temas, y el vídeo sale con ese audio.
// ============================================

'use client'

import { useRef, useState } from 'react'
import {
  copyShareLink,
  downloadShareBlob,
  reportShareVideo,
  shareFileOrDownload,
  shareNeedsSecondTap,
  shareNotice,
} from '@/lib/share-track'
import type { ReelFormat, ReelResult } from '@/lib/reel-renderer'
import { lastShareCaptionSource, type SharePlatform } from '@/lib/share-caption'
import { stitchShareSegments, unlockAudioContext, type ShareAudioSegment } from '@/lib/share-audio'
import type { Locale } from '@/lib/i18n-config'
import AudioSegmentPicker from './AudioSegmentPicker'

type VideoState = 'idle' | 'busy' | 'ready' | 'done' | 'error'

export interface VideoShareButtonsProps {
  lang: string
  /** Título para `navigator.share`. */
  title: string
  /** Prefijo del archivo descargado: `optimal-breaks-<fileBase>-reel.mp4`. */
  fileBase: string
  /** Qué se comparte, para los tooltips («del Top 100», «de esta semana»…). */
  what: { es: string; en: string }
  makeVideo: (format: ReelFormat, onProgress: (ratio: number) => void, audio: ShareAudioSegment | null) => Promise<ReelResult>
  makeCaption: (platform: SharePlatform) => Promise<string>
  /** Tema que suena (URL del mismo origen) y segundos = duración del vídeo. Abre el selector. */
  audio?: { src: string; key: string; label: string; seconds: number } | null
  /**
   * Varios temas, un selector detrás de otro (el día, hasta 8 destacados).
   * Cada `seconds` es el trozo de esa card; `at` es el segundo en que entra en el vídeo.
   */
  clips?: { src: string; key: string; label: string; seconds: number; at: number; total: number; echo?: number }[] | null
  /**
   * El vídeo ya lleva audio propio. No abre el selector.
   * Sustituye el aviso «sin audio».
   */
  audioHint?: { es: string; en: string } | null
  /** `light` = sobre papel claro (borde de tinta). Por defecto, botón oscuro como el resto de compartir. */
  tone?: 'dark' | 'light'
  /** La R baja un vídeo ya hecho (con su música): no abre el selector. La F sigue igual. */
  reelReady?: boolean
}

export default function VideoShareButtons({ lang, title, fileBase, what, makeVideo, makeCaption, audio, clips, audioHint, tone = 'dark', reelReady }: VideoShareButtonsProps) {
  const es = lang === 'es'
  const film = clips && clips.length > 0 ? clips : null
  const pickable = film ? film.filter((c) => c.echo == null) : []
  const queue = pickable.length > 0 ? pickable : null
  const [picker, setPicker] = useState<'reel' | 'fb' | null>(null)
  const [clipAt, setClipAt] = useState(0)
  const pickedRef = useRef<(ShareAudioSegment | null)[]>([])
  const [reelState, setReelState] = useState<VideoState>('idle')
  const [reelPct, setReelPct] = useState(0)
  const [reelFile, setReelFile] = useState<File | null>(null)
  const [reelCaption, setReelCaption] = useState<string | null>(null)
  const [fbState, setFbState] = useState<VideoState>('idle')
  const [fbPct, setFbPct] = useState(0)
  const busy = reelState === 'busy' || fbState === 'busy' || picker != null
  const whatTxt = es ? what.es : what.en
  const audioTxt = audio || queue
    ? (queue && queue.length > 1
        ? (es ? `eliges el fragmento de hasta ${queue.length} temas` : `you pick a fragment of up to ${queue.length} tracks`)
        : (es ? 'con el audio que elijas' : 'with the audio you pick'))
    : audioHint
      ? (es ? audioHint.es : audioHint.en)
      : es ? 'sin audio' : 'no audio'

  /**
   * Audio de un render que falló. El siguiente toque lo reutiliza: tras un
   * fallo no hay que volver a elegir los fragmentos (hasta 8 en el día).
   */
  const retryRef = useRef<{ buffer: AudioBuffer; start: number } | null>(null)
  /** Llamar de forma síncrona en el clic: el AudioContext nuevo se desbloquea con ese gesto. */
  const takeRetry = (): ShareAudioSegment | null => {
    const kept = retryRef.current
    return kept ? { ...kept, ctx: unlockAudioContext() } : null
  }

  const finish = (set: (s: VideoState) => void) => {
    set('done')
    setTimeout(() => set('idle'), 2200)
  }
  const fail = (set: (s: VideoState) => void, err: unknown, button: 'reel' | 'facebook', t0: number) => {
    console.error(`[${fileBase} ${button}]`, err)
    reportShareVideo({ es, button, what: fileBase, ms: performance.now() - t0, error: err, keptAudio: !!retryRef.current })
    set('error')
    setTimeout(() => set('idle'), 2500)
  }

  const onReel = async () => {
    if (busy && reelState !== 'ready') return
    if (reelState === 'ready' && reelFile) {
      // Toque nuevo (gesto del usuario): copiar y compartir funciona también en iOS.
      const copied = reelCaption ? await copyShareLink(reelCaption) : true
      await shareFileOrDownload(reelFile, title, reelCaption)
      setReelFile(null)
      finish(setReelState)
      if (!copied) {
        shareNotice({
          es,
          tone: 'warn',
          title: es ? 'El texto del post no se ha copiado.' : 'The post text was not copied.',
          lines: [es ? 'El navegador lo ha bloqueado. Cópialo con el botón de abajo.' : 'The browser blocked it. Copy it with the button below.'],
          copyText: reelCaption,
        })
      }
      return
    }
    const retry = takeRetry()
    if (retry) return renderReel(retry)
    // Vídeo de la fábrica ya grabado: trae su música y no hay fragmentos que elegir.
    if (queue && !reelReady) {
      pickedRef.current = []
      setClipAt(0)
      return setPicker('reel')
    }
    if (audio && !reelReady) return setPicker('reel')
    await renderReel(null)
  }

  const renderReel = async (segment: ShareAudioSegment | null) => {
    setReelState('busy')
    setReelPct(0)
    const t0 = performance.now()
    retryRef.current = segment ? { buffer: segment.buffer, start: segment.start } : null
    try {
      const captionP = makeCaption('instagram')
      captionP.catch(() => undefined)
      const video = await makeVideo('vertical', (r) => setReelPct(Math.min(99, Math.round(r * 100))), segment)
      const caption = await captionP
      retryRef.current = null
      setReelCaption(caption)
      const file = new File([video.blob], `optimal-breaks-${fileBase}-reel.${video.ext}`, { type: video.mime })
      const report = (copied: boolean | null) =>
        reportShareVideo({
          es,
          button: 'reel',
          what: fileBase,
          ms: performance.now() - t0,
          result: video,
          caption,
          copied,
          captionSource: lastShareCaptionSource(),
        })
      if (shareNeedsSecondTap(file)) {
        // El texto se copia en el segundo toque, que es un gesto nuevo.
        setReelFile(file)
        setReelState('ready')
        report(null)
        return
      }
      const copied = await copyShareLink(caption)
      await shareFileOrDownload(file, title, caption)
      finish(setReelState)
      report(copied)
    } catch (err) {
      fail(setReelState, err, 'reel', t0)
    }
  }

  const onFacebook = async () => {
    if (busy) return
    const retry = takeRetry()
    if (retry) return renderFacebook(retry)
    if (queue) {
      pickedRef.current = []
      setClipAt(0)
      return setPicker('fb')
    }
    if (audio) return setPicker('fb')
    await renderFacebook(null)
  }

  const renderFacebook = async (segment: ShareAudioSegment | null) => {
    setFbState('busy')
    setFbPct(0)
    const t0 = performance.now()
    retryRef.current = segment ? { buffer: segment.buffer, start: segment.start } : null
    try {
      const captionP = makeCaption('facebook')
      captionP.catch(() => undefined)
      const video = await makeVideo('horizontal', (r) => setFbPct(Math.min(99, Math.round(r * 100))), segment)
      const caption = await captionP
      retryRef.current = null
      downloadShareBlob(video.blob, `optimal-breaks-${fileBase}-facebook.${video.ext}`)
      // Sin gesto reciente el navegador puede negarse a copiar: el aviso trae el botón.
      const copied = await copyShareLink(caption)
      finish(setFbState)
      reportShareVideo({
        es,
        button: 'facebook',
        what: fileBase,
        ms: performance.now() - t0,
        result: video,
        caption,
        copied,
        captionSource: lastShareCaptionSource(),
      })
    } catch (err) {
      fail(setFbState, err, 'facebook', t0)
    }
  }

  const finishQueue = (kind: 'reel' | 'fb', taken: (ShareAudioSegment | null)[]) => {
    let pi = 0
    const segments = (film ?? []).map((c) => (c.echo != null ? taken[c.echo] ?? null : taken[pi++] ?? null))
    const stitched = film
      ? stitchShareSegments(film[0].total, film.map((c) => ({ at: c.at, seconds: c.seconds })), segments)
      : taken[0] ?? null
    setPicker(null)
    setClipAt(0)
    if (kind === 'reel') void renderReel(stitched)
    else void renderFacebook(stitched)
  }

  /** «Generar» en el selector: sigue el botón que lo abrió, con ese fragmento. */
  const onPickerConfirm = (segment: ShareAudioSegment | null) => {
    const kind = picker
    if (!kind) return
    if (queue) {
      const taken = [...pickedRef.current, segment]
      pickedRef.current = taken
      if (taken.length < queue.length) {
        setClipAt(taken.length)
        return
      }
      finishQueue(kind, taken)
      return
    }
    setPicker(null)
    if (kind === 'reel') void renderReel(segment)
    else void renderFacebook(segment)
  }

  const closePicker = () => {
    pickedRef.current.forEach((s) => {
      if (s?.ctx) void s.ctx.close().catch(() => undefined)
    })
    pickedRef.current = []
    setClipAt(0)
    setPicker(null)
  }

  const activeClip = queue?.[clipAt]

  const cls = (st: VideoState) =>
    `inline-flex items-center justify-center h-9 min-w-9 px-3 border-2 transition-all duration-150 cursor-pointer disabled:cursor-wait ${
      st === 'done' || st === 'ready'
        ? 'bg-[var(--acid)] border-[var(--acid)] text-white'
        : st === 'error'
          ? 'bg-[var(--red)] border-[var(--red)] text-white'
          : tone === 'light'
            ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--red)] hover:border-[var(--red)] hover:text-white'
            : 'border-white/30 bg-[var(--ink)] text-white/80 hover:border-white hover:text-white'
    }`
  const style = {
    fontFamily: "'Courier Prime', monospace",
    fontWeight: 700,
    fontSize: '11px',
    letterSpacing: '1px',
  } as const

  return (
    <>
      <button
        type="button"
        onClick={onReel}
        disabled={busy && reelState !== 'ready'}
        className={cls(reelState)}
        style={style}
        title={
          reelState === 'done'
            ? es
              ? 'Reel listo · texto del post copiado: pégalo en Instagram'
              : 'Reel ready · post text copied: paste it in Instagram'
            : reelState === 'ready'
              ? es
                ? 'Reel listo: toca para compartir (se copia el texto del post)'
                : 'Reel ready: tap to share (post text gets copied)'
              : reelState === 'error'
                ? es
                  ? 'No se pudo generar el reel'
                  : 'Could not generate the reel'
                : reelReady
                  ? es
                    ? `Reel de Instagram ${whatTxt}: baja el vídeo que ha grabado la fábrica, con su música, y copia el texto del post`
                    : `Instagram Reel ${whatTxt}: download the video made by the factory, with its music, and copy the post text`
                  : es
                    ? `Reel de Instagram ${whatTxt} (${audioTxt}): genera el vídeo y copia el texto del post`
                    : `Instagram Reel ${whatTxt} (${audioTxt}): generate video and copy the post text`
        }
        aria-label={es ? 'Reel de Instagram' : 'Instagram Reel'}
      >
        {reelState === 'busy' ? `${reelPct}%` : reelState === 'ready' ? '↗ R' : reelState === 'done' ? '✓ R' : reelState === 'error' ? '✕' : 'R'}
      </button>
      <button
        type="button"
        onClick={onFacebook}
        disabled={busy}
        className={cls(fbState)}
        style={style}
        title={
          fbState === 'done'
            ? es
              ? 'Vídeo descargado · texto del post copiado: pégalo en Facebook'
              : 'Video downloaded · post text copied: paste it in Facebook'
            : fbState === 'error'
              ? es
                ? 'No se pudo generar el vídeo'
                : 'Could not generate the video'
              : es
                ? `Vídeo horizontal ${whatTxt} para Facebook (${audioTxt}): descarga el MP4 y copia el texto del post`
                : `Horizontal video ${whatTxt} for Facebook (${audioTxt}): download MP4 and copy the post text`
        }
        aria-label={es ? 'Vídeo para Facebook' : 'Facebook video'}
      >
        {fbState === 'busy' ? `${fbPct}%` : fbState === 'done' ? '✓ F' : fbState === 'error' ? '✕' : 'F'}
      </button>
      {picker && (activeClip || audio) ? (
        <AudioSegmentPicker
          key={activeClip ? `${activeClip.key}:${clipAt}` : audio?.key}
          lang={(es ? 'es' : 'en') as Locale}
          audioUrl={(activeClip ?? audio)!.src}
          segmentKey={(activeClip ?? audio)!.key}
          segmentSec={(activeClip ?? audio)!.seconds}
          trackTitle={
            activeClip && queue && queue.length > 1
              ? `${clipAt + 1}/${queue.length} · ${activeClip.label}`
              : (activeClip ?? audio)!.label
          }
          confirmLabel={
            activeClip && queue && clipAt < queue.length - 1
              ? (es ? `Siguiente (${clipAt + 1}/${queue.length})` : `Next (${clipAt + 1}/${queue.length})`)
              : picker === 'reel'
                ? (es ? 'Generar reel' : 'Generate reel')
                : es ? 'Generar vídeo' : 'Generate video'
          }
          onConfirm={onPickerConfirm}
          onCancel={closePicker}
        />
      ) : null}
    </>
  )
}
