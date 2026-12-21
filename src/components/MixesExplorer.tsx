'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import CardThumbnail from '@/components/CardThumbnail'
import ViewToggle, { type ViewMode } from '@/components/ViewToggle'
import type { Mix } from '@/types/database'
import FavoriteButton from '@/components/FavoriteButton'
import { useMixAudioGated } from '@/hooks/useGatedDeckAudio'
import type { MixTrack } from '@/components/DeckAudioProvider'
import {
  buildSoundCloudVisualPlayerSrc,
  isSoundCloudTrackEmbedUrl,
  soundCloudOpenHref,
  useSoundCloudExclusivePlayback,
} from '@/components/SoundCloudVisualEmbed'
import { logMixPlayOncePerBrowserSession } from '@/lib/mix-play-session-log'
import { extractYouTubeId, LazyYouTubeEmbed as BaseLazyYouTubeEmbed } from '@/components/YouTubeEmbed'
import { requestYouTubePlay } from '@/lib/youtube-play-coordinator'
import { guestPlaybackDenied } from '@/lib/saves-gate'
import { SEARCH_NAV_EVENT } from '@/lib/share-track'
import { formatMixDateLine, mixSortTimestamp } from '@/lib/mix-datetime-local'

/** Wrapper fino: registra reproducción de mix al dar play en el embed. */
function LazyYouTubeEmbed({
  videoId,
  title,
  className = '',
  mixId,
  autoplay = false,
  artist,
  artworkUrl,
}: {
  videoId: string
  title: string
  className?: string
  mixId?: string
  autoplay?: boolean
  artist?: string | null
  artworkUrl?: string | null
}) {
  const iframeId = mixId ? `ob-yt-${mixId}` : undefined

  return (
    <BaseLazyYouTubeEmbed
      videoId={videoId}
      title={title}
      className={className}
      iframeId={iframeId}
      autoplay={autoplay}
      playSlotId={mixId ? `mix-${mixId}` : undefined}
      onPlayRecorded={mixId ? () => logMixPlayOncePerBrowserSession(mixId) : undefined}
      nowPlaying={{ title, artist: artist || undefined, artworkUrl: artworkUrl || undefined, album: 'Mix' }}
    />
  )
}

/**
 * Misma estrategia que YouTube: portada + botón y el iframe SOLO al pulsar.
 * Antes el iframe se montaba al acercarse al viewport y nunca se desmontaba:
 * haciendo scroll por el catálogo se acumulaban decenas de iframes de varios
 * MB cada uno (en móvil acababa cerrándose la pestaña).
 */
function LazySoundCloudEmbed({
  trackUrl,
  title,
  className = '',
  mixId,
  artist,
  artworkUrl,
}: {
  trackUrl: string
  title: string
  className?: string
  mixId?: string
  artist?: string | null
  artworkUrl?: string | null
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [mountIframe, setMountIframe] = useState(false)
  // Montado tras un clic del usuario: pedimos autoplay para no obligar a un
  // segundo toque (si el navegador lo bloquea, el play del widget funciona).
  const src = buildSoundCloudVisualPlayerSrc(trackUrl).replace('auto_play=false', 'auto_play=true')

  // Coordinación «una sola fuente audible» + métrica de play. El hook reclama
  // el slot al detectar PLAY dentro del widget (para preview/mix/deck y cierra
  // YouTube) y sabe pausar este iframe cuando otra fuente toma el relevo.
  useSoundCloudExclusivePlayback(
    mixId ? `ob-sc-${mixId}` : undefined,
    mixId ? `sc-mix-${mixId}` : undefined,
    mixId ? () => logMixPlayOncePerBrowserSession(mixId) : undefined,
    mountIframe,
    { title, artist: artist || undefined, artworkUrl: artworkUrl || undefined, album: 'SoundCloud' },
  )

  return (
    <div
      ref={rootRef}
      className={`relative w-full shrink-0 overflow-hidden bg-[var(--paper-dark)] aspect-video ${className}`}
    >
      {mountIframe ? (
        <iframe
          id={mixId ? `ob-sc-${mixId}` : undefined}
          title={title}
          src={src}
          allow="autoplay"
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 h-full w-full border-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            if (!guestPlaybackDenied()) setMountIframe(true)
          }}
          aria-label={title}
          className="group/sc absolute inset-0 h-full w-full cursor-pointer border-0 p-0 bg-[var(--ink)]"
        >
          {artworkUrl ? (
            <CardThumbnail
              src={artworkUrl}
              alt={title}
              heightClass="h-full"
              frameClass=""
              sizes="(max-width: 640px) 50vw, 25vw"
            />
          ) : null}
          <span className="absolute inset-0 bg-black/15 transition-colors group-hover/sc:bg-black/30" aria-hidden />
          <span
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center w-[58px] h-[40px] rounded-[10px] bg-[#ff5500] shadow-lg"
            aria-hidden
          >
            <svg viewBox="0 0 24 24" className="w-7 h-7 fill-white" aria-hidden>
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </button>
      )}
    </div>
  )
}

function mixPageTrack(m: Mix, source: 'mp3' | 'soundcloud', src: string): MixTrack {
  return {
    id: m.id,
    title: m.title,
    artist: m.artist_name,
    imageUrl: m.image_url,
    source,
    src,
    slug: m.slug || null,
  }
}

/** Con MP3 alojado, la tarjeta suena ese archivo. YouTube y SoundCloud no abren la ficha. */
export function mixPlaybackEmbed(m: {
  slug?: string | null
  download_url?: string | null
  video_url?: string | null
  embed_url?: string | null
}): { ytId: string | null; scTrackUrl: string | null } {
  if (m.slug && m.download_url?.startsWith('https://')) return { ytId: null, scTrackUrl: null }
  const ytId = extractYouTubeId(m.video_url)
  const scTrackUrl = !ytId && isSoundCloudTrackEmbedUrl(m.embed_url) ? m.embed_url!.trim() : null
  return { ytId, scTrackUrl }
}

function getMixTrack(m: Mix): MixTrack | null {
  const audioUrl = m.audio_url
  if (audioUrl) return mixPageTrack(m, 'mp3', audioUrl)
  // El MP3 de la release gana aunque la sesión también esté en YouTube o SoundCloud.
  // No se rellena audio_url: eso cambiaría las tarjetas que ya tienen vídeo.
  if (m.slug && m.download_url?.startsWith('https://')) {
    return mixPageTrack(m, 'mp3', `/descargar/${m.slug}.mp3?play=1`)
  }
  if (m.embed_url?.includes('soundcloud.com')) return mixPageTrack(m, 'soundcloud', m.embed_url)
  if (m.embed_url && /\.mp3(\?|$)/i.test(m.embed_url)) return mixPageTrack(m, 'mp3', m.embed_url)
  return null
}

function MixPlayButton({ mix, size = 'lg' }: { mix: Mix; size?: 'lg' | 'sm' | 'xs' }) {
  const { playMix, stopMix, currentMix, mixPlaying } = useMixAudioGated()
  const track = getMixTrack(mix)
  if (!track) return null

  const isThisMix = currentMix?.id === mix.id
  const isStoppable = isThisMix && mixPlaying
  const label = isStoppable ? '■ STOP' : '▶ PLAY'

  const sizeClass = size === 'lg'
    ? 'absolute bottom-3 right-3'
    : 'shrink-0'

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        // Antes SIEMPRE re-lanzaba el mix: el botón decía "STOP" pero reiniciaba
        // el tema. Ahora si es el mix que suena, lo detiene de verdad.
        if (isStoppable) stopMix()
        else playMix(track)
      }}
      className={`${sizeClass} bg-[var(--ink)] text-[var(--yellow)] hover:bg-[var(--red)] hover:text-white transition-colors cursor-pointer border-0 ${isThisMix && mixPlaying ? 'animate-pulse' : ''}`}
      style={{
        fontFamily: "'Courier Prime', monospace",
        fontWeight: 700,
        fontSize: size === 'lg' ? '11px' : size === 'sm' ? '9px' : '9px',
        letterSpacing: size === 'lg' ? '2px' : '1px',
        padding: size === 'lg' ? '4px 12px' : '2px 8px',
        transform: size === 'lg' ? 'rotate(2deg)' : undefined,
      }}
    >
      {label}
    </button>
  )
}

/** ▶ de la ficha, al lado de «Descargar sesión en MP3». El audio es el MP3 alojado. */
export function MixSessionListenButton({ mix, lang }: { mix: Mix; lang: string }) {
  const { playMix, stopMix, currentMix, mixPlaying } = useMixAudioGated()
  const track = getMixTrack(mix)
  if (!track || track.source !== 'mp3') return null
  const es = lang === 'es'
  const isStoppable = currentMix?.id === mix.id && mixPlaying
  return (
    <button
      type="button"
      onClick={() => {
        if (isStoppable) stopMix()
        else playMix(track)
      }}
      className="inline-flex items-center justify-center border-4 border-[var(--ink)] bg-[var(--red)] px-5 py-3 text-white shadow-[6px_6px_0_var(--ink)] transition-transform hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[3px_3px_0_var(--ink)] cursor-pointer"
    >
      <span style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: 'clamp(15px, 2.6vw, 19px)', textTransform: 'uppercase' }}>
        {isStoppable ? (es ? '■ Parar' : '■ Stop') : (es ? '▶ Escuchar' : '▶ Play')}
      </span>
    </button>
  )
}

export { getMixTrack }

type YearGroupKey = number | 'undated'

/** Año calendario UTC de publicación; si no hay `published_at`, el año catalogado (`mix.year`). */
function mixGroupYear(m: Mix): number | null {
  if (m.published_at) {
    const d = new Date(m.published_at)
    if (!Number.isNaN(d.getTime())) return d.getUTCFullYear()
  }
  if (m.year != null && Number.isFinite(Number(m.year))) return Number(m.year)
  return null
}

/** Años numéricos primero (más reciente arriba); «undated» al final. Dentro de cada año: más reciente primero. */
function groupMixesByPublicationYear(items: Mix[]): { key: YearGroupKey; items: Mix[] }[] {
  const map = new Map<YearGroupKey, Mix[]>()
  for (const m of items) {
    const y = mixGroupYear(m)
    const k: YearGroupKey = y == null ? 'undated' : y
    if (!map.has(k)) map.set(k, [])
    map.get(k)!.push(m)
  }
  const numeric = Array.from(map.keys()).filter((k): k is number => k !== 'undated')
  numeric.sort((a, b) => b - a)
  const sortWithin = (row: Mix[]) => [...row].sort((a, b) => mixSortTimestamp(b) - mixSortTimestamp(a))
  const out: { key: YearGroupKey; items: Mix[] }[] = numeric.map((k) => ({
    key: k,
    items: sortWithin(map.get(k)!),
  }))
  const und = map.get('undated')
  if (und && und.length > 0) out.push({ key: 'undated', items: sortWithin(und) })
  return out
}

/** Filtro por año de publicación/catalogación; `undated` = sin año asignable. */
type YearFilterValue = 'all' | 'undated' | number

type MixFilterDict = {
  search_placeholder: string
  year_label: string
  all_years: string
  undated: string
  platform_label: string
  all_platforms: string
  platform_youtube: string
  platform_soundcloud: string
  platform_mixcloud: string
  platform_other: string
  showing: string
  no_results: string
  clear_filters: string
}

const PLATFORM_ORDER = ['youtube', 'soundcloud', 'mixcloud', 'other'] as const satisfies readonly Mix['platform'][]

function platformChipLabel(mf: MixFilterDict, p: Mix['platform']): string {
  const key = `platform_${p}` as keyof MixFilterDict
  const v = mf[key]
  return typeof v === 'string' ? v : p
}

interface Props {
  mixes: Mix[]
  dict: {
    view_large: string
    view_compact: string
    view_list: string
    year_undated?: string
    mix_filter?: MixFilterDict
  }
  lang: string
}

/** Tarjetas por año en el primer pintado; el resto entra por tramos («Ver más»). */
const MIXES_PAGE = 24

export default function MixesExplorer({ mixes, dict, lang }: Props) {
  const [view, setView] = useState<ViewMode>('compact')
  const [search, setSearch] = useState('')
  const [yearFilter, setYearFilter] = useState<YearFilterValue>('all')
  const [platform, setPlatform] = useState<'all' | Mix['platform']>('all')
  const [onlyDownloads, setOnlyDownloads] = useState(false)
  // Cuántas tarjetas se pintan por año. Antes se pintaba TODO el catálogo
  // (las filtradas solo se ocultaban con CSS), con su portada y su botón de
  // favorito cada una: el coste crecía con cada mix nuevo.
  // (Los tramos solo crecen; no se reinician al filtrar para no chocar con el
  // enlace profundo #mix-<id>, que amplía el tramo de su año.)
  const [visibleByYear, setVisibleByYear] = useState<Record<string, number>>({})
  // ID del mix cuyo iframe de YouTube debe arrancar con autoplay=1 tras la
  // navegación desde el buscador global (⌘K) con `?play=1`.
  const [autoplayMixId, setAutoplayMixId] = useState<string | null>(null)
  const { playMix } = useMixAudioGated()

  const mf = dict.mix_filter

  // ---- Deep-link por hash: el buscador global enlaza a /mixes#mix-<id> y
  // añade `?play=1` para autoplay. Limpiamos filtros (para garantizar que la
  // tarjeta esté visible), hacemos scroll y, si el mix tiene audio mp3 o
  // SoundCloud, disparamos `playMix` contra el deck global; si es YouTube,
  // marcamos el id para que su `LazyYouTubeEmbed` monte con `autoplay=1`.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const applyHash = () => {
      const raw = window.location.hash.replace(/^#/, '')
      if (!raw.startsWith('mix-')) return
      const mixId = raw.slice('mix-'.length)
      if (!mixId) return
      const target = mixes.find((m) => m.id === mixId)
      if (!target) return

      const wantsPlay =
        new URLSearchParams(window.location.search).get('play') === '1'

      // Quita cualquier filtro que pudiera ocultar la tarjeta.
      setSearch('')
      setYearFilter('all')
      setPlatform('all')
      setOnlyDownloads(false)
      // Y amplía el tramo de su año para que la tarjeta esté pintada aunque
      // quede más abajo de las primeras MIXES_PAGE.
      for (const g of groupMixesByPublicationYear(mixes)) {
        const pos = g.items.findIndex((m) => m.id === mixId)
        if (pos >= 0) {
          const k = String(g.key)
          setVisibleByYear((v) => ({ ...v, [k]: Math.max(v[k] ?? MIXES_PAGE, pos + 1) }))
          break
        }
      }

      if (wantsPlay) {
        const track = getMixTrack(target)
        if (track) {
          // mp3 / SoundCloud track URL → reproducción desde el deck global.
          playMix(track)
        } else if (extractYouTubeId(target.video_url) && !guestPlaybackDenied()) {
          // YouTube embebido → autoplay=1 en el iframe de esa tarjeta.
          requestYouTubePlay(`mix-${mixId}`)
          setAutoplayMixId(mixId)
        }
        // Limpia `?play=1` para que un refresh no vuelva a disparar.
        try {
          const u = new URL(window.location.href)
          u.searchParams.delete('play')
          window.history.replaceState({}, '', u.toString())
        } catch {
          /* noop */
        }
      }

      // Espera a que el render tras limpiar filtros coloque la tarjeta.
      requestAnimationFrame(() => {
        setTimeout(() => {
          const el = document.getElementById(`mix-${mixId}`)
          if (!el) return
          el.scrollIntoView({ behavior: 'smooth', block: 'center' })
          el.classList.add('!bg-[var(--yellow)]/25')
          setTimeout(() => el.classList.remove('!bg-[var(--yellow)]/25'), 1800)
        }, 160)
      })
    }

    applyHash()
    window.addEventListener('hashchange', applyHash)
    window.addEventListener(SEARCH_NAV_EVENT, applyHash)
    return () => {
      window.removeEventListener('hashchange', applyHash)
      window.removeEventListener(SEARCH_NAV_EVENT, applyHash)
    }
  }, [mixes, playMix])

  const distinctPlatforms = useMemo(() => {
    const s = new Set<Mix['platform']>()
    mixes.forEach((m) => {
      if (m.platform) s.add(m.platform)
    })
    return Array.from(s).sort(
      (a, b) => PLATFORM_ORDER.indexOf(a) - PLATFORM_ORDER.indexOf(b),
    )
  }, [mixes])

  const distinctYears = useMemo(() => {
    const s = new Set<number>()
    mixes.forEach((m) => {
      const y = mixGroupYear(m)
      if (y != null) s.add(y)
    })
    return Array.from(s).sort((a, b) => b - a)
  }, [mixes])

  const hasUndatedMixes = useMemo(
    () => mixes.some((m) => mixGroupYear(m) == null),
    [mixes],
  )

  const isMixVisible = useCallback(
    (m: Mix) => {
      const q = search.toLowerCase().trim()
      if (q) {
        const title = (m.title || '').toLowerCase()
        const artist = (m.artist_name || '').toLowerCase()
        if (!title.includes(q) && !artist.includes(q)) return false
      }
      const gy = mixGroupYear(m)
      if (yearFilter === 'undated') {
        if (gy != null) return false
      } else if (typeof yearFilter === 'number') {
        if (gy !== yearFilter) return false
      }
      if (platform !== 'all' && m.platform !== platform) return false
      if (onlyDownloads && !isDownloadable(m)) return false
      return true
    },
    [search, yearFilter, platform, onlyDownloads],
  )

  const downloadCount = useMemo(() => mixes.filter(isDownloadable).length, [mixes])

  const filtered = useMemo(() => mixes.filter(isMixVisible), [mixes, isMixVisible])

  /** Catálogo completo agrupado por años; el filtro y los tramos se aplican al pintar. */
  const yearGroups = useMemo(() => groupMixesByPublicationYear(mixes), [mixes])

  const hasNonDefaultFilters =
    search.trim() !== '' || yearFilter !== 'all' || platform !== 'all' || onlyDownloads

  const chipBase =
    'shrink-0 cursor-pointer border-[3px] border-[var(--ink)] px-2.5 py-1 transition-colors text-[10px] sm:text-[11px] font-bold uppercase tracking-wider'
  const chipFont: CSSProperties = {
    fontFamily: "'Courier Prime', monospace",
  }
  const liveYear = new Date().getFullYear()
  const yearChip = (active: boolean, marked: boolean) =>
    active
      ? 'bg-[var(--red)] text-white border-[var(--red)]'
      : marked
        ? 'bg-[var(--yellow)]'
        : 'bg-[var(--paper)] hover:bg-[var(--yellow)]'

  function clearFilters() {
    setSearch('')
    setYearFilter('all')
    setPlatform('all')
    setOnlyDownloads(false)
  }

  const es = lang === 'es'

  return (
    <div>
      {downloadCount > 0 ? (
        <button
          type="button"
          onClick={() => setOnlyDownloads((v) => !v)}
          aria-pressed={onlyDownloads}
          className={`mb-6 flex w-full flex-wrap items-center justify-between gap-2 border-4 border-[var(--ink)] px-4 py-3 text-left shadow-[5px_5px_0_var(--ink)] transition-colors cursor-pointer ${
            onlyDownloads ? 'bg-[var(--red)] text-white' : 'bg-[var(--yellow)] text-[var(--ink)] hover:bg-[var(--red)] hover:text-white'
          }`}
        >
          <span style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: 'clamp(13px, 2.4vw, 17px)', textTransform: 'uppercase' }}>
            ⬇ {es
              ? `${downloadCount} ${downloadCount === 1 ? 'sesión para descargar' : 'sesiones para descargar'} en MP3 gratis`
              : `${downloadCount} ${downloadCount === 1 ? 'set' : 'sets'} to download as free MP3`}
          </span>
          <span style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase' }}>
            {onlyDownloads ? (es ? '✕ Ver todas' : '✕ Show all') : es ? 'Ver descargables →' : 'Show downloads →'}
          </span>
        </button>
      ) : null}
      {mf ? (
        <div className="mb-6 border-[3px] border-[var(--ink)] bg-[var(--paper)] shadow-[4px_4px_0_var(--ink)]">
          <div className="flex flex-col gap-3 border-b-[3px] border-[var(--ink)] p-3 sm:flex-row sm:items-center sm:p-4">
            <div className="relative min-w-0 flex-1">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--dim)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" strokeLinecap="round" />
              </svg>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={mf.search_placeholder}
                className="w-full border-[3px] border-[var(--ink)] bg-[var(--paper)] px-4 pl-10 py-2 text-sm focus:outline-none focus:border-[var(--red)] transition-colors"
                style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700 }}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <p
                className="text-[var(--dim)] m-0"
                style={{ fontFamily: "'Special Elite', monospace", fontSize: '14px' }}
              >
                {mf.showing.replace('{n}', String(filtered.length)).replace('{total}', String(mixes.length))}
              </p>
              {hasNonDefaultFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  style={chipFont}
                  className={`${chipBase} bg-[var(--paper)] hover:bg-[var(--yellow)]`}
                >
                  ✕ {mf.clear_filters}
                </button>
              ) : null}
              <ViewToggle view={view} setView={setView} labels={dict} />
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-2 border-b-[3px] border-[var(--ink)] px-3 py-2.5">
            <span
              className="shrink-0 text-[var(--dim)]"
              style={{ fontFamily: "'Courier Prime', monospace", fontSize: '10px', letterSpacing: '2px', textTransform: 'uppercase' }}
            >
              {mf.year_label}
            </span>
            <div className="flex min-w-0 flex-nowrap items-center gap-2 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                style={chipFont}
                className={`${chipBase} ${yearChip(yearFilter === 'all', false)}`}
                onClick={() => setYearFilter('all')}
              >
                {mf.all_years}
              </button>
              {distinctYears.map((y) => (
                <button
                  key={y}
                  type="button"
                  style={chipFont}
                  className={`${chipBase} ${yearChip(yearFilter === y, y === liveYear)}`}
                  onClick={() => setYearFilter(y)}
                >
                  {y}
                </button>
              ))}
              {hasUndatedMixes ? (
                <button
                  type="button"
                  style={chipFont}
                  className={`${chipBase} ${yearChip(yearFilter === 'undated', false)}`}
                  onClick={() => setYearFilter('undated')}
                >
                  {mf.undated}
                </button>
              ) : null}
            </div>
          </div>

          {distinctPlatforms.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <span
                className="shrink-0 text-[var(--dim)] mr-1"
                style={{ fontFamily: "'Courier Prime', monospace", fontSize: '10px', letterSpacing: '2px', textTransform: 'uppercase' }}
              >
                {mf.platform_label}
              </span>
              <button
                type="button"
                style={chipFont}
                className={`${chipBase} ${platform === 'all' ? 'bg-[var(--red)] text-white border-[var(--red)]' : 'bg-[var(--paper)] hover:bg-[var(--yellow)]'}`}
                onClick={() => setPlatform('all')}
              >
                {mf.all_platforms}
              </button>
              {distinctPlatforms.map((p) => (
                <button
                  key={p}
                  type="button"
                  style={chipFont}
                  className={`${chipBase} ${platform === p ? 'bg-[var(--red)] text-white border-[var(--red)]' : 'bg-[var(--paper)] hover:bg-[var(--yellow)]'}`}
                  onClick={() => setPlatform(p)}
                >
                  {platformChipLabel(mf, p)}
                </button>
              ))}
              {downloadCount > 0 ? (
                <button
                  type="button"
                  style={chipFont}
                  aria-pressed={onlyDownloads}
                  className={`${chipBase} ${onlyDownloads ? 'bg-[var(--red)] text-white border-[var(--red)]' : 'bg-[var(--paper)] hover:bg-[var(--yellow)]'}`}
                  onClick={() => setOnlyDownloads((v) => !v)}
                >
                  ⬇ {es ? 'Descargables' : 'Downloadable'} ({downloadCount})
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex justify-end mb-5">
          <ViewToggle view={view} setView={setView} labels={dict} />
        </div>
      )}

      {filtered.length === 0 ? (
        <p
          className="py-12 text-center text-[var(--dim)] border-4 border-[var(--ink)] border-dashed px-4"
          style={{ fontFamily: "'Special Elite', monospace", fontSize: '16px' }}
        >
          {mf?.no_results ?? '—'}
        </p>
      ) : (
        <div className="space-y-10 sm:space-y-14">
          {yearGroups.map(({ key, items: yearItems }, idx) => {
            const title = key === 'undated' ? (dict.year_undated ?? '—') : String(key)
            // Solo las tarjetas que pasan el filtro, y por tramos.
            const visibleItems = yearItems.filter(isMixVisible)
            if (visibleItems.length === 0) return null
            const yearKey = String(key)
            const limit = visibleByYear[yearKey] ?? MIXES_PAGE
            const items = visibleItems.slice(0, limit)
            const remaining = visibleItems.length - items.length
            return (
              <section
                key={String(key)}
                aria-labelledby={`mixes-year-${key}`}
              >
                <h2
                  id={`mixes-year-${key}`}
                  className={`mt-0 mb-4 sm:mb-5 flex items-baseline justify-between gap-4 border-b-[4px] border-[var(--ink)] pb-2 ${idx === 0 ? '' : 'pt-2'}`}
                >
                  <span
                    style={{
                      fontFamily: "'Unbounded', sans-serif",
                      fontWeight: 900,
                      fontSize: 'clamp(26px, 4.5vw, 40px)',
                      letterSpacing: '-0.04em',
                      lineHeight: 1.05,
                    }}
                  >
                    <span className="hl">{title}</span>
                  </span>
                  <span
                    className="shrink-0 text-[var(--dim)]"
                    style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px' }}
                  >
                    {visibleItems.length}{' '}
                    {es
                      ? visibleItems.length === 1
                        ? 'SESIÓN'
                        : 'SESIONES'
                      : visibleItems.length === 1
                        ? 'SESSION'
                        : 'SESSIONS'}
                  </span>
                </h2>
                {view === 'large' ? (
                  <LargeGrid mixes={items} lang={lang} isMixVisible={isMixVisible} autoplayMixId={autoplayMixId} />
                ) : view === 'compact' ? (
                  <CompactGrid mixes={items} lang={lang} isMixVisible={isMixVisible} autoplayMixId={autoplayMixId} />
                ) : (
                  <ListView mixes={items} lang={lang} isMixVisible={isMixVisible} autoplayMixId={autoplayMixId} />
                )}
                {remaining > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleByYear((v) => ({ ...v, [yearKey]: (v[yearKey] ?? MIXES_PAGE) + MIXES_PAGE }))
                    }
                    className="mt-4 w-full cursor-pointer border-[3px] border-[var(--ink)] bg-[var(--paper)] px-4 py-3 text-xs font-black tracking-wider text-[var(--ink)] shadow-[3px_3px_0_var(--ink)] transition-colors hover:bg-[var(--yellow)]"
                    style={{ fontFamily: "'Courier Prime', monospace" }}
                  >
                    {lang === 'es'
                      ? `Ver más (${remaining} restantes) ↓`
                      : `Show more (${remaining} remaining) ↓`}
                  </button>
                ) : null}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}

function PlayLink({ mix }: { mix: Mix }) {
  const track = getMixTrack(mix)
  if (track) return <MixPlayButton mix={mix} size="lg" />
  if (mix.embed_url) {
    return (
      <a href={mix.embed_url} target="_blank" rel="noopener noreferrer" className="absolute bottom-3 right-3 bg-[var(--ink)] text-[var(--yellow)] no-underline hover:bg-[var(--red)] hover:text-white transition-colors" style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', padding: '4px 12px', transform: 'rotate(2deg)' }}>
        ▶ PLAY
      </a>
    )
  }
  return (
    <div className="absolute bottom-3 right-3 bg-[var(--ink)] text-[var(--yellow)]" style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', padding: '4px 12px', transform: 'rotate(2deg)' }}>
      ▶ {mix.platform?.toUpperCase()}
    </div>
  )
}

function isDownloadable(m: Mix): boolean {
  return Boolean(m.slug && m.download_url?.startsWith('https://'))
}

/** Sello «MP3» sobre la portada de una sesión descargable. */
function MixDownloadBadge({ mix }: { mix: Mix }) {
  if (!isDownloadable(mix)) return null
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute left-2 top-2 z-[5] border-[3px] border-[var(--yellow)] bg-[var(--red)] text-white shadow-[3px_3px_0_var(--ink)]"
      style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '11px', letterSpacing: '2px', padding: '2px 8px', transform: 'rotate(-4deg)' }}
    >
      ⬇ MP3
    </span>
  )
}

/** Franja «Descargar MP3» bajo el vídeo; solo si la sesión tiene `download_url`. */
function MixDownloadStrip({ mix, lang, compact = false }: { mix: Mix; lang: string; compact?: boolean }) {
  if (!isDownloadable(mix)) return null
  return (
    <a
      href={`/descargar/${mix.slug}.mp3`}
      download
      rel="noopener"
      className="flex items-center justify-center gap-2 border-b-[3px] border-[var(--ink)] bg-[var(--yellow)] text-[var(--ink)] no-underline transition-colors hover:bg-[var(--red)] hover:text-white"
      style={{
        fontFamily: "'Courier Prime', monospace",
        fontWeight: 700,
        fontSize: compact ? '10px' : '12px',
        letterSpacing: compact ? '1px' : '2px',
        padding: compact ? '5px 6px' : '8px 12px',
        textTransform: 'uppercase',
      }}
    >
      ⬇ {lang === 'es' ? (compact ? 'Descargar MP3' : 'Descargar MP3 gratis') : compact ? 'Download MP3' : 'Free MP3 download'}
    </a>
  )
}

function MixTitleLink({ mix, lang }: { mix: Mix; lang: string }) {
  if (!mix.slug) return <>{mix.title}</>
  return (
    <Link href={`/${lang}/mixes/${mix.slug}`} className="no-underline text-inherit hover:text-[var(--red)] transition-colors">
      {mix.title}
    </Link>
  )
}

const SESSION_VIEW_LABELS = {
  es: { view_large: 'Grande', view_compact: 'Compacto', view_list: 'Lista' },
  en: { view_large: 'Large', view_compact: 'Compact', view_list: 'List' },
}

/** Sesiones de un evento, festival o ficha de mix: mismas tres vistas que /mixes. Compacto por defecto. */
export function MixSessionGrid({ mixes, lang }: { mixes: Mix[]; lang: string }) {
  const [view, setView] = useState<ViewMode>('compact')
  const show = () => true
  return (
    <div>
      <div className="flex justify-end mb-3">
        <ViewToggle view={view} setView={setView} labels={lang === 'es' ? SESSION_VIEW_LABELS.es : SESSION_VIEW_LABELS.en} />
      </div>
      {view === 'large' ? (
        <LargeGrid mixes={mixes} lang={lang} isMixVisible={show} />
      ) : view === 'compact' ? (
        <CompactGrid mixes={mixes} lang={lang} isMixVisible={show} />
      ) : (
        <ListView mixes={mixes} lang={lang} isMixVisible={show} />
      )}
    </div>
  )
}

/** Reproductor principal de /mixes/<slug>: portada + play, iframe solo al pulsar. */
export function MixSessionPlayer({ mix, lang }: { mix: Mix; lang: string }) {
  const { ytId, scTrackUrl } = mixPlaybackEmbed(mix)
  return (
    <div className="relative border-4 border-[var(--ink)] bg-[var(--paper)] shadow-[6px_6px_0_var(--ink)] overflow-hidden">
      <FavoriteButton type="mix" entityId={mix.id} lang={lang} />
      {ytId ? (
        <LazyYouTubeEmbed videoId={ytId} title={mix.title} mixId={mix.id} artist={mix.artist_name} artworkUrl={mix.image_url} />
      ) : scTrackUrl ? (
        <LazySoundCloudEmbed trackUrl={scTrackUrl} title={mix.title} mixId={mix.id} artist={mix.artist_name} artworkUrl={mix.image_url} />
      ) : (
        <div className="relative">
          <CardThumbnail src={mix.image_url} alt={mix.title} aspectClass="aspect-video" />
          {!getMixTrack(mix) && mix.embed_url ? <PlayLink mix={mix} /> : null}
        </div>
      )}
    </div>
  )
}

function LargeGrid({
  mixes,
  lang,
  isMixVisible,
  autoplayMixId,
}: {
  mixes: Mix[]
  lang: string
  isMixVisible: (m: Mix) => boolean
  autoplayMixId?: string | null
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-[18px]">
      {mixes.map((m) => {
        const { ytId, scTrackUrl } = mixPlaybackEmbed(m)
        const visible = isMixVisible(m)
        return (
          <div
            key={m.id}
            id={`mix-${m.id}`}
            className={
              visible
                ? 'border-[3px] border-[var(--ink)] relative transition-all duration-150 bg-[var(--paper)] overflow-hidden group'
                : 'hidden'
            }
          >
            <FavoriteButton type="mix" entityId={m.id} lang={lang} />
            <MixDownloadBadge mix={m} />
            {ytId ? (
              <LazyYouTubeEmbed videoId={ytId} title={m.title} mixId={m.id} autoplay={autoplayMixId === m.id} artist={m.artist_name} artworkUrl={m.image_url} />
            ) : scTrackUrl ? (
              <LazySoundCloudEmbed trackUrl={scTrackUrl} title={m.title} mixId={m.id} artist={m.artist_name} artworkUrl={m.image_url} />
            ) : (
              <CardThumbnail src={m.image_url} alt={m.title} aspectClass="aspect-video" />
            )}
            <MixDownloadStrip mix={m} lang={lang} />
            <div className="p-5 sm:p-7 relative">
              <div className="absolute -top-[6px] left-[20px] w-[60px] h-[18px] z-[1]" style={{ background: 'var(--tape)', transform: 'rotate(-2deg)' }} />
              <div className="flex flex-wrap items-center gap-2">
                <span className="cutout red" style={{ margin: 0 }}>{m.mix_type?.replace('_', ' ')}</span>
                <span style={{ fontFamily: "'Courier Prime', monospace", fontSize: '11px', color: 'var(--dim)' }}>
                  {formatMixDateLine(m, lang)}
                </span>
              </div>
              <div className="mt-3 line-clamp-3" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: 'clamp(14px, 2.5vw, 18px)', textTransform: 'uppercase', letterSpacing: '-0.5px', lineHeight: 1.1 }}>
                <MixTitleLink mix={m} lang={lang} />
              </div>
              <div className="mt-2" style={{ fontFamily: "'Darker Grotesque', sans-serif", fontWeight: 900, fontSize: '14px', color: 'var(--red)' }}>
                {m.artist_name}
              </div>
              {ytId ? (
                <a
                  href={m.video_url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block bg-[var(--ink)] text-[var(--yellow)] no-underline hover:bg-[var(--red)] hover:text-white transition-colors"
                  style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '10px', letterSpacing: '1px', padding: '4px 12px' }}
                >
                  YouTube ↗
                </a>
              ) : scTrackUrl ? (
                <a
                  href={soundCloudOpenHref(scTrackUrl, m.video_url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block bg-[var(--ink)] text-[var(--yellow)] no-underline hover:bg-[var(--red)] hover:text-white transition-colors"
                  style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '10px', letterSpacing: '1px', padding: '4px 12px' }}
                >
                  SoundCloud ↗
                </a>
              ) : (
                <PlayLink mix={m} />
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Fecha y duración, sin repetir la plataforma: el enlace va aparte. */
function mixWhenLine(m: Mix, lang: string): string {
  return formatMixDateLine(m, lang).replace(/^(YouTube|SoundCloud|Mixcloud) · /, '')
}

function PlatformJump({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="shrink-0 bg-[var(--ink)] text-[var(--yellow)] no-underline transition-colors hover:bg-[var(--red)] hover:text-white"
      style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '9px', letterSpacing: '1px', padding: '3px 7px' }}
    >
      {label} ↗
    </a>
  )
}

function CompactGrid({
  mixes,
  lang,
  isMixVisible,
  autoplayMixId,
}: {
  mixes: Mix[]
  lang: string
  isMixVisible: (m: Mix) => boolean
  autoplayMixId?: string | null
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
      {mixes.map((m) => {
        const { ytId, scTrackUrl } = mixPlaybackEmbed(m)
        const visible = isMixVisible(m)
        return (
          <div
            key={m.id}
            id={`mix-${m.id}`}
            className={
              visible
                ? 'group relative flex min-w-0 flex-col overflow-hidden border-[3px] border-[var(--ink)] bg-[var(--paper)] shadow-[3px_3px_0_var(--ink)] transition-colors duration-150 hover:bg-[var(--yellow)]'
                : 'hidden'
            }
          >
            <FavoriteButton type="mix" entityId={m.id} lang={lang} />
            <MixDownloadBadge mix={m} />
            {ytId ? (
              <LazyYouTubeEmbed videoId={ytId} title={m.title} className="border-b-[3px] border-[var(--ink)]" mixId={m.id} autoplay={autoplayMixId === m.id} artist={m.artist_name} artworkUrl={m.image_url} />
            ) : scTrackUrl ? (
              <LazySoundCloudEmbed
                trackUrl={scTrackUrl}
                title={m.title}
                className="border-b-[3px] border-[var(--ink)]"
                mixId={m.id}
                artist={m.artist_name}
                artworkUrl={m.image_url}
              />
            ) : (
              <CardThumbnail src={m.image_url} alt={m.title} aspectClass="aspect-video" />
            )}
            <MixDownloadStrip mix={m} lang={lang} compact />
            <div className="flex min-h-0 min-w-0 flex-grow flex-col gap-1.5 p-3">
              <div
                className="truncate uppercase"
                style={{ fontFamily: "'Darker Grotesque', sans-serif", fontWeight: 900, fontSize: '13px', letterSpacing: '0.04em', color: 'var(--red)', lineHeight: 1.1 }}
              >
                {m.artist_name}
              </div>
              <div
                className="line-clamp-2"
                style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: 'clamp(12px, 1.6vw, 14px)', textTransform: 'uppercase', letterSpacing: '-0.3px', lineHeight: 1.15 }}
              >
                <MixTitleLink mix={m} lang={lang} />
              </div>
              <div className="mt-auto flex items-end justify-between gap-2 pt-1">
                <span
                  className="min-w-0 truncate text-[var(--dim)]"
                  style={{ fontFamily: "'Courier Prime', monospace", fontSize: '10px', letterSpacing: '0.02em' }}
                >
                  {mixWhenLine(m, lang)}
                </span>
                {ytId ? (
                  <PlatformJump href={m.video_url!} label="YouTube" />
                ) : scTrackUrl ? (
                  <PlatformJump href={soundCloudOpenHref(scTrackUrl, m.video_url)} label="SoundCloud" />
                ) : getMixTrack(m) ? (
                  <MixPlayButton mix={m} size="sm" />
                ) : m.embed_url ? (
                  <PlatformJump href={m.embed_url} label="Play" />
                ) : null}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ListView({
  mixes,
  lang,
  isMixVisible,
  autoplayMixId,
}: {
  mixes: Mix[]
  lang: string
  isMixVisible: (m: Mix) => boolean
  autoplayMixId?: string | null
}) {
  return (
    <div className="border-4 border-[var(--ink)]">
      {mixes.map((m) => {
        const { ytId, scTrackUrl } = mixPlaybackEmbed(m)
        const visible = isMixVisible(m)
        if (ytId) {
          return (
            <div
              key={m.id}
              id={`mix-${m.id}`}
              className={
                visible
                  ? 'border-b-[2px] border-[var(--ink)] px-4 sm:px-6 py-4 sm:py-5 transition-all duration-150 hover:bg-[var(--yellow)]/40 relative'
                  : 'hidden'
              }
            >
              <FavoriteButton type="mix" entityId={m.id} lang={lang} />
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="cutout red" style={{ fontSize: '8px', padding: '1px 6px', margin: 0 }}>{m.mix_type?.replace('_', ' ')}</span>
                    <span className="cutout outline" style={{ fontSize: '8px', padding: '1px 6px', margin: 0 }}>
                      {formatMixDateLine(m, lang)}
                    </span>
                  </div>
                  <div className="mt-2" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: 'clamp(13px, 2.5vw, 18px)', textTransform: 'uppercase', letterSpacing: '-0.3px', lineHeight: 1.15 }}>
                    <MixTitleLink mix={m} lang={lang} />
                  </div>
                  <div className="mt-1" style={{ fontFamily: "'Darker Grotesque', sans-serif", fontWeight: 900, fontSize: '14px', color: 'var(--red)' }}>
                    {m.artist_name}
                  </div>
                  <a
                    href={m.video_url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-block bg-[var(--ink)] text-[var(--yellow)] no-underline hover:bg-[var(--red)] hover:text-white transition-colors"
                    style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '10px', letterSpacing: '1px', padding: '4px 10px' }}
                  >
                    YouTube ↗
                  </a>
                </div>
                <div className="w-full shrink-0 lg:max-w-md lg:w-[min(100%,420px)]">
                  <LazyYouTubeEmbed videoId={ytId} title={m.title} className="border-[3px] border-[var(--ink)]" mixId={m.id} autoplay={autoplayMixId === m.id} artist={m.artist_name} artworkUrl={m.image_url} />
                  {m.download_url ? (
                    <div className="border-x-[3px] border-[var(--ink)]">
                      <MixDownloadStrip mix={m} lang={lang} />
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          )
        }
        if (scTrackUrl) {
          return (
            <div
              key={m.id}
              id={`mix-${m.id}`}
              className={
                visible
                  ? 'border-b-[2px] border-[var(--ink)] px-4 sm:px-6 py-4 sm:py-5 transition-all duration-150 hover:bg-[var(--yellow)]/40 relative'
                  : 'hidden'
              }
            >
              <FavoriteButton type="mix" entityId={m.id} lang={lang} />
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="cutout red" style={{ fontSize: '8px', padding: '1px 6px', margin: 0 }}>{m.mix_type?.replace('_', ' ')}</span>
                    <span className="cutout outline" style={{ fontSize: '8px', padding: '1px 6px', margin: 0 }}>
                      {formatMixDateLine(m, lang)}
                    </span>
                  </div>
                  <div className="mt-2" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: 'clamp(13px, 2.5vw, 18px)', textTransform: 'uppercase', letterSpacing: '-0.3px', lineHeight: 1.15 }}>
                    <MixTitleLink mix={m} lang={lang} />
                  </div>
                  <div className="mt-1" style={{ fontFamily: "'Darker Grotesque', sans-serif", fontWeight: 900, fontSize: '14px', color: 'var(--red)' }}>
                    {m.artist_name}
                  </div>
                  <a
                    href={soundCloudOpenHref(scTrackUrl, m.video_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-block bg-[var(--ink)] text-[var(--yellow)] no-underline hover:bg-[var(--red)] hover:text-white transition-colors"
                    style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '10px', letterSpacing: '1px', padding: '4px 10px' }}
                  >
                    SoundCloud ↗
                  </a>
                </div>
                <div className="w-full shrink-0 lg:max-w-md lg:w-[min(100%,420px)]">
                  <LazySoundCloudEmbed trackUrl={scTrackUrl} title={m.title} className="border-[3px] border-[var(--ink)]" mixId={m.id} artist={m.artist_name} artworkUrl={m.image_url} />
                  {m.download_url ? (
                    <div className="border-x-[3px] border-[var(--ink)]">
                      <MixDownloadStrip mix={m} lang={lang} />
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          )
        }
        return (
          <div
            key={m.id}
            id={`mix-${m.id}`}
            className={
              visible
                ? 'flex items-center gap-3 sm:gap-5 px-4 sm:px-6 py-3 border-b-[2px] border-[var(--ink)] transition-all duration-150 hover:bg-[var(--yellow)] group relative'
                : 'hidden'
            }
          >
            <FavoriteButton type="mix" entityId={m.id} lang={lang} className="!top-1/2 !-translate-y-1/2 !right-3" />
            <div className="shrink-0 w-10 h-10 sm:w-12 sm:h-12 overflow-hidden border-[2px] border-[var(--ink)] relative">
              <CardThumbnail src={m.image_url} alt={m.title} aspectClass="aspect-square" frameClass="" />
            </div>
            <div className="flex-grow min-w-0">
              <div className="truncate" style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: 'clamp(12px, 2.5vw, 16px)', textTransform: 'uppercase', letterSpacing: '-0.3px' }}>
                <MixTitleLink mix={m} lang={lang} />
              </div>
              <div className="mt-[2px]" style={{ fontFamily: "'Darker Grotesque', sans-serif", fontWeight: 900, fontSize: '12px', color: 'var(--red)' }}>
                {m.artist_name}
              </div>
            </div>
            <div className="hidden sm:flex gap-2 shrink-0 items-center">
              <span className="cutout red" style={{ fontSize: '8px', padding: '1px 6px', margin: 0 }}>{m.mix_type?.replace('_', ' ')}</span>
              <span className="cutout outline" style={{ fontSize: '8px', padding: '1px 6px', margin: 0 }}>
                {formatMixDateLine(m, lang)}
              </span>
              {getMixTrack(m) ? (
                <MixPlayButton mix={m} size="xs" />
              ) : m.embed_url ? (
                <a href={m.embed_url} target="_blank" rel="noopener noreferrer" className="bg-[var(--ink)] text-[var(--yellow)] no-underline hover:bg-[var(--red)] hover:text-white transition-colors" style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '9px', letterSpacing: '1px', padding: '2px 8px' }}>
                  ▶
                </a>
              ) : null}
            </div>
          </div>
        )
      })}
    </div>
  )
}
