// ============================================
// OPTIMAL BREAKS — Share Buttons
// X/Twitter, WhatsApp, Facebook, Copy Link
// Fanzine aesthetic
// ============================================

'use client'

import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/components/AuthProvider'
import { logShare } from '@/lib/track-play-log'
import VideoShareButtons from '@/components/VideoShareButtons'
import {
  buildAbsoluteShareUrl,
  buildMixVideoCaption,
  buildVideoCaption,
  copyShareLink,
  openFacebookShareDialog,
  releaseBadge,
  reportShareVideo,
  shareErrorReason,
  shareFileOrDownload,
  shareNeedsSecondTap,
  shareNotice,
  shareTimeout,
} from '@/lib/share-track'
import { aiShareCaption, buildGiftVideoCaption, buildPageVideoCaption, captionWithMentions, dayReelTense, ensureCaptionHashtags, type SharePlatform } from '@/lib/share-caption'
import { GIFT_IG_ARTIST, GIFT_IG_SITE } from '@/lib/gift-download'
import type { DayReelInput, MonthReelInput, PageReelInput } from '@/lib/page-reel'
import { dayAudioSlots, dayCardSeconds, DAY_MAX_TRACKS, dayReelDuration, monthReelPlan, monthStampName } from '@/lib/page-reel-design'
import type { ReelData, ReelFormat, ReelResult } from '@/lib/reel-renderer'
import { SHARE_SEGMENT_SEC, type ShareAudioSegment } from '@/lib/share-audio'
type BlogReelInput = Extract<PageReelInput, { kind: 'blog' }>

/** Hasta 8 destacados con preview. El primero suena desde el segundo 0. */
function dayShareClips(day: DayReelInput) {
  const picks = day.picks.slice(0, DAY_MAX_TRACKS)
  const cardSec = dayCardSeconds(picks.length)
  const total = dayReelDuration(picks.length)
  const audible = picks.flatMap((p, i) => (p.audio ? [i] : []))
  const slots = dayAudioSlots(picks.length, audible, cardSec)
  if (!slots.length) return null
  return slots.map((slot) => {
    const p = picks[slot.i]
    return {
      src: p.audio as string,
      key: `day:${day.iso}:${p.audio}`,
      label: `${p.title} — ${p.artists}`,
      seconds: slot.seconds,
      at: slot.at,
      total,
    }
  })
}

/** Los 20 del mes. El cierre repite el nº 1 (`echo`) sin volver a preguntar. */
function monthShareClips(month: MonthReelInput) {
  const tracks = month.tracks.slice(0, 20)
  const plan = monthReelPlan(tracks.length, (i) => !!tracks[i]?.audio)
  if (!plan.slots.length) return null
  return plan.slots.map((slot) => {
    const p = tracks[slot.i]
    return {
      src: p.audio as string,
      key: `mes:${month.from}:${p.audio}`,
      label: `${p.title} — ${p.artists}`,
      seconds: slot.seconds,
      at: slot.at,
      total: plan.total,
      echo: slot.echo,
    }
  })
}
/** JSON de `/api/og/story?play=mix:…&format=json`. */
type SetVideoData = ReelData & {
  eventName?: string | null
  place?: string | null
  /** Solo en el JSON de un tema (`featured:<id>`). */
  label?: string | null
  musicKey?: string | null
}

interface ShareButtonsProps {
  url: string
  title: string
  lang: string
  /** Path corto (p. ej. `/a/ctrl-z`) para redes que limitan la longitud del enlace (Instagram). */
  shortUrl?: string
  /**
   * Valor `play=` de `/api/og/story` (p. ej. `mix:<slug>`). Admins y artistas
   * con ficha reclamada ven IG (Story), R (reel vertical) y F (vídeo horizontal).
   */
  storyPlay?: string
  /**
   * Artículo del blog: datos del vídeo de página (`page-reel.ts`). Solo admins
   * ven entonces los botones R y F del artículo.
   */
  pageReel?: BlogReelInput
  /** Página fija con reel de fábrica (`/api/blog-reel/<slug>`, p. ej. `concurso`): el admin ve el botón FÁBRICA. */
  factorySlug?: string
  /** Solo el botón FÁBRICA y la descarga, sin los botones de compartir. El concurso ya no lo usa: va como el resto. */
  factoryOnly?: boolean
}

/** Reel grabado por la fábrica: el del día (`day_reels`) o el del artículo del mes (`blog_posts.reel_*`). */
type FactoryReel = { status: string | null; url: string | null; stale: boolean }

export default function ShareButtons({ url, title, lang, shortUrl, storyPlay, pageReel: pageReelProp, factorySlug: factorySlugProp, factoryOnly }: ShareButtonsProps) {
  const [copied, setCopied] = useState(false)
  const [copiedShort, setCopiedShort] = useState(false)
  const [storyState, setStoryState] = useState<'idle' | 'busy' | 'ready' | 'done'>('idle')
  const { isAdmin, isClaimedArtist } = useAuth()
  const canPromo = isAdmin || isClaimedArtist
  const es = lang === 'es'

  /**
   * Artículo del día, del mes o del trimestre: el admin encarga el reel a la fábrica (cola de render del PC) y,
   * cuando está, la R baja ese MP4. Mientras no esté, o si la selección ha cambiado
   * después de grabarlo, la R lo sigue pintando en el navegador.
   */
  const dayIso = pageReelProp?.day?.iso
  const factorySlug = dayIso ? `dia-${dayIso}` : pageReelProp?.factorySlug ?? factorySlugProp
  const [factory, setFactory] = useState<FactoryReel | null>(null)
  const [ordering, setOrdering] = useState(false)
  const factoryWaiting = factory?.status === 'pedir' || factory?.status === 'en_cola'
  useEffect(() => {
    if (!isAdmin || !factorySlug) return
    let alive = true
    const load = () =>
      fetch(`/api/blog-reel/${factorySlug}`, { cache: 'no-store', signal: shareTimeout(20_000) })
        .then((res) => (res.ok ? res.json() : null))
        .then((j: { status?: string | null; url?: string | null; stale?: boolean } | null) => {
          if (alive && j) setFactory({ status: j.status ?? null, url: j.url ?? null, stale: !!j.stale })
        })
        .catch(() => undefined)
    void load()
    if (!factoryWaiting) return () => { alive = false }
    // En cola: se mira cada medio minuto hasta que la fábrica lo sube.
    const timer = window.setInterval(() => {
      if (!document.hidden) void load()
    }, 30_000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [isAdmin, factorySlug, factoryWaiting])
  const factoryUrl = factory?.status === 'hecho' && factory.url && !factory.stale ? factory.url : undefined
  const pageReel = pageReelProp && factoryUrl ? { ...pageReelProp, reelUrl: factoryUrl } : pageReelProp
  // Portada del reel de la fábrica (30 dic 2026): los súper reels dejan su primer fotograma en
  // `media/reel-covers/<slug>.jpg`. Se mira si existe (los reels cortos no la tienen) y, si está,
  // sale «↓ PORTADA» al lado del botón de la fábrica.
  const [cover, setCover] = useState<{ forUrl: string; url: string } | null>(null)
  useEffect(() => {
    const m = factoryUrl?.match(/^(.*\/storage\/v1\/object\/public\/)blog-reels\/([^/?]+)\.mp4(\?.*)?$/)
    if (!factoryUrl || !m) return
    const candidate = `${m[1]}media/reel-covers/${m[2]}.jpg${m[3] ?? ''}`
    let alive = true
    fetch(candidate, { method: 'HEAD', cache: 'no-store', signal: shareTimeout(20_000) })
      .then((res) => { if (alive && res.ok) setCover({ forUrl: factoryUrl, url: candidate }) })
      .catch(() => {})
    return () => { alive = false }
  }, [factoryUrl])
  const coverUrl = cover && cover.forUrl === factoryUrl ? cover.url : null
  const downloadCover = async () => {
    if (!coverUrl) return
    try {
      const blob = await fetch(coverUrl, { cache: 'no-store', signal: shareTimeout(60_000) }).then((res) => {
        if (!res.ok) throw new Error(String(res.status))
        return res.blob()
      })
      const href = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = href
      a.download = `portada-${factorySlug ?? 'reel'}.jpg`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(href), 10_000)
    } catch {
      window.open(coverUrl, '_blank', 'noopener')
    }
  }

  const orderFactory = async () => {
    if (!factorySlug || ordering) return
    if (factoryWaiting) {
      shareNotice({
        es,
        tone: 'warn',
        title: es ? 'El reel ya está pedido a la fábrica.' : 'The reel is already ordered.',
        lines: [
          es
            ? `La cola de render del PC lo recoge en ${dayIso ? 'un minuto y tarda unos 6' : 'menos de 10 minutos y tarda unos 8'} en grabarlo (más si tiene otro vídeo delante). Este botón cambia solo cuando está.`
            : `The render queue on the PC picks it up within ${dayIso ? 'a minute and takes about 6' : '10 minutes and takes about 8'} to render it (longer if another video is ahead). This button updates on its own.`,
        ],
      })
      return
    }
    if (
      factory?.status === 'hecho' &&
      !factory.stale &&
      !window.confirm(es ? 'El reel de la fábrica ya está grabado. ¿Grabarlo otra vez?' : 'The factory reel is already rendered. Render it again?')
    ) {
      return
    }
    setOrdering(true)
    try {
      const res = await fetch(`/api/blog-reel/${factorySlug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'pedir' }),
        signal: shareTimeout(30_000),
      })
      const j = (await res.json().catch(() => ({}))) as { status?: string; url?: string | null; error?: string }
      if (!res.ok) {
        throw new Error(
          j.error === 'sin temas'
            ? (es ? 'No hay temas para el reel.' : 'There are no tracks for the reel.')
            : `${res.status}${j.error ? ` ${j.error}` : ''}`,
        )
      }
      setFactory({ status: j.status ?? 'pedir', url: j.url ?? null, stale: false })
      shareNotice({
        es,
        tone: 'warn',
        title: es ? 'Reel pedido a la fábrica.' : 'Reel ordered.',
        lines: es
          ? [
              `Lo graba el PC de la cola de render: tiene que estar encendido. Lo recoge en ${dayIso ? 'un minuto y tarda unos 6' : 'menos de 10 minutos y tarda unos 8'} en grabarlo (más si tiene otro vídeo delante).`,
              'Cuando esté, este botón pasa a «✓ FÁBRICA» y la R baja ese vídeo, ya con su música. Mientras tanto, la R lo sigue pintando aquí.',
              dayIso
                ? 'Se graba con la selección de ese momento: si después cambias los «+», hay que pedirlo otra vez.'
                : 'Se graba con las listas de ese momento: si después cambian las escuchas o los votos, se puede pedir otra vez.',
            ]
          : [
              `The render-queue PC makes it: it has to be on. It picks the order up within ${dayIso ? 'a minute and takes about 6' : '10 minutes and takes about 8'} to render it (longer if another video is ahead).`,
              'Once ready, this button turns into “✓ FACTORY” and R downloads that video, music included. Until then R keeps drawing it here.',
              dayIso
                ? 'It is rendered with the selection at that moment: if you change the “+” later, order it again.'
                : 'It is rendered with the charts at that moment: if plays or votes move later, you can order it again.',
            ],
      })
    } catch (err) {
      shareNotice({
        es,
        tone: 'error',
        title: es ? 'No se ha podido pedir el reel a la fábrica.' : 'The reel could not be ordered.',
        lines: [shareErrorReason(err, es)],
      })
    } finally {
      setOrdering(false)
    }
  }
  const factoryButton = isAdmin && factorySlug ? (
        <button
          type="button"
          onClick={orderFactory}
          disabled={ordering}
          className={`inline-flex items-center justify-center h-9 px-3 border-2 transition-all duration-150 cursor-pointer disabled:cursor-wait ${
            factoryUrl
              ? 'bg-[var(--acid)] border-[var(--acid)] text-white'
              : factory?.status === 'fallo'
                ? 'bg-[var(--red)] border-[var(--red)] text-white'
                : factoryWaiting || factory?.stale
                  ? 'bg-[var(--yellow)] border-[var(--yellow)] text-[var(--ink)]'
                  : 'border-white/30 bg-[var(--ink)] text-white/80 hover:border-white hover:text-white'
          }`}
          style={{
            fontFamily: "'Courier Prime', monospace",
            fontWeight: 700,
            fontSize: '11px',
            letterSpacing: '1px',
          }}
          title={
            factoryUrl
              ? (es
                  ? 'Reel de la fábrica listo: la R lo baja ya con su música. Pulsa aquí solo para grabarlo otra vez'
                  : 'Factory reel ready: R downloads it with its music. Tap here only to render it again')
              : factoryWaiting
                ? (es ? 'Reel pedido: la cola de render del PC lo está grabando' : 'Reel ordered: the render queue on the PC is on it')
                : factory?.stale
                  ? (es
                      ? 'La selección ha cambiado desde que se grabó el reel: pídelo otra vez. Mientras, la R lo pinta aquí'
                      : 'The selection changed after the reel was rendered: order it again. Meanwhile R draws it here')
                  : factory?.status === 'fallo'
                    ? (es ? 'La fábrica no pudo grabar el reel. Pulsa para pedirlo otra vez' : 'The factory could not render the reel. Tap to order it again')
                    : (es
                        ? `Pedir a la fábrica el reel ${dayIso ? 'del día' : factorySlugProp ? 'de esta página' : 'del artículo'}${factorySlugProp ? '' : ': megamix al compás con lo mejor de cada tema, sin elegir fragmentos'}`
                        : `Order the ${dayIso ? 'day' : factorySlugProp ? 'page' : 'article'} reel from the factory${factorySlugProp ? '' : ': a beat-matched megamix with the best part of each track, no fragments to pick'}`)
          }
          aria-label={es ? 'Reel grabado por la fábrica' : 'Reel rendered by the factory'}
        >
          {ordering
            ? '…'
            : factoryUrl
              ? (es ? '✓ FÁBRICA' : '✓ FACTORY')
              : factoryWaiting
                ? (es ? 'EN COLA…' : 'QUEUED…')
                : factory?.stale
                  ? (es ? 'REHACER' : 'REDO')
                  : factory?.status === 'fallo'
                    ? (es ? '✕ FÁBRICA' : '✕ FACTORY')
                    : (es ? 'FÁBRICA' : 'FACTORY')}
        </button>
  ) : null
  const coverButton = isAdmin && coverUrl ? (
        <button
          type="button"
          onClick={downloadCover}
          className="inline-flex items-center justify-center h-9 px-3 border-2 border-white/30 bg-[var(--ink)] text-white/80 cursor-pointer transition-all duration-150 hover:border-white hover:text-white"
          style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '1px' }}
          title={es ? 'Bajar la portada del reel de la fábrica (para la cuadrícula de Instagram)' : 'Download the factory reel cover (for the Instagram grid)'}
        >
          {es ? '↓ PORTADA' : '↓ COVER'}
        </button>
  ) : null
  const fullUrl = buildAbsoluteShareUrl(url)
  const fullShortUrl = shortUrl ? buildAbsoluteShareUrl(shortUrl) : null
  const encodedUrl = encodeURIComponent(fullUrl)
  const encodedTitle = encodeURIComponent(title)

  const shareLinks = [
    {
      name: 'X',
      href: `https://x.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`,
      icon: '𝕏',
    },
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`,
      icon: 'WA',
    },
    {
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      icon: 'FB',
    },
  ]

  const copyLink = async () => {
    const ok = await copyShareLink(fullUrl)
    if (ok) {
      logShare('link', fullUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const copyShort = async () => {
    if (!fullShortUrl) return
    const ok = await copyShareLink(fullShortUrl)
    if (ok) {
      logShare('link', fullUrl)
      setCopiedShort(true)
      setTimeout(() => setCopiedShort(false), 2000)
    }
  }

  /** Story ya generada a la espera del segundo toque (el gesto caduca si la imagen tarda). */
  const [storyFile, setStoryFile] = useState<File | null>(null)

  const shareStory = async () => {
    if (!storyPlay || storyState === 'busy') return
    if (storyFile) {
      await shareFileOrDownload(storyFile, title)
      setStoryFile(null)
      setStoryState('done')
      setTimeout(() => setStoryState('idle'), 1800)
      return
    }
    setStoryState('busy')
    logShare('story', fullUrl)
    const t0 = performance.now()
    try {
      const copied = await copyShareLink(fullUrl)
      const params = new URLSearchParams({ play: storyPlay, lang })
      const res = await fetch(`/api/og/story?${params.toString()}`, { signal: shareTimeout(45_000) })
      if (!res.ok) throw new Error(`story ${res.status}`)
      const blob = await res.blob()
      const file = new File([blob], 'optimal-breaks-story.png', { type: 'image/png' })
      const report = () =>
        reportShareVideo({
          es,
          button: 'story',
          what: storyPlay,
          ms: performance.now() - t0,
          result: { blob, ext: 'png' },
          caption: fullUrl,
          copied,
        })
      if (shareNeedsSecondTap(file)) {
        setStoryFile(file)
        setStoryState('ready')
        report()
        return
      }
      await shareFileOrDownload(file, title)
      setStoryState('done')
      setTimeout(() => setStoryState('idle'), 1800)
      report()
    } catch (err) {
      console.error('[story]', err)
      setStoryState('idle')
      reportShareVideo({ es, button: 'story', what: storyPlay, ms: performance.now() - t0, error: err })
    }
  }

  /**
   * Datos del vídeo (en inglés, como los de los temas); una sola petición para R y F.
   * Sesión (`storyPlay`) o la exclusiva de un artículo (`pageReel.trackPlay`).
   */
  const setDataRef = useRef<Promise<SetVideoData> | null>(null)
  const getSetData = () => {
    if (!setDataRef.current) {
      const play = pageReel?.trackPlay || (storyPlay as string)
      const params = new URLSearchParams({ play, lang: 'en', format: 'json' })
      setDataRef.current = fetch(`/api/og/story?${params.toString()}`, { signal: shareTimeout(45_000) })
        .then(async (res) => {
          if (!res.ok) throw new Error(`video data ${res.status}`)
          return { ...(await res.json()), lang: 'en' as const } as SetVideoData
        })
        .catch((e) => {
          setDataRef.current = null
          throw e
        })
    }
    return setDataRef.current
  }

  /** R/F: sesión (`storyPlay` mix:…) o artículo del blog (`pageReel`). */
  const makeVideo = async (format: ReelFormat, onProgress: (r: number) => void, audio: ShareAudioSegment | null): Promise<ReelResult> => {
    // El concurso y los eventos no se pintan en el navegador: el vídeo entero lo graba la fábrica.
    if (factorySlug === 'concurso' || factorySlug?.startsWith('evento-')) {
      if (!pageReel?.reelUrl) {
        throw new Error(es ? 'Pide el reel a la fábrica. Cuando el botón diga ✓ FÁBRICA, la R lo baja.' : 'Order the reel from the factory. Once the button reads ✓ FACTORY, R downloads it.')
      }
      onProgress(0.3)
      const blob = await fetch(pageReel.reelUrl, { cache: 'no-store', signal: shareTimeout(90_000) })
        .then((res) => (res.ok ? res.blob() : null))
        .catch(() => null)
      if (blob && blob.size > 0) {
        onProgress(1)
        return { blob, mime: 'video/mp4', ext: 'mp4' as const }
      }
      throw new Error(es ? 'No se ha podido bajar el reel de la fábrica.' : 'The factory reel could not be downloaded.')
    }
    if (format === 'vertical' && pageReel?.reelUrl) {
      onProgress(0.3)
      // Si el vídeo de la fábrica no baja (red, archivo borrado), sale el del
      // navegador y el aviso lo dice: ese no lleva la música de la fábrica.
      const blob = await fetch(pageReel.reelUrl, { cache: 'no-store', signal: shareTimeout(90_000) })
        .then((res) => (res.ok ? res.blob() : null))
        .catch(() => null)
      if (blob && blob.size > 0) {
        onProgress(1)
        return { blob, mime: 'video/mp4', ext: 'mp4' as const }
      }
      return { ...(await drawVideo(format, onProgress, audio)), factoryMissing: true }
    }
    return drawVideo(format, onProgress, audio)
  }

  /** El vídeo dibujado en el navegador. */
  const drawVideo = async (format: ReelFormat, onProgress: (r: number) => void, audio: ShareAudioSegment | null): Promise<ReelResult> => {
    if (pageReel?.trackPlay) {
      const data = await getSetData()
      const { renderReel } = await import('@/lib/reel-renderer')
      return renderReel(data, { format, durationSec: SHARE_SEGMENT_SEC, audio, onProgress })
    }
    if (pageReel) {
      const { renderPageReel } = await import('@/lib/page-reel')
      return renderPageReel(pageReel, format, onProgress, audio)
    }
    const data = await getSetData()
    const { renderReel } = await import('@/lib/reel-renderer')
    return renderReel(data, { format, onProgress })
  }

  const makeCaption = async (platform: SharePlatform) => {
    // Reel hecho aparte con su pie guardado (el año en cifras): el texto va enganchado al vídeo, con sus @.
    if (platform === 'instagram' && pageReel?.kind === 'blog' && pageReel.reelUrl && pageReel.caption) return pageReel.caption
    // Evento de la agenda (30 dic 2026): el pie lo arma la web, con los @ de las fichas.
    if (factorySlug?.startsWith('evento-')) {
      const res = await fetch(`/api/blog-reel/${factorySlug}?caption=1&lang=${encodeURIComponent(lang)}`, {
        cache: 'no-store',
        signal: shareTimeout(45_000),
      })
      const j = (await res.json().catch(() => ({}))) as { caption?: string }
      if (!res.ok || !j.caption) throw new Error(`reel data ${res.status}`)
      return j.caption
    }
    if (factorySlug === 'concurso') {
      const res = await fetch(`/api/blog-reel/concurso?caption=1&lang=${encodeURIComponent(lang)}`, {
        cache: 'no-store',
        signal: shareTimeout(45_000),
      })
      const j = (await res.json().catch(() => ({}))) as { caption?: string }
      if (!res.ok || !j.caption) throw new Error(`reel data ${res.status}`)
      return j.caption
    }
    if (pageReel?.trackPlay) {
      const data = await getSetData()
      const status = releaseBadge(data.releaseDate, data.year)
      return aiShareCaption({
        kind: 'track',
        platform,
        lang,
        url: fullUrl,
        fallback: (l) => buildVideoCaption({ ...data, fullTrack: true }, { lang: l, url: fullUrl, platform }),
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
          fullTrack: true,
          article: pageReel.title,
        },
      })
    }
    if (pageReel?.day && pageReel.day.picks.length > 0) {
      const d = pageReel.day
      const name = (t?: { title: string; artists: string }) => (t ? `${t.artists} — ${t.title}` : undefined)
      const tense = dayReelTense(d.iso, lang !== 'en')
      return aiShareCaption({
        kind: 'day',
        platform,
        lang,
        url: fullUrl,
        fallback: (l) =>
          buildPageVideoCaption(
            'day',
            {
              title: l === lang ? pageReel.title : undefined,
              weekLabel: d.date,
              dayIso: d.iso,
              count: d.outCount,
              first: name(d.picks[0]),
              selection: d.selection,
              pickCount: d.pickCount,
              tracks: d.selected.map((t) => ({ artists: t.artists, title: t.title })),
            },
            { lang: l, url: fullUrl, platform },
          ),
        context: {
          date: d.date,
          live: tense.today,
          when: tense.spoken,
          selection: d.selection,
          outCount: d.outCount,
          pickCount: d.pickCount,
          playedCount: d.picks.length,
          picks: d.picks.map((t) => ({ title: t.title, artists: t.artists, label: t.label })),
          selected: d.selected,
          alsoOut: d.rest.length,
        },
      })
    }
    if (pageReel?.agenda) {
      const a = pageReel.agenda
      const shown = a.events.length + a.extra
      return aiShareCaption({
        kind: 'events',
        platform,
        lang,
        url: fullUrl,
        fallback: (l) =>
          buildPageVideoCaption(
            'events',
            { count: shown, weekLabel: `${a.from} — ${a.until}`, first: a.events[0]?.name },
            { lang: l, url: fullUrl, platform },
          ),
        context: {
          hook: a.es
            ? 'Eventos de los próximos 14 días, te los vas a perder'
            : "Events for the next 14 days — you're gonna miss them",
          title: pageReel.title,
          from: a.from,
          until: a.until,
          count: shown,
          extra: a.extra,
          events: a.events.slice(0, 18).map((e) => ({
            name: e.name,
            date: e.date,
            place: e.place,
            lineup: e.lineup.slice(0, 6),
          })),
        },
      })
    }
    if (pageReel?.month && pageReel.month.tracks.length > 0) {
      const m = pageReel.month
      const tracks = m.tracks.slice(0, 20)
      return aiShareCaption({
        kind: 'digest',
        platform,
        lang,
        url: fullUrl,
        fallback: (l) =>
          buildPageVideoCaption(
            'digest',
            {
              title: l === lang ? pageReel.title : undefined,
              period: 'MONTH',
              monthFilm: true,
              monthEs: monthStampName(m.from, true),
              monthEn: monthStampName(m.from, false),
              count: tracks.length,
              tracks: tracks.map((t) => ({ title: t.title, artists: t.artists })),
            },
            { lang: l, url: fullUrl, platform },
          ),
        context: {
          film: 'month',
          monthEs: monthStampName(m.from, true),
          monthEn: monthStampName(m.from, false),
          played: tracks.map((t, i) => ({ rank: i + 1, title: t.title, artists: t.artists })),
          note: 'Escuchas solo en optimalbreaks.com. El vídeo no enseña votos, sellos, BPM ni Top 100.',
        },
      })
    }
    if (pageReel?.fortnight) {
      const f = pageReel.fortnight
      const name = (t?: { title: string; artists: string }) => (t ? `${t.title} — ${t.artists}` : undefined)
      return aiShareCaption({
        kind: 'digest',
        platform,
        lang,
        url: fullUrl,
        fallback: (l) =>
          buildPageVideoCaption(
            'digest',
            {
              // El título del artículo solo existe en el idioma de la página.
              title: l === lang ? pageReel.title : undefined,
              period: f.period,
              weekLabel: `${f.from} — ${f.until}`,
              count: f.totals.tracks,
              artists: f.totals.artists,
              labels: f.totals.labels,
              topPlayed: name(f.played[0]),
              topSaved: name(f.voted[0]),
              bpm: f.bpm,
            },
            { lang: l, url: fullUrl, platform },
          ),
        context: {
          title: pageReel.title,
          period: f.period ?? 'FORTNIGHT',
          from: f.from,
          until: f.until,
          tracks: f.totals.tracks,
          releases: f.totals.releases,
          artistCount: f.totals.artists,
          labelCount: f.totals.labels,
          previousPeriodTracks: f.totals.prev,
          mostPlayed: f.played.slice(0, 5).map((t) => ({ title: t.title, artists: t.artists, plays: t.value })),
          mostSaved: f.voted.slice(0, 5).map((t) => ({ title: t.title, artists: t.artists, saves: t.value })),
          topArtists: f.artists.slice(0, 5),
          topLabels: f.labels.slice(0, 5),
          communityStars: f.stars.slice(0, 5).map((s) => ({ top100Rank: s.rank, name: s.name, track: s.track })),
          avgBpm: f.bpm,
          prevAvgBpm: f.prevBpm,
          bpmRanges: f.bands,
          topKey: f.key,
          newToCatalogueCount: f.debutTotal,
          newToCatalogue: f.debut.slice(0, 8),
        },
      })
    }
    if (pageReel?.gift) {
      const gift = pageReel.tracks.find((t) => t.gift) || pageReel.tracks[0]
      const also = pageReel.tracks.filter((t) => t !== gift).map((t) => t.title)
      return aiShareCaption({
        kind: 'gift',
        platform,
        lang,
        url: fullUrl,
        fallback: (l) =>
          buildGiftVideoCaption(
            { title: gift?.title || pageReel.title, artist: pageReel.artist || 'Woter', also },
            { lang: l, url: fullUrl, platform },
          ),
        context: {
          artist: pageReel.artist || 'Woter',
          title: gift?.title || pageReel.title,
          fullTrack: true,
          download: true,
          follows: [`@${GIFT_IG_SITE}`, `@${GIFT_IG_ARTIST}`],
          also,
        },
      }).then((text) =>
        platform === 'instagram'
          ? captionWithMentions(ensureCaptionHashtags(text, 'gift'), [`@${GIFT_IG_SITE}`, `@${GIFT_IG_ARTIST}`])
          : text,
      )
    }
    if (pageReel) {
      return aiShareCaption({
        kind: 'blog',
        platform,
        lang,
        url: fullUrl,
        fallback: (l) => buildPageVideoCaption('blog', { title: pageReel.title, excerpt: pageReel.excerpt }, { lang: l, url: fullUrl, platform }),
        context: {
          title: pageReel.title,
          excerpt: pageReel.excerpt,
          published: pageReel.date,
          tags: pageReel.tags,
          artist: pageReel.artist,
          label: pageReel.label,
          albumTracks: pageReel.tracks.map((t) => t.title),
          fullTrack: pageReel.albumFull ? pageReel.albumAudio?.title || null : null,
        },
      })
    }
    const data = await getSetData()
    return aiShareCaption({
      kind: 'set',
      platform,
      lang,
      url: fullUrl,
      fallback: (l) => buildMixVideoCaption(data, { lang: l, url: fullUrl, platform }),
      context: {
        set: data.title,
        artists: data.artists,
        festival: data.festival,
        edition: data.edition,
        eventName: data.eventName,
        place: data.place,
        city: data.city,
        recordedOn: data.releaseDate,
        freeDownload: !!data.downloadable,
      },
    })
  }

  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, url: fullUrl })
        logShare('link', fullUrl)
      } catch { /* user cancelled */ }
    }
  }

  // Página sin botones de compartir (el concurso): solo el encargo a la fábrica y, cuando está, el vídeo.
  if (factoryOnly) {
    if (!factoryButton) return null
    return (
      <div className="flex flex-wrap items-center gap-2">
        {factoryButton}
        {factoryUrl && (
          <a
            href={factoryUrl}
            download
            className="inline-flex items-center justify-center h-9 px-3 border-2 border-white/30 bg-[var(--ink)] text-white/80 no-underline hover:border-white hover:text-white"
            style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '1px' }}
            title={es ? 'Bajar el reel de la fábrica' : 'Download the factory reel'}
          >
            ↓ REEL
          </a>
        )}
        {coverButton}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        className="inline-flex items-center h-9 text-[var(--ink)]/50"
        style={{
          fontFamily: "'Courier Prime', monospace",
          fontSize: '11px',
          letterSpacing: '2px',
          textTransform: 'uppercase',
        }}
      >
        {es ? 'COMPARTIR' : 'SHARE'}:
      </span>

      {shareLinks.map((link) => (
        <a
          key={link.name}
          href={link.href}
          onClick={(e) => {
            logShare('social', fullUrl)
            if (link.name === 'Facebook') openFacebookShareDialog(fullUrl, e)
          }}
          {...(link.name === 'Facebook'
            ? {}
            : { target: '_blank', rel: 'noopener noreferrer' })}
          className="inline-flex items-center justify-center w-9 h-9 border-2 border-white/30 bg-[var(--ink)] text-white/80 no-underline transition-all duration-150 hover:scale-110 hover:border-white hover:text-white"
          style={{
            fontFamily: "'Courier Prime', monospace",
            fontWeight: 700,
            fontSize: '11px',
            letterSpacing: '0px',
          }}
          title={`${es ? 'Compartir en' : 'Share on'} ${link.name}`}
          aria-label={`${es ? 'Compartir en' : 'Share on'} ${link.name}`}
        >
          {link.icon}
        </a>
      ))}

      <button
        type="button"
        onClick={copyLink}
        className={`inline-flex items-center justify-center h-9 px-3 border-2 transition-all duration-150 cursor-pointer ${
          copied
            ? 'bg-[var(--acid)] border-[var(--acid)] text-white'
            : 'border-white/30 bg-[var(--ink)] text-white/80 hover:border-white hover:text-white'
        }`}
        style={{
          fontFamily: "'Courier Prime', monospace",
          fontWeight: 700,
          fontSize: '11px',
          letterSpacing: '1px',
        }}
        title={copied ? (es ? 'Enlace copiado' : 'Link copied') : (es ? 'Copiar enlace' : 'Copy link')}
        aria-label={copied ? (es ? 'Enlace copiado' : 'Link copied') : (es ? 'Copiar enlace' : 'Copy link')}
      >
        {copied ? (es ? '✓ COPIADO' : '✓ COPIED') : (es ? '🔗 LINK' : '🔗 LINK')}
      </button>

      {canPromo && storyPlay && (
        <button
          type="button"
          onClick={shareStory}
          disabled={storyState === 'busy'}
          className={`inline-flex items-center justify-center h-9 px-3 border-2 transition-all duration-150 cursor-pointer ${
            storyState === 'done' || storyState === 'ready'
              ? 'bg-[var(--acid)] border-[var(--acid)] text-white'
              : 'border-white/30 bg-[var(--ink)] text-white/80 hover:border-white hover:text-white'
          }`}
          style={{
            fontFamily: "'Courier Prime', monospace",
            fontWeight: 700,
            fontSize: '11px',
            letterSpacing: '1px',
          }}
          title={
            storyState === 'done'
              ? (es ? 'Imagen lista · enlace copiado' : 'Image ready · link copied')
              : storyState === 'ready'
                ? (es ? 'Imagen lista: toca para compartir' : 'Image ready: tap to share')
                : (es
                    ? 'Story de Instagram: genera la imagen y copia el enlace'
                    : 'Instagram Story: generate image and copy link')
          }
          aria-label={es ? 'Story de Instagram' : 'Instagram Story'}
        >
          {storyState === 'done' ? '✓ IG' : storyState === 'ready' ? '↗ IG' : storyState === 'busy' ? '…' : 'IG'}
        </button>
      )}

      {((canPromo && storyPlay) || (isAdmin && pageReel)) && (
        <VideoShareButtons
          lang={lang}
          title={title}
          fileBase={factorySlug === 'concurso' ? 'concurso' : factorySlug?.startsWith('evento-') ? 'evento' : pageReel?.month ? 'mes' : pageReel?.day ? 'dia' : pageReel?.agenda ? 'agenda' : pageReel ? 'blog' : 'set'}
          what={
            factorySlug === 'concurso'
              ? { es: 'del concurso', en: 'of the contest' }
              : factorySlug?.startsWith('evento-')
              ? { es: 'del evento', en: 'of the event' }
              : pageReel?.month
              ? { es: 'de lo más escuchado del mes', en: "of the month's most played" }
              : pageReel?.day
              ? { es: 'de los lanzamientos de hoy', en: "of today's releases" }
              : pageReel?.agenda
                ? { es: 'de la agenda', en: 'of the agenda' }
                : pageReel
                  ? { es: 'del artículo', en: 'of this article' }
                  : { es: 'de la sesión', en: 'of this set' }
          }
          makeVideo={makeVideo}
          makeCaption={makeCaption}
          audio={pageReel?.month || pageReel?.day ? null : pageReel?.fortnight?.audio ?? pageReel?.albumAudio ?? null}
          reelReady={!!pageReel?.reelUrl}
          clips={pageReel?.month ? monthShareClips(pageReel.month) : pageReel?.day ? dayShareClips(pageReel.day) : null}
        />
      )}

      {factoryButton}
      {coverButton}

      {fullShortUrl && (
        <button
          type="button"
          onClick={copyShort}
          className={`inline-flex items-center justify-center h-9 px-3 border-2 transition-all duration-150 cursor-pointer ${
            copiedShort
              ? 'bg-[var(--acid)] border-[var(--acid)] text-white'
              : 'border-white/30 bg-[var(--ink)] text-white/80 hover:border-white hover:text-white'
          }`}
          style={{
            fontFamily: "'Courier Prime', monospace",
            fontWeight: 700,
            fontSize: '11px',
            letterSpacing: '1px',
          }}
          title={
            copiedShort
              ? (es ? 'Enlace corto copiado' : 'Short link copied')
              : (es
                  ? 'Copiar enlace corto (para Instagram y bios)'
                  : 'Copy short link (for Instagram & bios)')
          }
          aria-label={
            copiedShort
              ? (es ? 'Enlace corto copiado' : 'Short link copied')
              : (es ? 'Copiar enlace corto' : 'Copy short link')
          }
        >
          {copiedShort ? (es ? '✓ COPIADO' : '✓ COPIED') : (es ? '✂ CORTO' : '✂ SHORT')}
        </button>
      )}

      {'share' in (typeof navigator !== 'undefined' ? navigator : {}) && (
        <button
          type="button"
          onClick={nativeShare}
          className="inline-flex items-center justify-center w-9 h-9 border-2 border-white/30 bg-[var(--ink)] text-white/80 transition-all duration-150 hover:border-[var(--red)] hover:bg-[var(--red)] hover:text-white cursor-pointer lg:hidden"
          style={{
            fontFamily: "'Courier Prime', monospace",
            fontWeight: 700,
            fontSize: '13px',
          }}
          title={es ? 'Compartir' : 'Share'}
          aria-label={es ? 'Compartir' : 'Share'}
        >
          ↗
        </button>
      )}
    </div>
  )
}
