'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { usePreviewAudioGated } from '@/hooks/useGatedDeckAudio'
import type { PreviewTrack } from '@/components/DeckAudioProvider'
import SaveTrackButton from '@/components/SaveTrackButton'
import TapToPlayOverlay from '@/components/TapToPlayOverlay'
import TrackShareButton, { BandcampLinkButton, BeatportLinkButton, SpotifyLinkButton, TidalLinkButton } from '@/components/TrackShareButton'
import {
  buildBeatportSharePath,
  parsePlayParam,
  formatTrackReleaseDisplay,
  extractBeatportTrackId,
  proxyCatalogArtworkForDisplay,
  trackStoryMeta,
  SEARCH_NAV_EVENT,
  TRACK_REMOVED_EVENT,
  playFromTrackRemovedEvent,
  removedPlayHitsCatalogRow,
} from '@/lib/share-track'
import { ArtistNames, LabelName } from '@/components/ArtistNames'
import type { BeatportTopTrack, SavedChartTrackSnapshot } from '@/types/database'
import type { TrackSaveCatalogRef } from '@/lib/track-canonical-key'
import { catalogLockScreenFields } from '@/lib/now-playing-session'
import { ExclusiveFullBanner, GiftDownloadLink, exclusiveRowClass, fullPlayClass, fullPlayLabel } from '@/components/GiftDownloadBox'

interface Props {
  tracks: BeatportTopTrack[]
  beatportUrl?: string | null
  lang: 'en' | 'es'
  entityName: string
  artistSlugMap?: Record<string, string>
  labelSlugMap?: Record<string, string>
  /** Contexto "de dónde viene" la canción (artista/sello). Se embebe en el
   *  snapshot del save para reconstruir la tarjeta en /mi-cuenta/tracks. */
  origin?: {
    kind: 'artist' | 'label'
    id: string
    slug?: string
    name?: string
  }
  /** Cabecera del acordeón. Por defecto «TOP 10 BEATPORT». */
  heading?: string
  /** Si true, la lista sale abierta (álbum en blog; el Top 10 de ficha sigue cerrado). */
  defaultExpanded?: boolean
  /**
   * `rank` = badge de chart (top 3 en rojo). `index` = numeración de álbum,
   * todos iguales, para no parecer un Top 10.
   */
  badgeVariant?: 'rank' | 'index'
  /** Botones debajo del título (columna estrecha del blog, ~750 px). */
  stacked?: boolean
  /** Compartir lleva a la fila de /charts (vía `saveRefsByUrl`) en vez de a esta página. Blog. */
  shareToCharts?: boolean
  /**
   * Filas de charts/NR que son el mismo tema (otro ID de Beatport).
   * Clave = `beatport_url` del corte. El "+" del álbum queda verde si
   * cualquiera de esas refs ya está en Mis Tracks.
   */
  saveRefsByUrl?: Record<string, TrackSaveCatalogRef[]>
  /**
   * Rescate «el enlace nunca se queda mudo» (sep 2026): cuando el
   * `?play=beatport:<id>` del enlace compartido ya NO está en el Top 10
   * vigente de esta ficha, el servidor recupera el corte de charts/NR o del
   * snapshot de un save (`findBeatportTopFallbackTrack`) y lo pasa aquí.
   * Con él armamos el modal «Toca para escuchar» con una cola de un solo
   * tema. No pinta fila nueva en la lista.
   */
  fallbackTrack?: BeatportTopTrack | null
}

function buildSnapshot(
  t: BeatportTopTrack,
  origin?: Props['origin'],
): SavedChartTrackSnapshot {
  return {
    title: t.title,
    mix_name: t.mix_name || null,
    artists: t.artists.map((a) => a.name).join(', '),
    label: t.label || null,
    year: t.release_year ?? null,
    release_date: t.release_date ?? null,
    bpm: t.bpm ?? null,
    music_key: t.key || null,
    artwork_url: t.artwork_url || null,
    sample_url: t.sample_url || null,
    full_audio_url: t.full_audio_url ?? null,
    beatport_url: t.beatport_url || null,
    spotify_url: t.spotify_url ?? null,
    tidal_url: t.tidal_url ?? null,
    bandcamp_url: t.bandcamp_url ?? null,
    origin,
  }
}

function saveDataForTrack(
  t: BeatportTopTrack,
  origin: Props['origin'],
  saveRefsByUrl?: Record<string, TrackSaveCatalogRef[]>,
) {
  if (!t.beatport_url) return undefined
  const refs = saveRefsByUrl?.[(t.beatport_url || '').trim()]
  const snapshot = buildSnapshot(t, origin)
  const bpId = extractBeatportTrackId(t.beatport_url) ?? undefined
  if (refs && refs.length > 0) {
    const primary = refs[0]
    return {
      mode: 'ref' as const,
      source: primary.source,
      trackId: primary.id,
      relatedRefs: refs,
      canonicalUrl: t.beatport_url,
      snapshot,
    }
  }
  return {
    mode: 'url' as const,
    externalUrl: t.beatport_url,
    externalTrackId: bpId,
    canonicalUrl: t.beatport_url,
    snapshot,
  }
}

function storyMetaFromTop(t: BeatportTopTrack) {
  return trackStoryMeta({
    title: t.title,
    mix_name: t.mix_name,
    artists: t.artists.map((a) => a.name).filter(Boolean).join(', '),
    label: t.label,
    year: t.release_year,
    artwork_url: t.artwork_url,
  })
}

function proxyUrl(sampleUrl: string): string {
  try {
    const host = new URL(sampleUrl).hostname.toLowerCase()
    if (host === 'geo-samples.beatport.com' || host === 'geo-media.beatport.com') {
      return `/api/audio-proxy?url=${encodeURIComponent(sampleUrl)}`
    }
  } catch { /* use raw */ }
  return sampleUrl
}

function PositionBadge({ position, variant = 'rank' }: { position: number; variant?: 'rank' | 'index' }) {
  if (variant === 'index') {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0 font-black w-10 h-10 text-base bg-[var(--paper-dark)] text-[var(--ink)] border-[3px] border-[var(--ink)]"
        style={{ fontFamily: "'Unbounded', sans-serif" }}
      >
        {position}
      </span>
    )
  }
  const isTop3 = position <= 3
  const isTop10 = position <= 10
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 font-black
        ${isTop3 ? 'w-12 h-12 text-xl bg-[var(--red)] text-white' : ''}
        ${!isTop3 && isTop10 ? 'w-11 h-11 text-lg bg-[var(--ink)] text-[var(--paper)]' : ''}
        ${!isTop10 ? 'w-10 h-10 text-base bg-[var(--paper-dark)] text-[var(--ink)]' : ''}
        border-[3px] border-[var(--ink)]`}
      style={{ fontFamily: "'Unbounded', sans-serif" }}
    >
      {position}
    </span>
  )
}

export default function BeatportTopTracks({
  tracks,
  beatportUrl,
  lang,
  entityName,
  artistSlugMap,
  labelSlugMap,
  origin,
  heading,
  defaultExpanded = false,
  badgeVariant = 'rank',
  stacked = false,
  shareToCharts = false,
  saveRefsByUrl,
  fallbackTrack,
}: Props) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [removedPlays, setRemovedPlays] = useState<string[]>([])
  const pathname = usePathname()
  const {
    previewQueue, previewIndex, previewGroupKey, previewPlaying,
    playPreviewQueue, stopPreview, togglePreview,
  } = usePreviewAudioGated()

  // Enlace compartido de un corte del Top 10 (`?play=beatport:<id>`): NADA de
  // autoplay (misma regla de producto que /charts). Se arma este modal «Toca
  // para escuchar» con la cola preparada y es el tap del receptor (gesto real,
  // válido en PC y móvil) quien arranca la reproducción.
  const [pendingTapPlay, setPendingTapPlay] = useState<{
    queue: PreviewTrack[]
    idx: number
    rowKey: string
    title: string
    mixName: string | null
    artist: string
    artworkUrl: string | null
  } | null>(null)

  // groupKey estable para identificar "mi" cola dentro del provider global.
  // Distingue artista de sello y así, si navegas entre fichas, cada Top 10
  // tiene su propio identificador. Si no hay origin, usamos entityName.
  const groupKey = useMemo(
    () => `bp-top:${origin?.kind ?? 'x'}:${origin?.id ?? entityName ?? beatportUrl ?? 'unknown'}`,
    [origin?.kind, origin?.id, entityName, beatportUrl],
  )

  // Tap del receptor en el modal: gesto real → arranca la cola desde el corte
  // compartido, exactamente igual que pulsar ▶ en esa fila.
  const handleTapPlay = useCallback(() => {
    if (!pendingTapPlay) return
    playPreviewQueue(pendingTapPlay.queue, pendingTapPlay.idx, groupKey)
    setPendingTapPlay(null)
  }, [pendingTapPlay, playPreviewQueue, groupKey])

  const myQueueActive = previewGroupKey === groupKey && previewQueue.length > 0

  useEffect(() => {
    const onRemoved = (event: Event) => {
      const play = playFromTrackRemovedEvent(event)
      if (!play) return
      setRemovedPlays((prev) => (prev.includes(play) ? prev : [...prev, play]))
    }
    window.addEventListener(TRACK_REMOVED_EVENT, onRemoved)
    return () => window.removeEventListener(TRACK_REMOVED_EVENT, onRemoved)
  }, [])

  const shownTracks = useMemo(
    () => tracks.filter((t) => !removedPlays.some((play) => removedPlayHitsCatalogRow(play, {
      linkUrl: t.beatport_url,
    }))),
    [tracks, removedPlays],
  )

  // Solo los tracks con preview audible van a la cola global.
  const playableTracks = useMemo(
    () => shownTracks.filter((t) => t.full_audio_url || t.sample_url),
    [shownTracks],
  )

  // Cada track del Top 10 lleva su propio `save` para que el botón "+/✓"
  // del MiniPreviewBar opere sobre la misma URL canónica que el botón de
  // la fila visible. El Top 10 no tiene fila propia en `chart_*_tracks`,
  // así que usamos modo URL + snapshot, exactamente igual que en el
  // <SaveTrackButton> de la lista expandida.
  const chartRefFor = useCallback((t: BeatportTopTrack) => {
    if (!shareToCharts) return null
    const refs = saveRefsByUrl?.[(t.beatport_url || '').trim()] ?? []
    return refs.find((r) => r.source === 'featured') ?? refs[0] ?? null
  }, [shareToCharts, saveRefsByUrl])

  const buildQueue = useCallback((): PreviewTrack[] => {
    return playableTracks.map((t) => {
      const bpId = extractBeatportTrackId(t.beatport_url) ?? undefined
      const sharePath = bpId && pathname
        ? buildBeatportSharePath(pathname, bpId)
        : null
      const storyMeta = storyMetaFromTop(t)
      const chartRef = chartRefFor(t)
      return {
        rowKey: `bp-${t.position}`,
        src: t.full_audio_url || proxyUrl(t.sample_url || ''),
        title: t.title,
        artist: t.artists.map(a => a.name).join(', '),
        artworkUrl: t.artwork_url || null,
        ...catalogLockScreenFields(t.mix_name, t.label),
        domId: `bp-row-${t.position}`,
        // Vuelta al origen desde el mini reproductor: la ficha (artista o
        // sello) donde vive este Top 10. El hash #bp-row-N expande el panel.
        originPath: pathname || undefined,
        save: saveDataForTrack(t, origin, saveRefsByUrl),
        share: chartRef
          ? { mode: 'chart' as const, source: chartRef.source, trackId: chartRef.id }
          : sharePath
            ? { mode: 'path' as const, path: sharePath, storyMeta }
            : t.beatport_url
              ? { mode: 'url' as const, externalUrl: t.beatport_url, storyMeta }
              : undefined,
      }
    })
  }, [playableTracks, origin, pathname, saveRefsByUrl, chartRefFor])

  const playFromTrack = useCallback((t: BeatportTopTrack) => {
    // Si esta fila ya es la que suena, toggle pausa/reanudar (el icono ❚❚
    // debe DETENER la reproducción, no reiniciar el tema desde el principio).
    if (myQueueActive && previewQueue[previewIndex]?.rowKey === `bp-${t.position}`) {
      togglePreview()
      return
    }
    const queue = buildQueue()
    const idx = queue.findIndex(q => q.rowKey === `bp-${t.position}`)
    if (idx < 0) return
    setExpanded(true)
    playPreviewQueue(queue, idx, groupKey)
  }, [buildQueue, groupKey, playPreviewQueue, myQueueActive, previewQueue, previewIndex, togglePreview])

  const handlePlayAllClick = useCallback(() => {
    if (myQueueActive) {
      stopPreview()
    } else {
      const queue = buildQueue()
      if (queue.length === 0) return
      setExpanded(true)
      playPreviewQueue(queue, 0, groupKey)
    }
  }, [myQueueActive, buildQueue, groupKey, playPreviewQueue, stopPreview])

  const isPlayingTrack = useCallback((t: BeatportTopTrack): boolean => {
    if (!myQueueActive) return false
    return previewQueue[previewIndex]?.rowKey === `bp-${t.position}`
  }, [myQueueActive, previewQueue, previewIndex])

  // Hash #bp-row-N (click en el título del mini reproductor → volver al
  // origen): expande el panel para que la fila exista en el DOM; el scroll
  // y el destello los hace el propio reproductor cuando la encuentra.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const applyHash = () => {
      if (window.location.hash.startsWith('#bp-row-')) setExpanded(true)
    }
    applyHash()
    window.addEventListener('hashchange', applyHash)
    return () => window.removeEventListener('hashchange', applyHash)
  }, [])

  // Deep-link: ?play=beatport:<id>
  // Enlace compartido o segundo resultado del buscador en la misma ficha.
  // El id aplicado se recuerda para no rearmar el modal en cada render; un
  // id distinto (otra búsqueda) sí lo abre otra vez.
  const appliedBeatportPlayRef = useRef<string | null>(null)
  useEffect(() => {
    let timer = 0
    const apply = (fromSearch: boolean) => {
      window.clearTimeout(timer)
      if (!tracks.length && !fallbackTrack) return
      const params = new URLSearchParams(window.location.search)
      const parsed = parsePlayParam(params.get('play'))
      if (!parsed || parsed.kind !== 'beatport') return
      if (!fromSearch && appliedBeatportPlayRef.current === parsed.id) return
      const target = tracks.find((t) => extractBeatportTrackId(t.beatport_url) === parsed.id)
      if (!target) {
        const fb =
          fallbackTrack && extractBeatportTrackId(fallbackTrack.beatport_url) === parsed.id
            ? fallbackTrack
            : null
        if (!fb || !fb.sample_url) return
        appliedBeatportPlayRef.current = parsed.id
        const sharePath = pathname ? buildBeatportSharePath(pathname, parsed.id) : null
        const fbStoryMeta = storyMetaFromTop(fb)
        const fbRowKey = `bp-fallback-${parsed.id}`
        const fbQueue: PreviewTrack[] = [{
          rowKey: fbRowKey,
          src: fb.full_audio_url || proxyUrl(fb.sample_url),
          title: fb.title,
          artist: fb.artists.map((a) => a.name).filter(Boolean).join(', '),
          artworkUrl: fb.artwork_url || null,
          ...catalogLockScreenFields(fb.mix_name, fb.label),
          originPath: pathname || undefined,
          save: saveDataForTrack(fb, origin, saveRefsByUrl),
          share: sharePath
            ? { mode: 'path', path: sharePath, storyMeta: fbStoryMeta }
            : fb.beatport_url
              ? { mode: 'url', externalUrl: fb.beatport_url, storyMeta: fbStoryMeta }
              : undefined,
        }]
        setPendingTapPlay({
          queue: fbQueue,
          idx: 0,
          rowKey: fbRowKey,
          title: fb.title,
          mixName: fb.mix_name || null,
          artist: fb.artists.map((a) => a.name).filter(Boolean).join(', '),
          artworkUrl: fb.artwork_url || null,
        })
        return
      }
      const queue = playableTracks.map<PreviewTrack>((t) => {
        const bpId = extractBeatportTrackId(t.beatport_url) ?? undefined
        const sharePath = bpId && pathname
          ? buildBeatportSharePath(pathname, bpId)
          : null
        const storyMeta = storyMetaFromTop(t)
        const chartRef = chartRefFor(t)
        return {
          rowKey: `bp-${t.position}`,
          src: t.full_audio_url || proxyUrl(t.sample_url || ''),
          title: t.title,
          artist: t.artists.map((a) => a.name).join(', '),
          artworkUrl: t.artwork_url || null,
          ...catalogLockScreenFields(t.mix_name, t.label),
          domId: `bp-row-${t.position}`,
          originPath: pathname || undefined,
          save: saveDataForTrack(t, origin, saveRefsByUrl),
          share: chartRef
            ? { mode: 'chart', source: chartRef.source, trackId: chartRef.id }
            : sharePath
              ? { mode: 'path', path: sharePath, storyMeta }
              : t.beatport_url
                ? { mode: 'url', externalUrl: t.beatport_url, storyMeta }
                : undefined,
        }
      })
      const idx = queue.findIndex((q) => q.rowKey === `bp-${target.position}`)
      appliedBeatportPlayRef.current = parsed.id
      setExpanded(true)
      // Enlace compartido y buscador en la misma ficha: modal, sin autoplay.
      if (idx >= 0 && (target.full_audio_url || target.sample_url)) {
        setPendingTapPlay({
          queue,
          idx,
          rowKey: `bp-${target.position}`,
          title: target.title,
          mixName: target.mix_name || null,
          artist: target.artists.map((a) => a.name).filter(Boolean).join(', '),
          artworkUrl: target.artwork_url || null,
        })
      }
      timer = window.setTimeout(() => {
        const el = document.getElementById(`bp-row-${target.position}`)
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' })
          el.classList.add('ring-4', 'ring-[var(--red)]')
          window.setTimeout(() => el.classList.remove('ring-4', 'ring-[var(--red)]'), 2200)
        }
      }, 120)
    }
    apply(false)
    const onSearch = () => apply(true)
    window.addEventListener(SEARCH_NAV_EVENT, onSearch)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener(SEARCH_NAV_EVENT, onSearch)
    }
  }, [tracks, playableTracks, groupKey, pathname, origin, saveRefsByUrl, fallbackTrack, chartRefFor])

  // Modal del enlace compartido: se renderiza también cuando la ficha no
  // tiene Top 10 vigente (solo fallback) — el enlace debe sonar igual.
  const tapOverlay = pendingTapPlay ? (
    <TapToPlayOverlay
      title={pendingTapPlay.title}
      mixName={pendingTapPlay.mixName}
      artistText={pendingTapPlay.artist}
      artworkCandidates={[
        proxyCatalogArtworkForDisplay(pendingTapPlay.artworkUrl),
        pendingTapPlay.artworkUrl,
      ].filter((u, i, arr): u is string => !!u && arr.indexOf(u) === i)}
      resetKey={pendingTapPlay.rowKey}
      ariaLabel={lang === 'es' ? 'Toca para escuchar el track' : 'Tap to play the track'}
      lang={lang}
      onPlay={handleTapPlay}
      onDismiss={() => setPendingTapPlay(null)}
    />
  ) : null

  if (!shownTracks.length) return tapOverlay

  const hasAnySample = playableTracks.length > 0
  const title = heading || 'TOP 10 BEATPORT'
  const countLabel = lang === 'es'
    ? `${shownTracks.length} ${shownTracks.length === 1 ? 'corte' : 'cortes'}`
    : `${shownTracks.length} ${shownTracks.length === 1 ? 'track' : 'tracks'}`

  const playAllBtnLabel = myQueueActive
    ? `■ STOP ${previewIndex + 1}/${previewQueue.length}`
    : `▶ PLAY ALL`

  return (
    <section className="border-[3px] border-[var(--ink)] bg-[var(--paper)] overflow-hidden mt-4 md:mt-5">
      {/* Accordion trigger */}
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(v => !v)}
          className="flex-1 flex flex-wrap items-center gap-2 sm:gap-3 text-left px-3 py-3 sm:px-4 sm:py-3.5 min-h-[52px] hover:bg-[var(--yellow)]/15 active:bg-[var(--yellow)]/25 transition-colors touch-manipulation"
          style={{ fontFamily: "'Courier Prime', monospace" }}
        >
          <span
            className="text-[11px] sm:text-sm font-black text-[var(--ink)] shrink-0"
            style={{ fontFamily: "'Unbounded', sans-serif" }}
            aria-hidden
          >
            {expanded ? '▼' : '▶'}
          </span>
          <span className="text-xs sm:text-sm font-bold tracking-wide text-[var(--ink)] flex-1 min-w-[8rem]">
            {title}
          </span>
          <span className="flex flex-wrap items-center gap-1.5 justify-end shrink-0">
            <span className="inline-block px-1.5 py-0.5 text-[9px] font-black tracking-widest bg-[var(--red)] text-white border-2 border-[var(--ink)]">
              BEATPORT
            </span>
            <span className="text-[10px] sm:text-xs text-[var(--ink)]/50 font-bold">{countLabel}</span>
          </span>
        </button>

        <div className="shrink-0 pr-3 sm:pr-4 flex items-center gap-1.5">
          {hasAnySample && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); handlePlayAllClick() }}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 text-[10px] sm:text-[11px] font-black tracking-wider border-2 border-[var(--ink)] transition-all cursor-pointer touch-manipulation select-none whitespace-nowrap
                ${myQueueActive ? 'bg-[var(--red)] text-white' : 'bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--red)] hover:text-white active:bg-[var(--red)]'}`}
              style={{ fontFamily: "'Courier Prime', monospace" }}
              title={myQueueActive ? 'Stop' : 'Play All'}
            >
              {playAllBtnLabel}
            </button>
          )}
        </div>
      </div>

      {/* Expanded panel */}
      {expanded && (
        <div role="region">
          <div className="border-t-4 border-[var(--ink)]">
            {shownTracks.map((t, i) => {
              const isActive = isPlayingTrack(t)
              const isPausedHere = isActive && !previewPlaying
              const rowId = `bp-row-${t.position}`
              const hasFull = !!(t.full_audio_url || '').trim()
              const canPlay = !!(hasFull || t.sample_url)
              const releaseDisp = formatTrackReleaseDisplay(t.release_date, t.release_year)
              return (
                <div
                  key={`${t.beatport_url}-${i}`}
                  id={rowId}
                  className={`flex flex-col gap-3 py-3 sm:py-4 px-3 sm:px-5 border-b-[3px] transition-colors ${hasFull ? exclusiveRowClass(isActive) : isActive ? 'bg-[var(--red)]/15 border-[var(--red)]/30' : 'border-[var(--ink)]/10 hover:bg-[var(--yellow)]/10'}`}
                >
                  {hasFull ? <ExclusiveFullBanner lang={lang} /> : null}
                  {/* Misma fila que En Optimal Breaks: botones debajo del título hasta lg.
                      Desde 640 en la misma línea, la barra se come el crédito. */}
                  <div className={`flex flex-col gap-3 ${stacked ? '' : 'lg:flex-row lg:items-start lg:gap-4'}`}>
                    <div className={`flex items-start gap-3 min-w-0 ${stacked ? '' : 'flex-1 lg:min-w-[16rem]'}`}>
                      <PositionBadge position={t.position} variant={badgeVariant} />

                      {t.artwork_url && (
                        <div className="shrink-0 w-14 h-14 sm:w-16 sm:h-16 border-[3px] border-[var(--ink)] overflow-hidden bg-[var(--paper-dark)] relative">
                          <Image src={t.artwork_url} alt="" fill className="object-cover" sizes="(max-width: 640px) 56px, 64px" unoptimized={false} />
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <h3
                          className="text-sm sm:text-base font-black leading-snug sm:leading-tight sm:truncate"
                          style={{ fontFamily: "'Unbounded', sans-serif", color: 'var(--ink)' }}
                        >
                          {t.title}
                          {t.mix_name && <span className="font-normal text-xs text-[var(--ink)]/50 ml-1.5">{t.mix_name}</span>}
                        </h3>
                        <p className="text-xs sm:text-sm mt-0.5 break-words" style={{ fontFamily: "'Courier Prime', monospace" }}>
                          <ArtistNames artists={t.artists} mixName={t.mix_name} slugMap={artistSlugMap} lang={lang} />
                          {t.label ? <><span className="mx-1.5 text-[var(--ink)]/30">|</span><LabelName name={t.label} slugMap={labelSlugMap} lang={lang} /></> : null}
                          {releaseDisp ? <><span className="mx-1.5 text-[var(--ink)]/30">|</span><span className="text-[var(--ink)]/45 font-bold tabular-nums whitespace-nowrap">{releaseDisp}</span></> : null}
                        </p>
                      </div>
                    </div>

                    <div className={`track-action-bar ${stacked ? `sm:!justify-start sm:!self-start ${t.artwork_url ? 'sm:pl-[128px]' : 'sm:pl-[52px]'}` : ''}`}>
                      {canPlay && (
                        <button
                          type="button"
                          onClick={() => playFromTrack(t)}
                          className={hasFull ? fullPlayClass() : `h-[36px] px-2.5 text-[10px] sm:h-auto sm:px-2 sm:py-1 sm:text-[10px] font-black tracking-wider border-2 border-[var(--ink)] transition-all cursor-pointer touch-manipulation ${isActive ? 'bg-[var(--red)] text-white' : 'bg-transparent text-[var(--ink)] hover:bg-[var(--yellow)] active:bg-[var(--yellow)]'}`}
                          style={{ fontFamily: "'Courier Prime', monospace" }}
                          title={isActive && !isPausedHere ? (lang === 'es' ? 'Pausar' : 'Pause') : hasFull ? (lang === 'es' ? 'Escuchar el tema entero' : 'Play full track') : (lang === 'es' ? 'Escuchar preview' : 'Play preview')}
                        >
                          {hasFull ? fullPlayLabel(isActive, isPausedHere) : isActive && !isPausedHere ? '❚❚' : '▶'}
                        </button>
                      )}
                      <GiftDownloadLink lang={lang} fullAudioUrl={t.full_audio_url} />
                      {t.bpm != null && t.bpm > 0 && (
                        <span
                          className="inline-flex items-center justify-center h-[36px] px-2 text-[10px] font-bold tracking-wider bg-[var(--uv)] text-white border-2 border-[var(--ink)] sm:h-auto sm:px-1.5 sm:py-0.5"
                          style={{ fontFamily: "'Courier Prime', monospace" }}
                        >
                          {t.bpm}
                        </span>
                      )}
                      {t.key && (
                        <span
                          className="inline-flex items-center justify-center h-[36px] px-2 text-[10px] font-bold tracking-wider bg-[var(--cyan)] text-white border-2 border-[var(--ink)] sm:h-auto sm:px-1.5 sm:py-0.5 whitespace-nowrap"
                          style={{ fontFamily: "'Courier Prime', monospace" }}
                        >
                          {t.key}
                        </span>
                      )}
                      {(() => {
                        const save = saveDataForTrack(t, origin, saveRefsByUrl)
                        if (!save) return null
                        if (save.mode === 'ref') {
                          return (
                            <SaveTrackButton
                              source={save.source}
                              trackId={save.trackId}
                              relatedRefs={save.relatedRefs}
                              canonicalUrl={save.canonicalUrl}
                              snapshot={save.snapshot}
                              lang={lang}
                              size="sm"
                            />
                          )
                        }
                        return (
                          <SaveTrackButton
                            externalUrl={save.externalUrl}
                            externalTrackId={save.externalTrackId}
                            canonicalUrl={save.canonicalUrl}
                            snapshot={save.snapshot}
                            lang={lang}
                            size="sm"
                          />
                        )
                      })()}
                      {(() => {
                        const chartRef = chartRefFor(t)
                        if (chartRef) {
                          return (
                            <TrackShareButton
                              source={chartRef.source}
                              trackId={chartRef.id}
                              weekDate=""
                              lang={lang}
                              shareTitle={`${t.title}${t.mix_name ? ` (${t.mix_name})` : ''} — ${t.artists.map((a) => a.name).filter(Boolean).join(', ')}`}
                            />
                          )
                        }
                        const bpId = extractBeatportTrackId(t.beatport_url)
                        if (!bpId || !pathname) return null
                        return (
                          <TrackShareButton
                            path={buildBeatportSharePath(pathname, bpId)}
                            lang={lang}
                            shareTitle={`${t.title}${t.mix_name ? ` (${t.mix_name})` : ''} — ${t.artists.map((a) => a.name).filter(Boolean).join(', ')}`}
                            storyMeta={storyMetaFromTop(t)}
                          />
                        )
                      })()}
                      {t.platform === 'hosted' && !(t.spotify_url || '').trim() ? null : (
                        <SpotifyLinkButton url={t.spotify_url} title={t.title} artists={t.artists} lang={lang} />
                      )}
                      <TidalLinkButton url={t.tidal_url} lang={lang} />
                      {t.beatport_url && /beatport\.com/i.test(t.beatport_url) && (
                        <BeatportLinkButton url={t.beatport_url} lang={lang} />
                      )}
                      {(t.bandcamp_url || '').trim() ? (
                        <BandcampLinkButton url={t.bandcamp_url} lang={lang} />
                      ) : null}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
      {/* Deep-link compartido (?play=beatport:<id>): modal «Toca para escuchar».
          El tap (gesto real) lanza la cola — nunca autoplay. */}
      {tapOverlay}
    </section>
  )
}
