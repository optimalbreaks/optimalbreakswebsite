// ============================================
// OPTIMAL BREAKS — Track Share Button (compact)
// Un solo botón por fila de chart / saved track / beatport top. Prioriza
// `navigator.share` (móvil nativo) y cae a `clipboard` con feedback "✓".
// Para páginas de detalle (artista/sello/mix) seguimos usando el bloque
// grande X/WA/FB: `src/components/ShareButtons.tsx`.
//
// Tres modos de uso:
//  1) Charts (40 Breaks / New Releases): `source` + `trackId` + `weekDate`.
//  2) Top Beatport en ficha (artista/sello) o cualquier link interno ya
//     construido: `path` directo (p.ej. `/es/artists/prodigy?play=beatport:123456`).
//  3) URL absoluta externa (beatport_top sin contexto OB interno): `externalUrl`.
//     Vinilos y chart/featured usan path en optimalbreaks.com vía `path`.
//     Beatport Top también genera story IG (`play=beatport:<id>` + snapshot).
//
// Admins y artistas con ficha reclamada ven además «IG» (Story), «R» (reel
// vertical MP4 para Instagram) y «F» (vídeo horizontal 16:9 para Facebook,
// solo descarga). Solo el admin ve detrás un círculo rojo con X blanca,
// del mismo tamaño que Spotify / TIDAL / Beatport: quita el tema de la web.
// Si el tema tiene preview, los tres llevan su audio: antes
// de generar se elige el fragmento de 30 s en `AudioSegmentPicker` (el mismo
// para los tres). Sin preview: Story en imagen con aviso y vídeos mudos.
// Los vídeos se renderizan en el navegador con `src/lib/reel-renderer.ts`.
// ============================================

'use client'

import { aiShareCaption, buildGiftVideoCaption, captionWithMentions, ensureCaptionHashtags, lastShareCaptionSource } from '@/lib/share-caption'
import { GIFT_IG_ARTIST, GIFT_IG_SITE } from '@/lib/gift-download'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '@/components/AuthProvider'
import { logShare } from '@/lib/track-play-log'
import AudioSegmentPicker from '@/components/AudioSegmentPicker'
import { SHARE_SEGMENT_SEC, type ShareAudioSegment } from '@/lib/share-audio'
import type { Locale } from '@/lib/i18n-config'
import {
  appendTrackStoryMeta,
  buildAbsoluteShareUrl,
  buildVideoCaption,
  buildTrackSharePath,
  copyShareLink,
  downloadShareBlob,
  extractBeatportTrackId,
  notifyTrackRemoved,
  parsePlayParam,
  releaseBadge,
  reportShareVideo,
  shareFileOrDownload,
  shareNeedsSecondTap,
  shareNotice,
  shareTimeout,
  storyFromSharePath,
  type TrackStoryMeta,
} from '@/lib/share-track'

interface BaseProps {
  lang: Locale
  /** Texto que se muestra en el prompt nativo (móvil). Típicamente "Título — Artistas". */
  shareTitle: string
  /** `lg` = botón cuadrado del mini reproductor (mismo tacto que play/pause). */
  size?: 'sm' | 'lg'
  /** Fallback de la story IG para Beatport Top (snapshot) si el Top 10 ya rotó. */
  storyMeta?: TrackStoryMeta
}

interface ChartModeProps extends BaseProps {
  source: 'chart' | 'featured'
  trackId: string
  /** Fecha ISO (YYYY-MM-DD) de la edición del chart a la que pertenece. */
  weekDate: string
  path?: never
  externalUrl?: never
}

interface PathModeProps extends BaseProps {
  /** Path relativo ya listo (empezando por '/'). */
  path: string
  source?: never
  trackId?: never
  weekDate?: never
  externalUrl?: never
}

interface ExternalUrlModeProps extends BaseProps {
  /** URL absoluta (http(s)://…). Se copia/comparte tal cual sin prefijar SITE_URL. */
  externalUrl: string
  source?: never
  trackId?: never
  weekDate?: never
  path?: never
}

type Props = ChartModeProps | PathModeProps | ExternalUrlModeProps

/** Datos del tema de `/api/og/story?format=json` (los usan los tres vídeos). */
type VideoData = {
  title: string
  artists: string
  meta: string
  kicker: string
  artwork: string | null
  /** Había carátula y el servidor no pudo bajarla: se avisa al terminar. */
  artworkFailed?: boolean
  bpm?: number
  releaseDate?: string | null
  label?: string | null
  musicKey?: string | null
  year?: number | null
  /** URL del mismo origen del audio del tema; null = sin preview (vídeo mudo). */
  audio?: string | null
  /** Exclusiva: el tema entero está en la web. El reel lo dice en el centro. */
  fullTrack?: boolean
  /**
   * Solo el regalo de Woter. R y F usan la pieza propia (`animGift`) y el
   * fragmento dura lo que el vídeo, no los 30 s de un tema.
   */
  giftTracks?: { title: string; artists: string; artwork: string | null; gift: boolean }[] | null
  lang: 'en'
}

function resolveFullUrl(props: Props): string {
  if ('externalUrl' in props && props.externalUrl) {
    return buildAbsoluteShareUrl(props.externalUrl)
  }
  if ('path' in props && props.path) {
    return buildAbsoluteShareUrl(props.path)
  }
  return buildAbsoluteShareUrl(
    buildTrackSharePath(props.lang, props.source!, props.trackId!, props.weekDate!),
  )
}

/**
 * Valor `play=` (chart:<id> / featured:<id> / vinyl:<id> / beatport:<id>)
 * para pedir la imagen de Story a `/api/og/story`. Beatport Top resuelve
 * por ficha (`from=artists|labels/slug`) o por `storyMeta` (snapshot).
 */
function resolveStoryPlayParam(props: Props): string | null {
  if ('source' in props && props.source && props.trackId) {
    return `${props.source}:${props.trackId}`
  }
  if ('path' in props && props.path) {
    const query = props.path.split('?')[1]
    if (!query) return null
    const parsed = parsePlayParam(new URLSearchParams(query).get('play'))
    if (parsed?.kind === 'track') return `${parsed.source}:${parsed.id}`
    if (parsed?.kind === 'vinyl') return `vinyl:${parsed.id}`
    if (parsed?.kind === 'beatport') return `beatport:${parsed.id}`
  }
  if ('externalUrl' in props && props.externalUrl) {
    const bpId = extractBeatportTrackId(props.externalUrl)
    if (bpId) return `beatport:${bpId}`
  }
  return null
}

export default function TrackShareButton(props: Props) {
  const [copied, setCopied] = useState(false)
  const [storyState, setStoryState] = useState<'idle' | 'busy' | 'ready' | 'done'>('idle')
  const [storyPct, setStoryPct] = useState(0)
  /** Story ya generada a la espera del 2.º toque (ver `shareNeedsSecondTap`). */
  const [storyFile, setStoryFile] = useState<File | null>(null)
  /** Selector de fragmento abierto: qué botón lo pidió y con qué datos. */
  const [picker, setPicker] = useState<{
    kind: 'story' | 'reel' | 'fb'
    data: VideoData
    audioUrl: string
    segmentSec?: number
  } | null>(null)
  const videoDataRef = useRef<{ play: string; p: Promise<VideoData> } | null>(null)
  const [reelState, setReelState] = useState<'idle' | 'busy' | 'ready' | 'done' | 'error'>('idle')
  const [reelPct, setReelPct] = useState(0)
  // Render de ~10 s: al terminar, el gesto del clic ya caducó y el navegador
  // rechaza `navigator.share`. Guardamos el vídeo y pedimos un 2.º toque.
  const [reelFile, setReelFile] = useState<File | null>(null)
  /** Texto del post del reel (se copia al compartir; ver `buildVideoCaption`). */
  const [reelCaption, setReelCaption] = useState<string | null>(null)
  const [fbState, setFbState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const [fbPct, setFbPct] = useState(0)
  // Un solo render a la vez (el renderer usa un lienzo por formato).
  const videoBusy = reelState === 'busy' || fbState === 'busy'
  const { isAdmin, isClaimedArtist } = useAuth()
  const es = props.lang === 'es'
  const fullUrl = resolveFullUrl(props)
  // IG, R y F: admin o artista con ficha reclamada. El resto de la web no los ve.
  const storyPlay = isAdmin || isClaimedArtist ? resolveStoryPlayParam(props) : null
  // X: solo el admin. Quita el tema de la web; el pase de Beatport no lo vuelve a meter.
  const removePlay = isAdmin ? resolveStoryPlayParam(props) : null
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [removeState, setRemoveState] = useState<'idle' | 'busy' | 'error'>('idle')
  const [removeError, setRemoveError] = useState('')
  const anyBusy = videoBusy || storyState === 'busy' || picker != null || removeState === 'busy'

  /** Query común de `/api/og/story` (Story PNG y datos del reel). */
  function storyParams(play: string): URLSearchParams {
    const params = new URLSearchParams({ play, lang: props.lang })
    const from = 'path' in props ? storyFromSharePath(props.path) : null
    if (from) params.set('from', from)
    appendTrackStoryMeta(params, props.storyMeta)
    return params
  }

  /** El enlace del tema se copia en el clic; aquí queda si el navegador lo permitió. */
  const linkCopiedRef = useRef(true)

  /** Un IG / R / F que no salió: queda apuntado y se dice en pantalla por qué. */
  function failShare(button: 'story' | 'reel' | 'facebook', err: unknown, t0: number) {
    console.error(`[${button}]`, err)
    reportShareVideo({ es, button, what: storyPlay || 'track', ms: performance.now() - t0, error: err })
  }

  /** Datos del tema para los vídeos (siempre en inglés: público internacional). */
  async function fetchVideoData(play: string) {
    const params = storyParams(play)
    params.set('format', 'json')
    params.set('lang', 'en')
    const res = await fetch(`/api/og/story?${params.toString()}`, { signal: shareTimeout(45_000) })
    if (!res.ok) throw new Error(`reel data ${res.status}`)
    return { ...(await res.json()), lang: 'en' as const } as VideoData
  }

  /** Una sola petición de datos por tema: IG, R y F la comparten. */
  function getVideoData(play: string): Promise<VideoData> {
    const hit = videoDataRef.current
    if (hit && hit.play === play) return hit.p
    const p = fetchVideoData(play)
    p.catch(() => {
      if (videoDataRef.current?.p === p) videoDataRef.current = null
    })
    videoDataRef.current = { play, p }
    return p
  }

  /** Texto del post: GPT‑5.6 (`/api/admin/share-caption`) con la plantilla de respaldo. */
  function isGiftFilm(data: VideoData) {
    return !!data.giftTracks?.some((t) => t.gift)
  }

  function videoCaption(data: VideoData, platform: 'instagram' | 'facebook') {
    if (isGiftFilm(data)) {
      const also = (data.giftTracks || []).filter((t) => !t.gift).map((t) => t.title)
      return aiShareCaption({
        kind: 'gift',
        platform,
        lang: props.lang,
        url: fullUrl,
        fallback: (lang) =>
          buildGiftVideoCaption({ title: data.title, artist: data.artists, also }, { lang, url: fullUrl, platform }),
        context: {
          artist: data.artists,
          title: data.title,
          fullTrack: true,
          download: true,
          follows: [`@${GIFT_IG_SITE}`, `@${GIFT_IG_ARTIST}`],
          also,
        },
      }).then((text) =>
        platform === 'instagram'
          ? ensureCaptionHashtags(captionWithMentions(text, [`@${GIFT_IG_SITE}`, `@${GIFT_IG_ARTIST}`]), 'gift')
          : text,
      )
    }
    const status = releaseBadge(data.releaseDate, data.year)
    return aiShareCaption({
      kind: 'track',
      platform,
      lang: props.lang,
      url: fullUrl,
      fallback: (lang) => buildVideoCaption(data, { lang, url: fullUrl, platform }),
      context: {
        title: data.title,
        artists: data.artists,
        label: data.label,
        releaseDate: data.releaseDate,
        year: data.year,
        bpm: data.bpm,
        key: data.musicKey,
        section: data.kicker,
        releaseStatus: status
          ? { soon: 'coming_soon', new: 'new_release', archive: 'archive_pick' }[status.tone]
          : null,
        daysSinceRelease: status?.days ?? null,
        videoSticker: status ? `${status.word} · ${status.sub}` : null,
        fullTrack: !!data.fullTrack,
      },
    })
  }

  /**
   * Botón "IG": Story de Instagram. Si el tema tiene audio (preview o audio
   * alojado), se elige el fragmento en `AudioSegmentPicker` y sale un MP4
   * 1080×1920 con el diseño de la Story (`/api/og/story?audio=1`, sin aviso)
   * y ese audio. Sin audio, la imagen PNG de siempre, con el aviso de que el
   * sticker de música de Instagram no es el tema. Antes se copia el enlace del
   * tema para pegarlo en el sticker de enlace. En escritorio se descarga.
   */
  async function onStoryClick() {
    if (!storyPlay) return
    if (storyState === 'ready' && storyFile) {
      await shareFileOrDownload(storyFile, props.shareTitle)
      setStoryFile(null)
      setStoryState('done')
      setTimeout(() => setStoryState('idle'), 1800)
      return
    }
    if (anyBusy) return
    logShare('story', fullUrl)
    setStoryState('busy')
    setStoryPct(0)
    const t0 = performance.now()
    try {
      linkCopiedRef.current = await copyShareLink(fullUrl)
      const data = await getVideoData(storyPlay)
      if (data.audio) {
        setStoryState('idle')
        setPicker({ kind: 'story', data, audioUrl: data.audio })
        return
      }
      await renderStory(null)
    } catch (err) {
      setStoryState('idle')
      failShare('story', err, t0)
    }
  }

  async function renderStory(segment: ShareAudioSegment | null) {
    if (!storyPlay) return
    setStoryState('busy')
    setStoryPct(0)
    const t0 = performance.now()
    try {
      const params = storyParams(storyPlay)
      if (segment) params.set('audio', '1')
      const res = await fetch(`/api/og/story?${params.toString()}`, { signal: shareTimeout(45_000) })
      if (!res.ok) throw new Error(`story ${res.status}`)
      const png = await res.blob()
      let file: File
      let made: { blob: Blob; ext: string; audioMissing?: boolean } = { blob: png, ext: 'png' }
      if (segment) {
        const image = await createImageBitmap(png)
        const { renderStillVideo } = await import('@/lib/reel-renderer')
        const video = await renderStillVideo(image, 1080, 1920, {
          durationSec: SHARE_SEGMENT_SEC,
          audio: segment,
          onProgress: (r) => setStoryPct(Math.min(99, Math.round(r * 100))),
        })
        image.close()
        file = new File([video.blob], `optimal-breaks-story.${video.ext}`, { type: video.mime })
        made = video
      } else {
        file = new File([png], 'optimal-breaks-story.png', { type: 'image/png' })
      }
      // La Story la pinta el servidor con la misma carátula que los datos del tema.
      const data = await getVideoData(storyPlay).catch(() => null)
      const report = () =>
        reportShareVideo({
          es,
          button: 'story',
          what: storyPlay,
          ms: performance.now() - t0,
          result: { ...made, artMissing: data?.artworkFailed ? 1 : 0 },
          caption: fullUrl,
          copied: linkCopiedRef.current,
        })
      if (shareNeedsSecondTap(file)) {
        setStoryFile(file)
        setStoryState('ready')
        report()
        return
      }
      await shareFileOrDownload(file, props.shareTitle)
      setStoryState('done')
      setTimeout(() => setStoryState('idle'), 1800)
      report()
    } catch (err) {
      setStoryState('idle')
      failShare('story', err, t0)
    }
  }

  /**
   * Botón "R": reel 1080×1920 (30 s). Pide los datos del tema a
   * `/api/og/story?format=json`; si hay audio, primero el selector de
   * fragmento. Dibuja y codifica el MP4 en el navegador (WebCodecs; el módulo
   * se carga solo al pulsar) con ese audio y lo comparte/descarga. Copia el
   * texto del post (tema, artistas, sello, fecha) para pegarlo en Instagram.
   */
  async function onReelClick() {
    if (!storyPlay) return
    if (reelState === 'ready' && reelFile) {
      // Toque nuevo = gesto del usuario: copiar el texto aquí funciona también en iOS.
      const copied = reelCaption ? await copyShareLink(reelCaption) : true
      await shareFileOrDownload(reelFile, props.shareTitle, reelCaption)
      setReelFile(null)
      setReelState('done')
      setTimeout(() => setReelState('idle'), 2200)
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
    if (anyBusy) return
    logShare('reel', fullUrl)
    setReelState('busy')
    setReelPct(0)
    const t0 = performance.now()
    try {
      await copyShareLink(fullUrl)
      const factoryP = factoryReelBlob(storyPlay)
      const data = await getVideoData(storyPlay)
      // Si la fábrica ya lo tiene hecho, sale ese: lleva su música y no hay fragmento que elegir.
      const factory = await factoryP
      if (factory) {
        await renderReelVideo(data, null, factory)
        return
      }
      if (data.audio) {
        setReelState('idle')
        const segmentSec = isGiftFilm(data) ? (await import('@/lib/page-reel-design')).GIFT_DUR : undefined
        setPicker({ kind: 'reel', data, audioUrl: data.audio, segmentSec })
        return
      }
      await renderReelVideo(data, null)
    } catch (err) {
      setReelState('error')
      setTimeout(() => setReelState('idle'), 2500)
      failShare('reel', err, t0)
    }
  }

  async function renderGiftFilm(
    data: VideoData,
    segment: ShareAudioSegment | null,
    format: 'vertical' | 'horizontal',
    onProgress: (ratio: number) => void,
  ) {
    const { renderPageReel } = await import('@/lib/page-reel')
    const { GIFT_DUR } = await import('@/lib/page-reel-design')
    const tracks = data.giftTracks || []
    const art = tracks.find((t) => t.gift)?.artwork || null
    return renderPageReel(
      {
        kind: 'blog',
        title: data.title,
        date: data.releaseDate ?? null,
        tags: [],
        artwork: art,
        tracks: tracks.map((t) => ({
          title: t.title,
          meta: '',
          artists: t.artists,
          artwork: t.artwork,
          gift: t.gift,
        })),
        artist: data.artists,
        label: '',
        excerpt: '',
        albumAudio: data.audio
          ? {
              src: data.audio,
              key: storyPlay || data.title,
              label: `${data.title} — ${data.artists}`,
              seconds: GIFT_DUR,
              title: data.title,
              artists: data.artists,
              artwork: art,
            }
          : undefined,
        gift: { es: props.lang !== 'en' },
      },
      format,
      onProgress,
      segment,
    )
  }

  /**
   * Reel de la fábrica de un tema (`track_reels`, 22 dic 2026): la cola del PC lo graba sola
   * cuando el admin guarda el tema. Devuelve el MP4 ya hecho, o null y la R lo dibuja aquí
   * (no hay vídeo, ya no dice la verdad —el adelanto salió— o no baja).
   */
  async function factoryReelBlob(play: string): Promise<Blob | null> {
    const id = /^featured:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(play)?.[1]
    if (!id) return null
    try {
      const res = await fetch(`/api/blog-reel/tema-${id.toLowerCase()}`, { cache: 'no-store', signal: shareTimeout(8_000) })
      if (!res.ok) return null
      const { url } = (await res.json()) as { url?: string | null }
      if (!url) return null
      setReelPct(30)
      const video = await fetch(url, { cache: 'no-store', signal: shareTimeout(90_000) })
      const blob = video.ok ? await video.blob() : null
      return blob && blob.size > 0 ? blob : null
    } catch {
      return null
    }
  }

  async function renderReelVideo(data: VideoData, segment: ShareAudioSegment | null, factory?: Blob) {
    setReelState('busy')
    setReelPct(factory ? 99 : 0)
    const t0 = performance.now()
    try {
      // Texto con GPT‑5.6 en paralelo al render (plantilla si falla).
      const captionP = videoCaption(data, 'instagram')
      captionP.catch(() => undefined)
      const reel = factory
        ? { blob: factory, mime: 'video/mp4', ext: 'mp4' as const }
        : isGiftFilm(data)
        ? await renderGiftFilm(data, segment, 'vertical', (r) => setReelPct(Math.min(99, Math.round(r * 100))))
        : await (await import('@/lib/reel-renderer')).renderReel(data, {
        format: 'vertical',
        durationSec: SHARE_SEGMENT_SEC,
        audio: segment,
        onProgress: (r) => setReelPct(Math.min(99, Math.round(r * 100))),
      })
      const caption = await captionP
      setReelCaption(caption)
      const file = new File([reel.blob], `optimal-breaks-reel.${reel.ext}`, { type: reel.mime })
      const report = (copied: boolean | null) =>
        reportShareVideo({
          es,
          button: 'reel',
          what: storyPlay || 'track',
          ms: performance.now() - t0,
          result: reel,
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
      await shareFileOrDownload(file, props.shareTitle, caption)
      setReelState('done')
      setTimeout(() => setReelState('idle'), 2200)
      report(copied)
    } catch (err) {
      setReelState('error')
      setTimeout(() => setReelState('idle'), 2500)
      failShare('reel', err, t0)
    }
  }

  /**
   * Botón "F": vídeo horizontal 1920×1080 para Facebook. Mismo diseño que el
   * reel, reorganizado en 16:9, y mismo audio (el fragmento ya elegido para el
   * tema sale preseleccionado). Siempre se descarga (también en móvil, sin
   * menú de compartir) y copia el texto del post con el enlace del tema.
   */
  async function onFacebookClick() {
    if (!storyPlay || anyBusy) return
    logShare('facebook', fullUrl)
    setFbState('busy')
    setFbPct(0)
    const t0 = performance.now()
    try {
      await copyShareLink(fullUrl)
      const data = await getVideoData(storyPlay)
      if (data.audio) {
        setFbState('idle')
        const segmentSec = isGiftFilm(data) ? (await import('@/lib/page-reel-design')).GIFT_DUR : undefined
        setPicker({ kind: 'fb', data, audioUrl: data.audio, segmentSec })
        return
      }
      await renderFacebookVideo(data, null)
    } catch (err) {
      setFbState('error')
      setTimeout(() => setFbState('idle'), 2500)
      failShare('facebook', err, t0)
    }
  }

  async function renderFacebookVideo(data: VideoData, segment: ShareAudioSegment | null) {
    setFbState('busy')
    setFbPct(0)
    const t0 = performance.now()
    try {
      const captionP = videoCaption(data, 'facebook')
      captionP.catch(() => undefined)
      const video = isGiftFilm(data)
        ? await renderGiftFilm(data, segment, 'horizontal', (r) => setFbPct(Math.min(99, Math.round(r * 100))))
        : await (await import('@/lib/reel-renderer')).renderReel(data, {
        format: 'horizontal',
        durationSec: SHARE_SEGMENT_SEC,
        audio: segment,
        onProgress: (r) => setFbPct(Math.min(99, Math.round(r * 100))),
      })
      const caption = await captionP
      downloadShareBlob(video.blob, `optimal-breaks-facebook.${video.ext}`)
      // Sin gesto reciente el navegador puede negarse a copiar: el aviso trae el botón.
      const copied = await copyShareLink(caption)
      setFbState('done')
      setTimeout(() => setFbState('idle'), 2200)
      reportShareVideo({
        es,
        button: 'facebook',
        what: storyPlay || 'track',
        ms: performance.now() - t0,
        result: video,
        caption,
        copied,
        captionSource: lastShareCaptionSource(),
      })
    } catch (err) {
      setFbState('error')
      setTimeout(() => setFbState('idle'), 2500)
      failShare('facebook', err, t0)
    }
  }

  /** «Generar» en el selector: cada botón sigue con su render y ese fragmento. */
  function onPickerConfirm(segment: ShareAudioSegment | null) {
    const p = picker
    setPicker(null)
    if (!p) return
    if (p.kind === 'story') void renderStory(segment)
    else if (p.kind === 'reel') void renderReelVideo(p.data, segment)
    else void renderFacebookVideo(p.data, segment)
  }

  async function onClick() {
    const nav = typeof navigator !== 'undefined' ? navigator : null
    if (nav && typeof nav.share === 'function') {
      try {
        await nav.share({ title: props.shareTitle, url: fullUrl })
        logShare('link', fullUrl)
        return
      } catch {
        // Cancelación del usuario: silencio. Si es error real, cae al copy.
      }
    }
    const ok = await copyShareLink(fullUrl)
    if (ok) {
      logShare('link', fullUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    }
  }

  const size = props.size ?? 'sm'
  const base =
    size === 'lg'
      ? 'w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center text-base sm:text-sm font-black border-2 transition-all touch-manipulation cursor-pointer shrink-0'
      : 'inline-flex items-center justify-center h-[36px] px-2.5 sm:h-auto sm:px-2 sm:py-1 text-[10px] font-black tracking-wider border-2 transition-all no-underline touch-manipulation whitespace-nowrap cursor-pointer'
  const stateCls = copied
    ? 'border-[var(--ink)] bg-[var(--acid)] text-white'
    : 'border-[var(--ink)] bg-transparent text-[var(--ink)] hover:bg-[var(--yellow)] active:bg-[var(--yellow)]'

  const label = copied ? '✓' : '🔗'
  const title = copied
    ? (es ? 'Enlace copiado' : 'Link copied')
    : (es ? 'Copiar / compartir enlace' : 'Copy / share link')

  const storyStateCls = storyState === 'done' || storyState === 'ready'
    ? 'border-[var(--ink)] bg-[var(--acid)] text-white'
    : 'border-[var(--ink)] bg-transparent text-[var(--ink)] hover:bg-[var(--yellow)] active:bg-[var(--yellow)]'
  const storyLabel = storyState === 'done'
    ? '✓'
    : storyState === 'ready'
      ? '↗'
      : storyState === 'busy'
        ? (storyPct > 0 ? `${storyPct}%` : '…')
        : 'IG'
  const storyTitle = storyState === 'done'
    ? (es ? 'Story lista · enlace copiado' : 'Story ready · link copied')
    : storyState === 'ready'
      ? (es ? 'Story lista: toca para compartir' : 'Story ready: tap to share')
      : (es
          ? 'Story de Instagram: con audio del tema si tiene preview (eliges el fragmento); copia el enlace'
          : 'Instagram Story: with the track audio if there is a preview (you pick the fragment); copies the link')

  const reelStateCls = reelState === 'done' || reelState === 'ready'
    ? 'border-[var(--ink)] bg-[var(--acid)] text-white'
    : reelState === 'error'
      ? 'border-[var(--ink)] bg-[var(--red)] text-white'
      : 'border-[var(--ink)] bg-transparent text-[var(--ink)] hover:bg-[var(--yellow)] active:bg-[var(--yellow)]'
  const reelLabel = reelState === 'done'
    ? '✓'
    : reelState === 'ready'
      ? '↗'
    : reelState === 'error'
      ? '✕'
      : reelState === 'busy'
        ? `${reelPct}%`
        : 'R'
  const reelTitle = reelState === 'done'
    ? (es ? 'Reel listo · texto del post copiado: pégalo en Instagram' : 'Reel ready · post text copied: paste it in Instagram')
    : reelState === 'ready'
      ? (es ? 'Reel listo: toca para compartir (se copia el texto del post)' : 'Reel ready: tap to share (post text gets copied)')
    : reelState === 'error'
      ? (es ? 'No se pudo generar el reel' : 'Could not generate the reel')
      : (es
          ? 'Reel de Instagram con audio del tema (si tiene preview): genera el vídeo y copia el texto del post'
          : 'Instagram Reel with the track audio (if there is a preview): generate video and copy the post text')

  const fbStateCls = fbState === 'done'
    ? 'border-[var(--ink)] bg-[var(--acid)] text-white'
    : fbState === 'error'
      ? 'border-[var(--ink)] bg-[var(--red)] text-white'
      : 'border-[var(--ink)] bg-transparent text-[var(--ink)] hover:bg-[var(--yellow)] active:bg-[var(--yellow)]'
  const fbLabel = fbState === 'done'
    ? '✓'
    : fbState === 'error'
      ? '✕'
      : fbState === 'busy'
        ? `${fbPct}%`
        : 'F'
  const fbTitle = fbState === 'done'
    ? (es ? 'Vídeo descargado · texto del post copiado: pégalo en Facebook' : 'Video downloaded · post text copied: paste it in Facebook')
    : fbState === 'error'
      ? (es ? 'No se pudo generar el vídeo' : 'Could not generate the video')
      : (es
          ? 'Vídeo horizontal para Facebook con audio del tema (si tiene preview): descarga el MP4 y copia el texto del post'
          : 'Horizontal video for Facebook with the track audio (if there is a preview): download MP4 and copy the post text')

  async function postRemoveTrack(): Promise<{ ok: boolean; error: string }> {
    const res = await fetch('/api/admin/remove-track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ play: removePlay }),
    })
    const json = await res.json().catch(() => ({} as { error?: string }))
    if (res.ok) return { ok: true, error: '' }
    return { ok: false, error: typeof json.error === 'string' ? json.error : '' }
  }

  async function confirmRemoveTrack() {
    if (!removePlay || removeState === 'busy') return
    setRemoveState('busy')
    setRemoveError('')
    try {
      // Si el primer intento borró el tema y luego se cortó, el segundo
      // encuentra la fila ya fuera y responde ok.
      let result = await postRemoveTrack()
      if (!result.ok) result = await postRemoveTrack()
      if (!result.ok) {
        setRemoveError(result.error)
        setRemoveState('error')
        return
      }
      setConfirmRemove(false)
      setRemoveState('idle')
      notifyTrackRemoved(removePlay)
    } catch {
      try {
        const retry = await postRemoveTrack()
        if (retry.ok) {
          setConfirmRemove(false)
          setRemoveState('idle')
          notifyTrackRemoved(removePlay)
          return
        }
        setRemoveError(retry.error)
      } catch {
        /* red caída */
      }
      setRemoveState('error')
    }
  }

  const removeTitle = removeState === 'error'
    ? (es ? 'No se pudo eliminar el tema' : 'Could not remove the track')
    : (es ? 'Eliminar este tema de la web' : 'Remove this track from the site')

  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onClick() }}
        className={`${base} ${stateCls}`}
        style={{ fontFamily: "'Courier Prime', monospace" }}
        title={title}
        aria-label={title}
      >
        {label}
      </button>
      {storyPlay ? (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onStoryClick() }}
          className={`${base} ${storyStateCls}`}
          style={{ fontFamily: "'Courier Prime', monospace" }}
          title={storyTitle}
          aria-label={storyTitle}
          disabled={storyState !== 'ready' && anyBusy}
        >
          {storyLabel}
        </button>
      ) : null}
      {storyPlay ? (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onReelClick() }}
          className={`${base} ${reelStateCls}`}
          style={{ fontFamily: "'Courier Prime', monospace" }}
          title={reelTitle}
          aria-label={reelTitle}
          disabled={reelState !== 'ready' && anyBusy}
        >
          {reelLabel}
        </button>
      ) : null}
      {storyPlay ? (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onFacebookClick() }}
          className={`${base} ${fbStateCls}`}
          style={{ fontFamily: "'Courier Prime', monospace" }}
          title={fbTitle}
          aria-label={fbTitle}
          disabled={anyBusy}
        >
          {fbLabel}
        </button>
      ) : null}
      {removePlay ? (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setConfirmRemove(true); setRemoveState('idle'); setRemoveError('') }}
          className={`${PLATFORM_BTN_BASE} cursor-pointer bg-[var(--red)] text-white hover:bg-[var(--ink)] active:bg-[var(--ink)] disabled:opacity-40`}
          title={removeTitle}
          aria-label={removeTitle}
          disabled={anyBusy}
        >
          {removeState === 'busy' ? (
            <span className="text-[11px] font-black leading-none" style={{ fontFamily: "'Courier Prime', monospace" }}>…</span>
          ) : (
            <svg viewBox="0 0 24 24" className={PLATFORM_ICON_CLS} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          )}
        </button>
      ) : null}
      {confirmRemove && removePlay && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[220] flex items-center justify-center bg-black/50 p-3"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ob-remove-track-title"
              onClick={(e) => { e.stopPropagation(); if (removeState !== 'busy') setConfirmRemove(false) }}
            >
              <div
                className="w-full max-w-md border-[3px] border-[var(--ink)] bg-[var(--paper)] p-4 shadow-[6px_6px_0_var(--ink)]"
                onClick={(e) => e.stopPropagation()}
              >
                <p
                  id="ob-remove-track-title"
                  className="text-sm font-black leading-snug"
                  style={{ fontFamily: "'Unbounded', sans-serif" }}
                >
                  {es
                    ? '¿Estás seguro que quieres eliminar este tema de la web?'
                    : 'Are you sure you want to remove this track from the site?'}
                </p>
                <p className="mt-2 text-sm" style={{ fontFamily: "'Courier Prime', monospace" }}>
                  {es ? 'Esta acción es irreversible.' : 'This action cannot be undone.'}
                </p>
                {removeState === 'error' ? (
                  <p className="mt-2 text-sm font-bold text-[var(--red)]">
                    {removeError
                      || (es ? 'No se pudo eliminar. Inténtalo otra vez.' : 'Could not remove it. Try again.')}
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={removeState === 'busy'}
                    onClick={() => setConfirmRemove(false)}
                    className="inline-flex items-center justify-center border-2 border-[var(--ink)] bg-transparent px-3 py-2 text-[11px] font-black uppercase tracking-wider hover:bg-[var(--yellow)] disabled:opacity-40"
                    style={{ fontFamily: "'Courier Prime', monospace" }}
                  >
                    {es ? 'Cancelar' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={removeState === 'busy'}
                    onClick={() => { void confirmRemoveTrack() }}
                    className="inline-flex items-center justify-center border-2 border-[var(--ink)] bg-[var(--red)] px-3 py-2 text-[11px] font-black uppercase tracking-wider text-white hover:bg-[var(--ink)] disabled:opacity-40"
                    style={{ fontFamily: "'Courier Prime', monospace" }}
                  >
                    {removeState === 'busy'
                      ? (es ? 'Eliminando…' : 'Removing…')
                      : (es ? 'Sí, eliminar' : 'Yes, remove')}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      {picker && storyPlay ? (
        <AudioSegmentPicker
          lang={props.lang}
          audioUrl={picker.audioUrl}
          segmentKey={storyPlay}
          trackTitle={props.shareTitle}
          segmentSec={picker.segmentSec}
          confirmLabel={
            picker.kind === 'story'
              ? (es ? 'Generar story' : 'Generate story')
              : picker.kind === 'reel'
                ? (es ? 'Generar reel' : 'Generate reel')
                : (es ? 'Generar vídeo' : 'Generate video')
          }
          onConfirm={onPickerConfirm}
          onCancel={() => setPicker(null)}
        />
      ) : null}
    </>
  )
}

// ============================================
// Botones de plataforma compartidos (ChartView, BeatportTopTracks,
// ArtistFeaturedTracks). En móvil (<sm) son circulares con el logo de la marca;
// en escritorio, pastilla con texto. Spotify: enlace directo al track si hay
// match verificado (`spotify_url`, rellenado por scripts/spotify-match-charts.mjs);
// si no, búsqueda en Spotify con artista + título.
// ============================================

/** Logo oficial Spotify (simple-icons, viewBox 24). Sobre verde va en negro (branding oficial). */
const SPOTIFY_ICON_PATH = 'M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z'

/** Logo oficial Beatport «b» (simple-icons, viewBox 24). */
const BEATPORT_ICON_PATH = 'M21.429 17.055a7.114 7.114 0 0 1-.794 3.246 6.917 6.917 0 0 1-2.181 2.492 6.698 6.698 0 0 1-3.063 1.163 6.653 6.653 0 0 1-3.239-.434 6.796 6.796 0 0 1-2.668-1.932 7.03 7.03 0 0 1-1.481-2.983 7.124 7.124 0 0 1 .049-3.345 7.015 7.015 0 0 1 1.566-2.937l-4.626 4.73-2.421-2.479 5.201-5.265a3.791 3.791 0 0 0 1.066-2.675V0h3.41v6.613a7.172 7.172 0 0 1-.519 2.794 7.02 7.02 0 0 1-1.559 2.353l-.153.156a6.768 6.768 0 0 1 3.49-1.725 6.687 6.687 0 0 1 3.845.5 6.873 6.873 0 0 1 2.959 2.564 7.118 7.118 0 0 1 1.118 3.8Zm-3.089 0a3.89 3.89 0 0 0-.611-2.133 3.752 3.752 0 0 0-1.666-1.424 3.65 3.65 0 0 0-2.158-.233 3.704 3.704 0 0 0-1.92 1.037 3.852 3.852 0 0 0-1.031 1.955 3.908 3.908 0 0 0 .205 2.213c.282.7.76 1.299 1.374 1.721a3.672 3.672 0 0 0 2.076.647 3.637 3.637 0 0 0 2.635-1.096c.347-.351.622-.77.81-1.231.188-.461.285-.956.286-1.456Z'

/** Botón circular con logo de marca (móvil y escritorio; tooltip = nombre del servicio). */
const PLATFORM_BTN_BASE =
  'inline-flex items-center justify-center shrink-0 h-[34px] w-[34px] sm:h-[30px] sm:w-[30px] rounded-full p-0 border-2 border-[var(--ink)] transition-all no-underline touch-manipulation'

const PLATFORM_ICON_CLS = 'w-[18px] h-[18px] sm:w-[16px] sm:h-[16px]'

export function SpotifyLinkButton({ url, title, artists, dict, lang }: {
  url?: string | null
  title: string
  artists: Array<{ name?: string } | string>
  /** Diccionario i18n con bloque `charts` (ChartView); opcional fuera de /charts. */
  dict?: { charts?: Record<string, string> }
  lang?: Locale
}) {
  const c = dict?.charts
  const es = lang === 'es'
  const direct = (url || '').trim()
  const names = (Array.isArray(artists) ? artists : [])
    .map((a) => (a && typeof a === 'object' ? a.name : a))
    .filter(Boolean)
    .join(' ')
  const href = direct || `https://open.spotify.com/search/${encodeURIComponent(`${names} ${title}`.trim())}`
  const tooltip = direct
    ? c?.open_spotify || (es ? 'Abrir en Spotify' : 'Open on Spotify')
    : c?.search_spotify || (es ? 'Buscar en Spotify' : 'Search on Spotify')
  return (
    <a
      href={href} target="_blank" rel="noopener noreferrer"
      className={`${PLATFORM_BTN_BASE} bg-[#1ED760] text-[var(--ink)] hover:bg-[#1DB954] active:bg-[#1DB954]`}
      title={tooltip}
      aria-label={tooltip}
    >
      <svg viewBox="0 0 24 24" className={PLATFORM_ICON_CLS} fill="currentColor" aria-hidden="true"><path d={SPOTIFY_ICON_PATH} /></svg>
    </a>
  )
}

/** Logo oficial TIDAL (simple-icons, viewBox 24). */
const TIDAL_ICON_PATH = 'M12.012 3.992L8.008 7.996 4.004 3.992 0 7.996 4.004 12l4.004-4.004L12.012 12l-4.004 4.004 4.004 4.004 4.004-4.004L12.012 12l4.004-4.004-4.004-4.004zM16.042 7.996l3.979-3.979L24 7.996l-3.979 3.979z'

/**
 * TIDAL solo se muestra con enlace verificado (`tidal_url`): su catálogo de
 * breaks es más limitado y no queremos un botón de búsqueda casi siempre vacío.
 */
export function TidalLinkButton({ url, lang }: { url?: string | null; lang?: Locale }) {
  const direct = (url || '').trim()
  if (!direct) return null
  const tooltip = lang === 'es' ? 'Abrir en TIDAL' : 'Open on TIDAL'
  return (
    <a
      href={direct} target="_blank" rel="noopener noreferrer"
      className={`${PLATFORM_BTN_BASE} bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--ink)] hover:text-white active:bg-[var(--ink)] active:text-white`}
      title={tooltip}
      aria-label={tooltip}
    >
      <svg viewBox="0 0 24 24" className={PLATFORM_ICON_CLS} fill="currentColor" aria-hidden="true"><path d={TIDAL_ICON_PATH} /></svg>
    </a>
  )
}

/** Logo Bandcamp (simple-icons, viewBox 24). */
const BANDCAMP_ICON_PATH = 'M0 18.75l7.437-13.5H24l-7.438 13.5H0z'

/** Círculo de Bandcamp. Solo con URL de ese corte; no hay búsqueda. */
export function BandcampLinkButton({ url, lang }: { url?: string | null; lang?: Locale }) {
  const direct = (url || '').trim()
  if (!direct) return null
  const tooltip = lang === 'es' ? 'Abrir en Bandcamp' : 'Open on Bandcamp'
  return (
    <a
      href={direct} target="_blank" rel="noopener noreferrer"
      className={`${PLATFORM_BTN_BASE} bg-[#629aa9] text-white hover:bg-[#408294] active:bg-[#408294]`}
      title={tooltip}
      aria-label={tooltip}
    >
      <svg viewBox="0 0 24 24" className={PLATFORM_ICON_CLS} fill="currentColor" aria-hidden="true"><path d={BANDCAMP_ICON_PATH} /></svg>
    </a>
  )
}

export function BeatportLinkButton({ url, lang, dict }: {
  url: string
  lang?: Locale
  dict?: { charts?: Record<string, string> }
}) {
  const tooltip = dict?.charts?.open_beatport || (lang === 'es' ? 'Ver en Beatport' : 'View on Beatport')
  return (
    <a
      href={url} target="_blank" rel="noopener noreferrer"
      className={`${PLATFORM_BTN_BASE} bg-[var(--ink)] text-[#01FF95] hover:bg-[var(--red)] hover:text-white active:bg-[var(--red)] active:text-white`}
      title={tooltip}
      aria-label={tooltip}
    >
      <svg viewBox="0 0 24 24" className={PLATFORM_ICON_CLS} fill="currentColor" aria-hidden="true"><path d={BEATPORT_ICON_PATH} /></svg>
    </a>
  )
}
