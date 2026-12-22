// ============================================
// OPTIMAL BREAKS — Top de la comunidad (all-time)
// ----------------------------------------------
// Renderiza el ranking acumulado con las canciones más añadidas a "Mis
// Tracks" por toda la comunidad de Optimal Breaks. Hace fetch a
// `/api/public/charts/community-monthly` (que ahora devuelve all-time;
// el slug se conserva por compatibilidad — ver cabecera del endpoint).
//
// Top Optimal: una sola página con dos pestañas. `/[lang]/topoptimal`
// abre en «Actual» (últimos 90 días) y `/[lang]/topalltimes` en
// «Histórico». Cambiar de pestaña cambia la vista ahí mismo, sin navegar:
// solo se reescribe la URL. El top 10 de artistas replica el idioma visual
// de los 40 Breaks (▲/▼/═/NUEVO + semanas) con movimiento reconstruido
// en el endpoint a partir de `created_at`.
// ============================================

'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Locale } from '@/lib/i18n-config'
import { usePreviewAudioGated } from '@/hooks/useGatedDeckAudio'
import type { PreviewTrack, PreviewShareData } from '@/components/DeckAudioProvider'
import { ArtistNames, LabelName } from '@/components/ArtistNames'
import CardThumbnail from '@/components/CardThumbnail'
import CountryBadge from '@/components/CountryBadge'
import { CountryFlagSvg } from '@/components/country-flag-svgs'
import { countryDisplayFromCode } from '@/lib/seo'
import SaveTrackButton from '@/components/SaveTrackButton'
import LoadingBreaks from '@/components/LoadingBreaks'
import VideoShareButtons from '@/components/VideoShareButtons'
import { useAuth } from '@/components/AuthProvider'
import { savedRowsMatcher, useSavedChartTracks, useSavesGate } from '@/hooks/useUserData'
import {
  VOTE_ERAS,
  VOTE_FORMATS,
  VOTE_SCENES,
  guestPlaybackDenied,
  type VoteEra,
  type VoteFormat,
  type VoteScene,
} from '@/lib/saves-gate'
import { isSoundCloudTrackEmbedUrl } from '@/components/SoundCloudVisualEmbed'
import { aiShareCaption, buildPageVideoCaption, type SharePlatform } from '@/lib/share-caption'
import type { ReelFormat } from '@/lib/reel-renderer'
import TrackShareButton, { BandcampLinkButton, BeatportLinkButton, SpotifyLinkButton, TidalLinkButton } from '@/components/TrackShareButton'
import { ExclusiveFullBanner, GiftDownloadLink, exclusiveRowClass, fullPlayClass, fullPlayLabel } from '@/components/GiftDownloadBox'
import {
  buildFullArtistSlugMap,
  buildFullLabelSlugMap,
  filterArtistSlugMapForNames,
  normalizeArtistKey,
  splitArtistDisplayLine,
} from '@/lib/artist-slug-map'
import { createBrowserSupabase } from '@/lib/supabase'
import {
  formatTrackReleaseDisplay,
  isAdvanceRelease,
  buildTrackSharePath,
  buildVinylSharePath,
  buildBeatportSharePath,
  extractBeatportTrackId,
  trackStoryMeta,
  buildAbsoluteShareUrl,
  TRACK_REMOVED_EVENT,
  playFromTrackRemovedEvent,
  removedPlayHitsCatalogRow,
} from '@/lib/share-track'
import { extractYouTubeId, LazyYouTubeEmbed } from '@/components/YouTubeEmbed'
import {
  requestYouTubePlay,
  releaseYouTubePlay,
  subscribeYouTubePlay,
} from '@/lib/youtube-play-coordinator'
import { logTrackPlay } from '@/lib/track-play-log'
import { catalogLockScreenFields } from '@/lib/now-playing-session'
import type { SavedChartTrackSnapshot } from '@/types/database'

const COMMUNITY_TOP_LIMIT = 100
/** Primer vistazo del tablero de artistas; el resto hasta 50 va tras «Cargar más». */
const ARTISTS_VISIBLE_INITIAL = 10
/** Ventana de la pestaña «Actual»: mismos saves que el histórico, últimos 90 días. */
export const TOP_ACTUAL_DAYS = 90

type TopChart = 'all' | 'actual'

/** Cada pestaña tiene su URL: la de siempre para el histórico, la casa para el actual. */
function topChartPath(lang: Locale, chart: TopChart): string {
  return chart === 'actual' ? `/${lang}/topoptimal` : `/${lang}/topalltimes`
}

function topChartFromPath(pathname: string | null, lang: Locale): TopChart | null {
  if (pathname === `/${lang}/topoptimal`) return 'actual'
  if (pathname === `/${lang}/topalltimes`) return 'all'
  return null
}

type ChartTrackSource = 'chart' | 'featured' | 'vinyl' | 'beatport_top'
type PlaybackKind = 'beatport' | 'bandcamp' | 'youtube'

interface CommunityTopTrack {
  rank: number
  canonical_key: string
  title: string
  mix_name: string | null
  artists: string
  label: string | null
  year: number | null
  release_date: string | null
  bpm: number | null
  music_key: string | null
  artwork_url: string | null
  external_url: string | null
  youtube_url: string | null
  spotify_url: string | null
  tidal_url: string | null
  bandcamp_url?: string | null
  sample_url: string | null
  full_audio_url?: string | null
  platform?: string | null
  playback_kind: PlaybackKind
  save_count: number
  unique_users: number
  first_saved_at: string | null
  last_saved_at: string | null
  sources: ChartTrackSource[]
  primary: { source: ChartTrackSource; id: string; week_date: string | null }
  /** Origen OB agregado desde saves beatport_top con `snapshot.origin` (API community-monthly). */
  beatport_share_origin: { kind: 'artist' | 'label'; slug: string } | null
}

interface CommunityTopArtist {
  rank: number
  name: string
  save_count: number
  unique_users: number
  unique_tracks: number
  slug: string | null
  image_url?: string | null
  country?: string | null
  previous_rank?: number | null
  weeks_in_top10?: number
  weeks_at_1?: number
  /** Sus 3 temas más votados (orden del Top 100 de temas). */
  top_tracks?: CommunityTopTrack[]
}

interface CommunityTopCountry {
  rank: number
  /** ISO 3166-1 alpha-2 en minúsculas (es, gb, us…). */
  iso: string
  save_count: number
  /** Artistas del catálogo de ese país con al menos un save. */
  artist_count: number
  unique_users: number
}

interface ApiResponse {
  scope: 'all_time'
  totals: { saves: number; unique_tracks: number; unique_users: number }
  top_tracks: CommunityTopTrack[]
  top_artists?: CommunityTopArtist[]
  top_countries?: CommunityTopCountry[]
  /** Tops congelados (`top_freezes`): foto de `at`, vuelve a moverse en `until`. */
  frozen?: { at: string; until: string }
}

function artistTrackRowKey(rank: number, t: CommunityTopTrack): string {
  return `community-artist-${rank}-${t.canonical_key}`.replace(/[^a-zA-Z0-9_-]+/g, '-')
}

function freezeStamp(iso: string, lang: Locale): string {
  return new Date(iso).toLocaleString(lang === 'es' ? 'es-ES' : 'en-GB', {
    timeZone: 'Europe/Madrid',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

interface Props {
  lang: Locale
  dict: any
  /**
   * Página /votatus20: la urna. No es el Top: sale todo el catálogo por tandas, en orden
   * aleatorio, con filtros de época, escena y formato y un buscador. Sin puestos, sin
   * recuentos, sin artistas ni países y sin los temas que la cuenta ya tenía al entrar.
   */
  pickMode?: boolean
  /** Pestaña con la que abre la página: `actual` (90 días) o `all` (histórico). */
  chart?: TopChart
}

/** Respuesta de `/api/public/charts/section?kind=vote`. */
interface VoteBatchResponse {
  tracks: CommunityTopTrack[]
  total: number
  hasMore: boolean
}

const VOTE_TOTALS = { saves: 0, unique_tracks: 0, unique_users: 0 }

const VOTE_ERA_LABELS: Record<VoteEra, { es: string; en: string }> = {
  '2026': { es: '2026', en: '2026' },
  '2020': { es: '2020–2025', en: '2020–2025' },
  '2010': { es: '2010–2019', en: '2010–2019' },
  '2000': { es: '2000–2009', en: '2000–2009' },
  old: { es: 'Antes de 2000', en: 'Before 2000' },
}

const VOTE_SCENE_LABELS: Record<VoteScene, { es: string; en: string }> = {
  es: { es: 'España', en: 'Spain' },
  uk: { es: 'Reino Unido', en: 'UK' },
  us: { es: 'EE. UU.', en: 'USA' },
  au: { es: 'Australia y NZ', en: 'Australia & NZ' },
  east: { es: 'Rusia y Este', en: 'Russia & East' },
  world: { es: 'Resto del mundo', en: 'Rest of the world' },
  none: { es: 'Sin clasificar', en: 'Unclassified' },
}

const VOTE_FORMAT_LABELS: Record<VoteFormat, { es: string; en: string }> = {
  store: { es: 'Tienda (preview)', en: 'Store (preview)' },
  youtube: { es: 'YouTube (tema entero)', en: 'YouTube (full track)' },
}

/** Grupo de casillas de la urna. Todas encendidas al entrar: el filtro quita, no propone. */
function VoteChips<T extends string>({
  legend,
  all,
  on,
  labels,
  lang,
  quick = true,
  onChange,
}: {
  legend: string
  all: readonly T[]
  on: T[]
  labels: Record<T, { es: string; en: string }>
  lang: Locale
  /** Atajos «todas · ninguna» (con dos casillas no hacen falta). */
  quick?: boolean
  onChange: (next: T[]) => void
}) {
  const es = lang === 'es'
  const quickClass =
    'cursor-pointer border-0 bg-transparent p-0 text-[10px] font-bold underline text-[var(--ink)]/60 hover:text-[var(--red)] touch-manipulation'
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1.5 flex w-full flex-wrap items-baseline gap-x-2 p-0 text-[10px] font-black uppercase tracking-[2px] text-[var(--ink)]">
        <span>{legend}</span>
        {quick ? (
          <span className="flex items-baseline gap-1.5 normal-case tracking-normal">
            <button type="button" className={quickClass} onClick={() => onChange([...all])}>
              {es ? 'todas' : 'all'}
            </button>
            <span className="text-[var(--ink)]/30" aria-hidden>·</span>
            <button type="button" className={quickClass} onClick={() => onChange([])}>
              {es ? 'ninguna' : 'none'}
            </button>
          </span>
        ) : null}
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {all.map((value) => {
          const active = on.includes(value)
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(all.filter((v) => (v === value ? !active : on.includes(v))))}
              className={`min-h-[36px] cursor-pointer border-2 border-[var(--ink)] px-2.5 py-1 text-[11px] font-black tracking-wide transition-colors touch-manipulation select-none
                ${active ? 'bg-[var(--ink)] text-[var(--paper)]' : 'bg-transparent text-[var(--ink)]/45 line-through hover:text-[var(--ink)]'}`}
            >
              {labels[value][es ? 'es' : 'en']}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Tema que solo está en SoundCloud: suena por el widget, en la misma barra de abajo. */
function soundCloudPlaybackUrl(t: CommunityTopTrack): string | null {
  if ((t.platform || '').toLowerCase() !== 'soundcloud') return null
  const sample = (t.sample_url || '').trim()
  if (/api\.soundcloud\.com\/tracks\//i.test(sample)) return sample
  const link = (t.external_url || '').trim()
  return link && isSoundCloudTrackEmbedUrl(link) ? link : null
}

function previewAudioSrc(sampleUrl: string, kind: PlaybackKind, externalUrl: string | null): string {
  if (kind === 'bandcamp' && externalUrl) {
    return `/api/bandcamp-preview?track=${encodeURIComponent(externalUrl)}`
  }
  try {
    const host = new URL(sampleUrl).hostname.toLowerCase()
    if (host === 'geo-samples.beatport.com' || host === 'geo-media.beatport.com') {
      return `/api/audio-proxy?url=${encodeURIComponent(sampleUrl)}`
    }
  } catch { /* use raw url */ }
  return sampleUrl
}

function canonicalUrlForTrack(t: CommunityTopTrack): string | null {
  if (t.primary.source === 'vinyl') return t.youtube_url || t.external_url || null
  return t.external_url || null
}

function snapshotForBeatportTop(t: CommunityTopTrack): SavedChartTrackSnapshot {
  const isVinyl = t.primary.source === 'vinyl'
  const beatportUrl = isVinyl
    ? (t.external_url && t.external_url !== t.youtube_url ? t.external_url : null)
    : t.external_url
  const snap: SavedChartTrackSnapshot = {
    title: t.title,
    mix_name: t.mix_name,
    artists: t.artists,
    label: t.label,
    year: t.year,
    release_date: t.release_date,
    bpm: t.bpm,
    music_key: t.music_key,
    artwork_url: t.artwork_url,
    beatport_url: beatportUrl,
    sample_url: t.sample_url,
    full_audio_url: t.full_audio_url ?? null,
    spotify_url: t.spotify_url ?? null,
    tidal_url: t.tidal_url ?? null,
    bandcamp_url: t.bandcamp_url ?? null,
  }
  if (t.beatport_share_origin) {
    snap.origin = {
      kind: t.beatport_share_origin.kind,
      slug: t.beatport_share_origin.slug,
      id: '',
    }
  }
  return snap
}

function ArtistMovementIndicator({
  rank,
  previousRank,
  dict,
}: {
  rank: number
  previousRank: number | null | undefined
  dict: any
}) {
  const c = dict.charts
  if (previousRank == null) {
    return (
      <span className="inline-block px-1.5 py-0.5 text-[10px] font-black tracking-widest bg-[var(--acid)] text-[var(--ink)] border-2 border-[var(--ink)]">
        {c.new_entry}
      </span>
    )
  }
  const diff = previousRank - rank
  if (diff > 0) {
    return (
      <span className="text-green-600 font-bold text-xs" title={c.position_up}>
        ▲ {diff}
      </span>
    )
  }
  if (diff < 0) {
    return (
      <span className="text-red-600 font-bold text-xs" title={c.position_down}>
        ▼ {Math.abs(diff)}
      </span>
    )
  }
  return (
    <span className="text-[var(--ink)]/50 font-bold text-xs" title={c.position_same}>
      ═
    </span>
  )
}

function leaderHeadline(leader: CommunityTopArtist, cm: Record<string, string>): string | null {
  if (leader.rank !== 1) return null
  const name = leader.name
  const prev = leader.previous_rank
  const weeks = leader.weeks_at_1 ?? 1
  if (prev == null) {
    return (cm.leader_new || 'Nuevo nº 1: {name}').replace('{name}', name)
  }
  if (prev > 1) {
    return (cm.leader_climbs || '{name} escala al nº 1 (+{n})')
      .replace('{name}', name)
      .replace('{n}', String(prev - 1))
  }
  if (weeks >= 4) {
    return (cm.leader_streak || '{name} lleva {n} semanas en el nº 1')
      .replace('{name}', name)
      .replace('{n}', String(weeks))
  }
  return (cm.leader_holds || '{name} se mantiene en el nº 1').replace('{name}', name)
}

/** Rama de laurel olímpica (flanquea el medallón del podio de países). */
function LaurelBranch({ mirrored = false, className = '' }: { mirrored?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 44"
      className={className}
      style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden
    >
      <path d="M15 42 C8 34 4 24 6 8" fill="none" stroke="currentColor" strokeWidth="2" />
      <ellipse cx="6" cy="7" rx="2.4" ry="4.8" transform="rotate(-16 6 7)" fill="currentColor" />
      <ellipse cx="5" cy="16" rx="2.5" ry="5.2" transform="rotate(-30 5 16)" fill="currentColor" />
      <ellipse cx="7" cy="25" rx="2.7" ry="5.4" transform="rotate(-42 7 25)" fill="currentColor" />
      <ellipse cx="11" cy="33" rx="2.7" ry="5.4" transform="rotate(-54 11 33)" fill="currentColor" />
    </svg>
  )
}

function RankOrderBadge({ rank }: { rank: number }) {
  // Mismo sello en el top de artistas y en el de temas. La fila de temas no enseña el recuento.
  const triple = rank >= 100
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 font-black leading-none border-[3px] border-[var(--ink)] bg-[var(--yellow)] text-[var(--ink)]
        w-14 h-14 sm:w-20 sm:h-20
        ${triple ? 'text-lg sm:text-2xl' : 'text-2xl sm:text-4xl'}
      `}
      style={{ fontFamily: "'Unbounded', sans-serif" }}
      title={`#${rank}`}
      aria-label={`#${rank}`}
    >
      {rank}
    </span>
  )
}

export default function CommunityMonthlyTop({ lang, dict, pickMode = false, chart: initialChart = 'all' }: Props) {
  const c = dict.charts
  const cm = c.community_monthly || {}
  const [chart, setChart] = useState<TopChart>(initialChart)
  const actual = chart === 'actual'
  const chartPath = topChartPath(lang, chart)
  const chartCopy = {
    kicker: actual ? (cm.actual_kicker || (lang === 'es' ? 'TOP ACTUAL' : 'CURRENT TOP')) : (cm.kicker || 'TOP HISTÓRICO'),
    title: actual ? (cm.actual_title || (lang === 'es' ? 'Top actual' : 'Current top')) : (cm.title || 'Top histórico'),
    subtitle: actual
      ? (cm.actual_subtitle || (lang === 'es'
        ? 'Las canciones más añadidas a "Mis Tracks" en los últimos 90 días. Mismo ranking que el histórico — saves reales — recortado a lo reciente.'
        : 'The most-saved tracks in the last 90 days. Same ranking as the all-time top — real saves — cut to what is recent.'))
      : (cm.subtitle || 'Las canciones más añadidas a "Mis Tracks" por toda la comunidad Optimal Breaks. Ranking acumulado desde el día uno — sin votos, sin encuestas, solo saves reales.'),
    artists_subtitle: actual
      ? (cm.actual_artists_subtitle || (lang === 'es'
        ? 'Los artistas que más salen en las canciones guardadas en los últimos 90 días. El puesto cambia en vivo con cada save; las flechas comparan con el puesto de hace 7 días en esta misma ventana.'
        : 'The artists who show up most on tracks saved in the last 90 days. Rank moves live with each save; the arrows compare against the rank 7 days ago in this same window.'))
      : (cm.artists_subtitle || 'Who shows up most across the tracks the community adds to My Tracks.'),
  }
  const { isAdmin, loading: authLoading } = useAuth()
  const { userId: gateUserId, storeReady: savedStoreReady } = useSavesGate()
  const { saved: savedRows } = useSavedChartTracks()

  // /votatus20: foto de la biblioteca al entrar. Lo que ya estaba guardado no sale en la
  // lista; lo que se guarda aquí se queda a la vista con su ✓ (se puede deshacer).
  const [pickBaseline, setPickBaseline] = useState<{ userId: string; rows: typeof savedRows } | null>(null)
  if (pickMode && gateUserId && savedStoreReady && pickBaseline?.userId !== gateUserId) {
    setPickBaseline({ userId: gateUserId, rows: savedRows })
  }
  /** Con sesión, la lista espera a saber qué tiene ya la cuenta (si no, las filas saldrían y se irían). */
  const pickPending = pickMode && (authLoading || (!!gateUserId && pickBaseline?.userId !== gateUserId))

  const [data, setData] = useState<ApiResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [artistSlugMap, setArtistSlugMap] = useState<Record<string, string>>({})
  const [labelSlugMap, setLabelSlugMap] = useState<Record<string, string>>({})
  const [shuffleMode, setShuffleMode] = useState(false)
  const [showAllArtists, setShowAllArtists] = useState(false)
  /** Vinilo YouTube abierto en fila (embed inline, no cola global). */
  const [openYoutubeKey, setOpenYoutubeKey] = useState<string | null>(null)

  const toggleYoutubeEmbed = useCallback((key: string) => {
    if (openYoutubeKey !== key && guestPlaybackDenied()) return
    setOpenYoutubeKey((prev) => {
      if (prev === key) {
        releaseYouTubePlay(key)
        return null
      }
      requestYouTubePlay(key)
      logTrackPlay(key)
      return key
    })
  }, [openYoutubeKey])

  useEffect(() => {
    return subscribeYouTubePlay((activeId) => {
      setOpenYoutubeKey((prev) => (prev && activeId !== prev ? null : prev))
    })
  }, [])

  // /votatus20: la urna. Todo encendido al entrar; apagar una casilla quita esa parte del
  // catálogo. Lo que se pide al servidor va con la cuenta como semilla (su baraja es fija).
  const [voteEras, setVoteEras] = useState<VoteEra[]>(() => [...VOTE_ERAS])
  const [voteScenes, setVoteScenes] = useState<VoteScene[]>(() => [...VOTE_SCENES])
  const [voteFormats, setVoteFormats] = useState<VoteFormat[]>(() => [...VOTE_FORMATS])
  const [voteSearch, setVoteSearch] = useState('')
  const [voteQuery, setVoteQuery] = useState('')
  const [voteTotal, setVoteTotal] = useState<number | null>(null)
  const [voteHasMore, setVoteHasMore] = useState(false)
  const [voteNextBatch, setVoteNextBatch] = useState(1)
  /** Cada consulta nueva invalida las respuestas que aún estén en camino. */
  const fetchTicket = useRef(0)

  useEffect(() => {
    const timer = window.setTimeout(() => setVoteQuery(voteSearch.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [voteSearch])

  /** Un grupo sin ninguna casilla no deja nada que enseñar: no se pregunta al servidor. */
  const voteNothing = voteEras.length === 0 || voteScenes.length === 0 || voteFormats.length === 0
  const voteParams = useMemo(() => {
    const params = new URLSearchParams({ kind: 'vote', seed: gateUserId || 'anon' })
    if (voteEras.length < VOTE_ERAS.length) params.set('eras', voteEras.join(','))
    if (voteScenes.length < VOTE_SCENES.length) params.set('scenes', voteScenes.join(','))
    if (voteFormats.length < VOTE_FORMATS.length) params.set('formats', voteFormats.join(','))
    if (voteQuery) params.set('q', voteQuery)
    return params.toString()
  }, [gateUserId, voteEras, voteScenes, voteFormats, voteQuery])

  // Top Optimal: lo ya bajado de cada pestaña (volver a una no pide nada) y la petición
  // en curso de cada una (la precarga y el clic comparten la misma).
  const chartCache = useRef<Partial<Record<TopChart, ApiResponse>>>({})
  const chartRequests = useRef<Partial<Record<TopChart, Promise<ApiResponse>>>>({})
  const loadTopChart = useCallback((which: TopChart, viaCdn = false): Promise<ApiResponse> => {
    const running = chartRequests.current[which]
    if (running) return running
    const request = (async () => {
      const params = new URLSearchParams({ limit: String(COMMUNITY_TOP_LIMIT) })
      if (which === 'actual') params.set('days', String(TOP_ACTUAL_DAYS))
      // La precarga de la pestaña que no se ve va por la CDN (5 min): sin esto, cada visita
      // haría el recuento entero dos veces contra la base.
      if (viaCdn) params.set('cached', '1')
      const res = await fetch(`/api/public/charts/community-monthly?${params}`, { cache: 'no-store' })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.error || `HTTP ${res.status}`)
      }
      const json = (await res.json()) as ApiResponse
      chartCache.current[which] = json
      return json
    })()
    chartRequests.current[which] = request
    // Un fallo no se queda guardado: el siguiente intento vuelve a pedir.
    request.catch(() => {
      if (chartRequests.current[which] === request) delete chartRequests.current[which]
    })
    return request
  }, [])

  const fetchData = useCallback(async () => {
    const ticket = ++fetchTicket.current
    setLoading(true)
    setError(null)
    try {
      let json: ApiResponse
      if (pickMode) {
        let batch: VoteBatchResponse = { tracks: [], total: 0, hasMore: false }
        if (!voteNothing) {
          const res = await fetch(`/api/public/charts/section?${voteParams}&batch=0`, { cache: 'no-store' })
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          batch = (await res.json()) as VoteBatchResponse
        }
        if (ticket !== fetchTicket.current) return
        setVoteTotal(batch.total)
        setVoteHasMore(batch.hasMore)
        setVoteNextBatch(1)
        json = { scope: 'all_time', totals: VOTE_TOTALS, top_tracks: batch.tracks }
      } else {
        json = chartCache.current[chart] ?? (await loadTopChart(chart))
        if (ticket !== fetchTicket.current) return
      }
      setData(json)
    } catch (e) {
      if (ticket === fetchTicket.current) setError(e instanceof Error ? e.message : String(e))
    } finally {
      if (ticket === fetchTicket.current) setLoading(false)
    }
  }, [pickMode, voteNothing, voteParams, chart, loadTopChart])

  useEffect(() => {
    // La urna espera a saber quién es la cuenta: su baraja depende de ella.
    if (pickMode && authLoading) return
    fetchData()
  }, [fetchData, pickMode, authLoading])

  // Top Optimal: con la pestaña abierta ya pintada (en directo), la otra se baja por detrás
  // para que el cambio sea inmediato. Esa copia sale de la CDN (`cached=1`, 5 min) y no
  // repite el recuento contra la base en cada visita.
  const chartReady = !pickMode && !loading && !error && !!data
  useEffect(() => {
    if (!chartReady) return
    const other: TopChart = chart === 'actual' ? 'all' : 'actual'
    if (chartCache.current[other]) return
    const timer = window.setTimeout(() => {
      loadTopChart(other, true).catch(() => { /* se pedirá al pulsar la pestaña */ })
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [chartReady, chart, loadTopChart])

  /** Cambio de pestaña en la misma página: ni navegación ni recarga. */
  const selectChart = useCallback((next: TopChart) => {
    if (next === chart) return
    const cached = chartCache.current[next] ?? null
    // Lo que venía en camino era de la otra pestaña.
    fetchTicket.current++
    setChart(next)
    setData(cached)
    setLoading(!cached)
    setError(null)
    setShowAllArtists(false)
    setOpenYoutubeKey((prev) => {
      if (prev) releaseYouTubePlay(prev)
      return null
    })
    try {
      // Next sincroniza `usePathname` con replaceState: el menú y compartir ven la URL nueva.
      window.history.replaceState(null, '', topChartPath(lang, next))
    } catch {
      /* sin History API la pestaña cambia igual */
    }
  }, [chart, lang])

  // Si la URL cambia por fuera (menú «Top Optimal» estando en el histórico), la pestaña la
  // sigue. Solo reacciona a un cambio de ruta: el clic de la pestaña ya dejó todo puesto.
  // La vista se vacía aquí y el efecto de carga la rellena (de la copia guardada, si la hay).
  const pathname = usePathname()
  const [seenPathname, setSeenPathname] = useState(pathname)
  if (seenPathname !== pathname) {
    setSeenPathname(pathname)
    const fromPath = pickMode ? null : topChartFromPath(pathname, lang)
    if (fromPath && fromPath !== chart) {
      setChart(fromPath)
      setData(null)
      setLoading(true)
      setError(null)
      setShowAllArtists(false)
      setOpenYoutubeKey(null)
    }
  }

  // «Cargar más» de la urna: la tanda siguiente se añade debajo; lo de arriba no se mueve.
  const [loadingMore, setLoadingMore] = useState(false)
  const loadMoreTracks = useCallback(async () => {
    const ticket = fetchTicket.current
    setLoadingMore(true)
    try {
      const res = await fetch(`/api/public/charts/section?${voteParams}&batch=${voteNextBatch}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const batch = (await res.json()) as VoteBatchResponse
      // Si mientras tanto cambió un filtro, esta tanda ya no es de la lista que se ve.
      if (ticket !== fetchTicket.current) return
      setData((prev) => {
        if (!prev) return prev
        const have = new Set(prev.top_tracks.map((t) => t.canonical_key))
        return { ...prev, top_tracks: [...prev.top_tracks, ...batch.tracks.filter((t) => !have.has(t.canonical_key))] }
      })
      setVoteTotal(batch.total)
      setVoteHasMore(batch.hasMore)
      setVoteNextBatch((n) => n + 1)
    } catch {
      /* se queda con lo que había; el botón sigue ahí para reintentar */
    } finally {
      setLoadingMore(false)
    }
  }, [voteParams, voteNextBatch])

  useEffect(() => {
    const onRemoved = (event: Event) => {
      const play = playFromTrackRemovedEvent(event)
      if (!play) return
      const keep = (t: CommunityTopTrack) => !removedPlayHitsCatalogRow(play, {
        id: t.primary.id,
        source: t.primary.source,
        linkUrl: t.external_url,
      })
      const strip = (prev: ApiResponse | null): ApiResponse | null => {
        if (!prev) return prev
        return {
          ...prev,
          top_tracks: prev.top_tracks.filter(keep),
          top_artists: prev.top_artists?.map((a) => ({
            ...a,
            top_tracks: a.top_tracks?.filter(keep),
          })),
        }
      }
      setData(strip)
      // La otra pestaña, si ya estaba bajada, tampoco lo vuelve a enseñar.
      for (const which of ['all', 'actual'] as const) {
        const cached = chartCache.current[which]
        if (cached) chartCache.current[which] = strip(cached) ?? cached
      }
    }
    window.addEventListener(TRACK_REMOVED_EVENT, onRemoved)
    return () => window.removeEventListener(TRACK_REMOVED_EVENT, onRemoved)
  }, [])

  // Enlaces a fichas de artista (misma lógica que ChartView / Mis Tracks).
  useEffect(() => {
    const tracks = data?.top_tracks
    if (!tracks?.length) {
      setArtistSlugMap({})
      return
    }
    let cancelled = false
    ;(async () => {
      const names = new Set<string>()
      for (const t of tracks) {
        for (const name of splitArtistDisplayLine(t.artists || '')) names.add(name)
      }
      if (names.size === 0) {
        if (!cancelled) setArtistSlugMap({})
        return
      }
      const supabase = createBrowserSupabase()
      const { data: rows } = await supabase.from('artists').select('slug, name, name_display').limit(5000)
      if (cancelled) return
      const full = buildFullArtistSlugMap(
        (rows as { slug: string; name: string | null; name_display: string | null }[]) || [],
      )
      for (const t of tracks) {
        const o = t.beatport_share_origin
        if (t.primary.source === 'beatport_top' && o?.kind === 'artist' && o.slug) {
          for (const name of splitArtistDisplayLine(t.artists || '')) {
            const key = normalizeArtistKey(name)
            if (key) full[key] = o.slug
          }
        }
      }
      setArtistSlugMap(filterArtistSlugMapForNames(full, names))
    })()
    return () => { cancelled = true }
  }, [data?.top_tracks])

  useEffect(() => {
    const tracks = data?.top_tracks
    if (!tracks?.length) {
      setLabelSlugMap({})
      return
    }
    let cancelled = false
    ;(async () => {
      const names = new Set<string>()
      for (const t of tracks) {
        const name = (t.label || '').trim()
        if (name) names.add(name)
      }
      if (names.size === 0) {
        if (!cancelled) setLabelSlugMap({})
        return
      }
      const supabase = createBrowserSupabase()
      const { data: rows } = await supabase.from('labels').select('slug, name').limit(5000)
      if (cancelled) return
      const full = buildFullLabelSlugMap(
        ((rows as { slug: string; name: string | null }[]) || []).map((r) => ({
          slug: r.slug,
          name: r.name,
          name_display: null,
        })),
      )
      for (const t of tracks) {
        const o = t.beatport_share_origin
        if (t.primary.source === 'beatport_top' && o?.kind === 'label' && o.slug) {
          const key = normalizeArtistKey(t.label || '')
          if (key) full[key] = o.slug
        }
      }
      setLabelSlugMap(filterArtistSlugMapForNames(full, names, { labelSuffixes: true }))
    })()
    return () => { cancelled = true }
  }, [data?.top_tracks])

  // Calcula el share del mini reproductor con la MISMA lógica que la fila
  // visible (ver render: chart/featured → /charts?play=..; vinyl → vinyl;
  // beatport_top con origen → ficha; sin origen → URL externa). Sin esto
  // el "🔗" no aparece en el player cuando el usuario navega a otra ruta.
  const shareForCommunityTop = useCallback((t: CommunityTopTrack): PreviewShareData | undefined => {
    if (t.primary.source === 'chart' || t.primary.source === 'featured') {
      return {
        mode: 'chart',
        source: t.primary.source,
        trackId: t.primary.id,
        weekDate: t.primary.week_date ?? null,
      }
    }
    if (t.primary.source === 'vinyl') {
      return { mode: 'path', path: buildVinylSharePath(lang, t.primary.id) }
    }
    if (t.primary.source === 'beatport_top') {
      const bpId = extractBeatportTrackId(t.external_url)
      const o = t.beatport_share_origin
      const storyMeta = trackStoryMeta({
        title: t.title,
        mix_name: t.mix_name,
        artists: t.artists,
        label: t.label,
        year: t.year,
        artwork_url: t.artwork_url,
      })
      if (o?.slug && bpId && (o.kind === 'artist' || o.kind === 'label')) {
        const folder = o.kind === 'artist' ? 'artists' : 'labels'
        return { mode: 'path', path: buildBeatportSharePath(`/${lang}/${folder}/${o.slug}`, bpId), storyMeta }
      }
      if (t.external_url) return { mode: 'url', externalUrl: t.external_url, storyMeta }
    }
    return undefined
  }, [lang])

  // Construye la cola de previews con los samples disponibles del top.
  // Adjuntamos `save` con la misma lógica que la fila visible: modo URL
  // para los tracks cuya fuente primaria es `beatport_top` (no tienen fila
  // propia, viven solo como JSONB) y modo ref para el resto.
  // Cola del reproductor global: solo samples Beatport/Bandcamp (<audio>).
  // Vinilos YouTube: ▶ en fila abre embed inline (como /mixes), no entran en PLAY ALL.
  const previewItem = useCallback((t: CommunityTopTrack, rowKey: string): PreviewTrack | null => {
      // Un tema solo-SoundCloud no tiene archivo: su `sample_url` es la URL del widget.
      const soundCloudUrl = t.full_audio_url ? null : soundCloudPlaybackUrl(t)
      const src = soundCloudUrl
        ? ''
        : t.full_audio_url
          ? t.full_audio_url
          : t.playback_kind === 'bandcamp' && t.external_url
            ? previewAudioSrc('', t.playback_kind, t.external_url)
            : t.sample_url
              ? previewAudioSrc(t.sample_url, t.playback_kind, t.external_url)
              : ''
      if (!src && !soundCloudUrl) return null
      return {
        rowKey,
        src,
        soundCloudUrl,
        title: t.title,
        artist: t.artists,
        artworkUrl: t.artwork_url || null,
        ...catalogLockScreenFields(t.mix_name, t.label),
        domId: rowKey,
        // Vuelta al origen desde el mini reproductor: el Top 100 público (o la urna).
        // Las filas se montan al terminar el fetch; el reproductor reintenta
        // el scroll hasta encontrarlas.
        originPath: pickMode ? `/${lang}/votatus20` : chartPath,
        save: t.primary.source === 'beatport_top' && t.external_url
          ? {
              mode: 'url',
              externalUrl: t.external_url,
              externalTrackId: t.primary.id,
              canonicalUrl: t.external_url,
              snapshot: snapshotForBeatportTop(t),
            }
          : {
              mode: 'ref',
              source: t.primary.source,
              trackId: t.primary.id,
              canonicalUrl: canonicalUrlForTrack(t),
              snapshot: snapshotForBeatportTop(t),
            },
        share: shareForCommunityTop(t),
      }
  }, [shareForCommunityTop, lang, pickMode, chartPath])

  // /votatus20 (bloqueo hasta 20 temas, src/lib/saves-gate.ts): las tandas llegan ya
  // barajadas del servidor (orden fijo por cuenta, sin repetir artista dentro de la
  // tanda). Aquí solo se quita lo que la cuenta ya tenía guardado al entrar.
  // En /topalltimes la lista es el Top 100 de siempre.
  const topTracks = data?.top_tracks
  const trackRows = useMemo<CommunityTopTrack[]>(() => {
    if (!topTracks) return []
    if (!pickMode) return topTracks.slice(0, COMMUNITY_TOP_LIMIT)
    const had = gateUserId && pickBaseline?.userId === gateUserId ? savedRowsMatcher(pickBaseline.rows) : null
    if (!had) return topTracks
    return topTracks.filter(
      (t) =>
        !had({
          source: t.primary.source,
          id: t.primary.id,
          url: t.external_url,
          snapshot: { title: t.title, mix_name: t.mix_name, artists: t.artists },
        }),
    )
  }, [topTracks, pickMode, gateUserId, pickBaseline])
  const canLoadMoreTracks = pickMode && !pickPending && voteHasMore
  /** Cambiar un filtro no desmonta la lista: se atenúa hasta que llega la nueva. */
  const refreshing = pickMode && loading && !!topTracks?.length
  const blocking = loading && !refreshing

  const previewBundle = useMemo<PreviewTrack[]>(() => {
    const out: PreviewTrack[] = []
    for (const t of trackRows) {
      const item = previewItem(t, `community-top-${t.canonical_key}`)
      if (item) out.push(item)
    }
    return out
  }, [trackRows, previewItem])

  /** Cola del top de artistas: sus 3 temas, artista tras artista. */
  const artistBundle = useMemo<PreviewTrack[]>(() => {
    const out: PreviewTrack[] = []
    for (const a of data?.top_artists ?? []) {
      for (const t of a.top_tracks ?? []) {
        const item = previewItem(t, artistTrackRowKey(a.rank, t))
        if (item) out.push(item)
      }
    }
    return out
  }, [data, previewItem])

  // Cada pestaña es su propia cola: la fila que suena en una no se marca en la otra.
  const groupKey = actual ? 'community-top-actual' : 'community-top-all-time'
  const artistGroupKey = actual ? 'community-top-artists-actual' : 'community-top-artists'

  const {
    previewQueue, previewIndex, previewGroupKey, previewPlaying,
    playPreviewQueue, stopPreview, togglePreview,
  } = usePreviewAudioGated()

  const isGroupActive = previewGroupKey === groupKey
  const playFromIndex = useCallback((bundleIdx: number) => {
    const rowKey = previewBundle[bundleIdx]?.rowKey
    if (!rowKey) return
    // Si esta fila ya es la que suena, toggle pausa/reanudar en vez de
    // re-lanzar la cola (el icono ❚❚ debe DETENER, no reiniciar el tema).
    if (isGroupActive && previewQueue[previewIndex]?.rowKey === rowKey) {
      togglePreview()
      return
    }
    const baseQueue = shuffleMode && isGroupActive ? previewQueue : previewBundle
    const idx = baseQueue.findIndex((m) => m.rowKey === rowKey)
    if (idx < 0) {
      setShuffleMode(false)
      playPreviewQueue(previewBundle, bundleIdx, groupKey)
      return
    }
    if (!shuffleMode || !isGroupActive) setShuffleMode(false)
    playPreviewQueue(baseQueue, idx, groupKey)
  }, [previewBundle, previewQueue, previewIndex, shuffleMode, isGroupActive, playPreviewQueue, togglePreview, groupKey])

  const onStop = useCallback(() => {
    stopPreview()
    setShuffleMode(false)
  }, [stopPreview])

  const onPlayAll = useCallback(() => {
    if (previewBundle.length === 0) return
    setShuffleMode(false)
    playPreviewQueue(previewBundle, 0, groupKey)
  }, [previewBundle, playPreviewQueue, groupKey])

  const onPlayShuffle = useCallback(() => {
    if (previewBundle.length === 0) return
    const queue = [...previewBundle]
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[queue[i], queue[j]] = [queue[j], queue[i]]
    }
    setShuffleMode(true)
    playPreviewQueue(queue, 0, groupKey)
  }, [previewBundle, playPreviewQueue, groupKey])

  const activeRowKey = isGroupActive ? previewQueue[previewIndex]?.rowKey ?? null : null
  const activeArtistRowKey = previewGroupKey === artistGroupKey ? previewQueue[previewIndex]?.rowKey ?? null : null
  const playArtistTrack = useCallback((rowKey: string) => {
    if (activeArtistRowKey === rowKey) {
      togglePreview()
      return
    }
    const idx = artistBundle.findIndex((m) => m.rowKey === rowKey)
    if (idx < 0) return
    setShuffleMode(false)
    playPreviewQueue(artistBundle, idx, artistGroupKey)
  }, [activeArtistRowKey, artistBundle, playPreviewQueue, togglePreview, artistGroupKey])
  const artistLeaderLine = data?.top_artists?.[0] ? leaderHeadline(data.top_artists[0], cm) : null
  const artistRows = data?.top_artists || []
  const visibleArtists = showAllArtists ? artistRows : artistRows.slice(0, ARTISTS_VISIBLE_INITIAL)
  const hiddenArtists = Math.max(0, artistRows.length - ARTISTS_VISIBLE_INITIAL)

  const artistsBlock =
    !loading && !error && data && artistRows.length > 0 ? (
      <section id="community-top-artists" className="mb-12 sm:mb-16 scroll-mt-24">
        <header className="px-4 sm:px-0 mb-6 sm:mb-8">
          <span
            className="inline-block px-2 py-1 text-[10px] font-black tracking-[4px] bg-[var(--ink)] text-[var(--paper)] border-2 border-[var(--ink)] mb-3"
            style={{ fontFamily: "'Courier Prime', monospace" }}
          >
            {cm.artists_kicker || 'TOP 10 SAVED ARTISTS'}
          </span>
          <h2
            className="text-3xl sm:text-5xl lg:text-6xl font-black leading-[0.95] mb-3"
            style={{ fontFamily: "'Unbounded', sans-serif", color: 'var(--ink)' }}
          >
            {(cm.artists_title || 'Top {n} most-saved artists').replace('{n}', String(artistRows.length))}
          </h2>
          <p
            className="text-sm sm:text-base text-[var(--ink)]/60 max-w-4xl"
            style={{ fontFamily: "'Courier Prime', monospace" }}
          >
            {chartCopy.artists_subtitle}
          </p>
          {artistLeaderLine ? (
            <p
              className="text-sm sm:text-base text-[var(--ink)] font-bold mt-3"
              style={{ fontFamily: "'Courier Prime', monospace" }}
            >
              {artistLeaderLine}
            </p>
          ) : null}
        </header>
        <ol className="border-[3px] border-[var(--ink)] bg-[var(--paper)] divide-y-2 divide-[var(--ink)] mx-2 sm:mx-0">
          {visibleArtists.map((a) => {
            const nameEl = a.slug ? (
              <Link
                href={`/${lang}/artists/${a.slug}`}
                className="font-black text-[var(--ink)] hover:text-[var(--red)] no-underline transition-colors"
                style={{ fontFamily: "'Unbounded', sans-serif" }}
              >
                {a.name}
              </Link>
            ) : (
              <span
                className="font-black text-[var(--ink)]"
                style={{ fontFamily: "'Unbounded', sans-serif" }}
              >
                {a.name}
              </span>
            )
            const isLeader = a.rank === 1
            const weeksAt1 = a.weeks_at_1 ?? 0
            const weeksIn = a.weeks_in_top10 ?? 1
            const weekLabel = isLeader && weeksAt1 > 1
              ? (cm.artists_weeks_at_1 || '{n} sem. nº 1').replace('{n}', String(weeksAt1))
              : !isLeader && weeksIn > 1
                ? (c.weeks_in_chart || '{n} sem.').replace('{n}', String(weeksIn))
                : null
            const portrait = (
              <div className="h-14 w-14 sm:h-20 sm:w-20 shrink-0 overflow-hidden border-[3px] border-[var(--ink)] bg-[var(--paper-dark)]">
                <CardThumbnail
                  src={a.image_url}
                  alt={a.name}
                  aspectClass="aspect-square"
                  frameClass=""
                />
              </div>
            )
            return (
              <li
                key={`${a.rank}-${a.name}`}
                className="flex flex-col md:flex-row md:items-center gap-2.5 md:gap-4 px-3 py-2.5 sm:px-4 sm:py-3 hover:bg-[var(--yellow)]/10 transition-colors"
              >
                <div className="flex items-center gap-3 sm:gap-4 min-w-0 md:w-[42%] md:shrink-0">
                <RankOrderBadge rank={a.rank} />
                {a.slug ? (
                  <Link
                    href={`/${lang}/artists/${a.slug}`}
                    className="shrink-0 no-underline"
                    aria-hidden
                    tabIndex={-1}
                  >
                    {portrait}
                  </Link>
                ) : (
                  portrait
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                    <ArtistMovementIndicator rank={a.rank} previousRank={a.previous_rank} dict={dict} />
                    {weekLabel ? (
                      <span
                        className="text-[10px] text-[var(--ink)]/40 font-bold tracking-wider"
                        style={{ fontFamily: "'Courier Prime', monospace" }}
                      >
                        {weekLabel}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="text-sm sm:text-base truncate min-w-0">{nameEl}</div>
                    {a.country ? (
                      <CountryBadge
                        country={a.country}
                        lang={lang}
                        size="xs"
                        variant="accent"
                        showLabel={false}
                        className="shrink-0"
                      />
                    ) : null}
                  </div>
                  <div
                    className="text-[10px] sm:text-[11px] text-[var(--ink)]/50 font-bold tabular-nums mt-0.5"
                    style={{ fontFamily: "'Courier Prime', monospace" }}
                  >
                    {a.save_count} {cm.artists_saves || 'saves'}
                    {' · '}
                    {a.unique_users} {cm.artists_fans || 'fans'}
                    {' · '}
                    {a.unique_tracks} {cm.artists_tracks || 'tracks'}
                  </div>
                </div>
                </div>
                {a.top_tracks && a.top_tracks.length > 0 ? (
                  <ul className="m-0 p-0 list-none min-w-0 flex-1">
                    {a.top_tracks.map((t) => {
                      const rowKey = artistTrackRowKey(a.rank, t)
                      const playable = artistBundle.some((m) => m.rowKey === rowKey)
                      const isOn = activeArtistRowKey === rowKey && previewPlaying
                      const fallbackHref = t.youtube_url || t.external_url
                      const mix = t.mix_name && !/^original mix$/i.test(t.mix_name) ? t.mix_name : ''
                      const subline = [t.artists, t.label].filter(Boolean).join(' · ')
                      return (
                        <li
                          key={rowKey}
                          id={rowKey}
                          onClick={(e) => {
                            if (!playable || (e.target as HTMLElement).closest('button, a')) return
                            playArtistTrack(rowKey)
                          }}
                          className={`flex items-center gap-2 py-1.5 border-t-[2px] border-[var(--ink)]/10 first:border-t-0 ${playable ? 'cursor-pointer hover:bg-[var(--yellow)]/15' : ''} ${isOn ? 'bg-[var(--red)]/15' : ''}`}
                        >
                          <div className="w-9 shrink-0">
                            <CardThumbnail
                              src={t.artwork_url || null}
                              alt={t.title}
                              aspectClass="aspect-square"
                              frameClass="border-[2px] border-[var(--ink)]"
                              sizes="36px"
                            />
                          </div>
                          {playable ? (
                            <button
                              type="button"
                              onClick={() => playArtistTrack(rowKey)}
                              aria-label={`${isOn ? 'Pause' : 'Play'} ${t.artists} — ${t.title}`}
                              className={`h-[32px] w-[32px] shrink-0 rounded-full border-[2px] border-[var(--ink)] text-[11px] font-black flex items-center justify-center cursor-pointer touch-manipulation transition-colors
                                ${isOn ? 'bg-[var(--yellow)] text-[var(--ink)]' : 'bg-[var(--red)] text-white hover:bg-[var(--ink)]'}`}
                              style={{ fontFamily: "'Courier Prime', monospace" }}
                            >
                              {isOn ? '❚❚' : '▶'}
                            </button>
                          ) : fallbackHref ? (
                            <a
                              href={fallbackHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`${t.artists} — ${t.title}`}
                              className="h-[32px] w-[32px] shrink-0 rounded-full border-[2px] border-[var(--ink)] text-[11px] font-black flex items-center justify-center no-underline bg-[var(--red)] text-white hover:bg-[var(--ink)]"
                            >
                              ↗
                            </a>
                          ) : (
                            <span className="h-[32px] w-[32px] shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-[12px] sm:text-[13px] font-bold leading-tight truncate text-[var(--ink)]"
                              style={{ fontFamily: "'Courier Prime', monospace" }}
                            >
                              {t.title}
                              {mix ? ` (${mix})` : ''}
                            </div>
                            <div
                              className="text-[10px] sm:text-[11px] text-[var(--dim)] truncate"
                              style={{ fontFamily: "'Courier Prime', monospace" }}
                            >
                              {subline}
                            </div>
                          </div>
                          {t.primary.source === 'beatport_top' && t.external_url ? (
                            <SaveTrackButton
                              externalUrl={t.external_url}
                              externalTrackId={t.primary.id}
                              snapshot={snapshotForBeatportTop(t)}
                              canonicalUrl={t.external_url}
                              lang={lang}
                              size="sm"
                            />
                          ) : (
                            <SaveTrackButton
                              source={t.primary.source}
                              trackId={t.primary.id}
                              canonicalUrl={canonicalUrlForTrack(t)}
                              snapshot={snapshotForBeatportTop(t)}
                              lang={lang}
                              size="sm"
                            />
                          )}
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
              </li>
            )
          })}
        </ol>
        {!showAllArtists && hiddenArtists > 0 && (
          <button
            type="button"
            onClick={() => setShowAllArtists(true)}
            className="mt-1 min-h-[44px] w-[calc(100%-1rem)] sm:w-full mx-2 sm:mx-0 border-2 border-[var(--ink)] bg-[var(--paper)] px-3 py-2 text-[11px] sm:text-xs font-black tracking-wider text-[var(--ink)] hover:bg-[var(--cyan)] hover:text-white transition-colors touch-manipulation"
            style={{ fontFamily: "'Courier Prime', monospace" }}
            title={cm.artists_load_more_title || cm.artists_load_more || 'Cargar más'}
          >
            {cm.artists_load_more || 'Cargar más'}
          </button>
        )}
        {showAllArtists && hiddenArtists > 0 && (
          <button
            type="button"
            onClick={() => {
              setShowAllArtists(false)
              document.getElementById('community-top-artists')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
            className="mt-1 min-h-[44px] w-[calc(100%-1rem)] sm:w-full mx-2 sm:mx-0 border-2 border-[var(--ink)] bg-[var(--paper)] px-3 py-2 text-[11px] sm:text-xs font-black tracking-wider text-[var(--ink)] hover:bg-[var(--cyan)] hover:text-white transition-colors touch-manipulation"
            style={{ fontFamily: "'Courier Prime', monospace" }}
            title={cm.artists_show_less_title || cm.artists_show_less || 'Ver menos'}
          >
            {cm.artists_show_less || 'Ver menos'}
          </button>
        )}
      </section>
    ) : null

  // Podio de países — estética cartel olímpico años 30 (Berlín '36):
  // banderines verticales colgando de una viga negra (el oro al centro,
  // cuelga más largo), medallón oro/plata/bronce con numeral romano y
  // laureles, filete decó y remate en punta de banderín.
  const countryRows = data?.top_countries || []
  // Podio proporcional: el país nº1 (más saves) = 100% de la altura; el resto según sus saves.
  const maxCountrySaves = Math.max(...countryRows.map((c) => c.save_count), 1)
  // Compresión de la diferencia: conservamos el 75% del hueco respecto al líder (−25%), para que
  // se note la proporción sin que el podio se dispare de alto. nº1 sigue en 100%.
  const POD_SPREAD = 0.75
  const podRatio = (saves: number) => 1 - (1 - Math.min(1, saves / maxCountrySaves)) * POD_SPREAD
  const minPodRatio = countryRows.length
    ? Math.max(0.001, Math.min(...countryRows.map((c) => podRatio(c.save_count))))
    : 1
  // Contenido mínimo del banderín (medalla + bandera + nombre a 2 líneas + número + etiquetas):
  // el banderín más corto no puede bajar de aquí o se recorta. El líder se escala a partir de esto.
  // Tope anti-torres por si el nº3 fuese ínfimo.
  const POD_CONTENT_MIN_SM = 395 // escritorio (incluye rombo + tramo mínimo de cinta)
  const POD_CONTENT_MIN = 275 // móvil
  const podMaxSm = Math.min(720, Math.max(360, Math.round(POD_CONTENT_MIN_SM / minPodRatio)))
  const podMax = Math.min(560, Math.max(250, Math.round(POD_CONTENT_MIN / minPodRatio)))
  const countriesBlock =
    !loading && !error && data && countryRows.length > 0 ? (
      <section id="community-top-countries" className="mb-12 sm:mb-16 scroll-mt-24">
        <header className="px-4 sm:px-0 mb-6 sm:mb-8">
          <span
            className="inline-block px-2 py-1 text-[10px] font-black tracking-[4px] bg-[var(--uv)] text-white border-2 border-[var(--ink)] mb-3"
            style={{ fontFamily: "'Courier Prime', monospace" }}
          >
            {cm.countries_kicker || 'PODIO DE PAÍSES'}
          </span>
          <h2
            className="text-3xl sm:text-5xl lg:text-6xl font-black leading-[0.95] mb-3"
            style={{ fontFamily: "'Unbounded', sans-serif", color: 'var(--ink)' }}
          >
            {cm.countries_title || '¿Qué escena manda?'}
          </h2>
          <p
            className="text-sm sm:text-base text-[var(--ink)]/60 max-w-4xl"
            style={{ fontFamily: "'Courier Prime', monospace" }}
          >
            {cm.countries_subtitle ||
              'Los tres países cuyos artistas acumulan más saves en Mis Tracks. Cuentan todos los artistas del catálogo con al menos un save — el podio suma los saves de cada bandera.'}
          </p>
        </header>
        <div className="mx-2 sm:mx-0">
          {/* Viga de la que cuelgan los banderines (con remaches). */}
          <div className="relative h-3 sm:h-4 bg-[var(--ink)]">
            <span className="absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[var(--paper)]/80" />
            <span className="absolute right-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[var(--paper)]/80" />
          </div>
          {/* El banderín más largo es el que más saves acumula (líder = 100%); el resto cuelga proporcionalmente. */}
          <div className="grid grid-cols-3 items-start gap-3 sm:gap-8 px-2 sm:px-10">
            {countryRows.map((ct) => {
              // El oro va al centro (orden visual 2º · 1º · 3º) y cuelga más.
              const orderCls = ct.rank === 1 ? 'order-2' : ct.rank === 2 ? 'order-1' : 'order-3'
              // Altura según saves respecto al líder (nº1 = 100%), con la diferencia comprimida −25%.
              const saveRatio = podRatio(ct.save_count)
              const hangMobile = Math.round(saveRatio * podMax)
              const hangDesktop = Math.round(saveRatio * podMaxSm)
              const medal = ct.rank === 1
                ? {
                    bg: '#C9A227',
                    roman: 'I',
                    label: cm.countries_medal_gold || 'ORO',
                  }
                : ct.rank === 2
                  ? {
                      bg: '#A8ADB4',
                      roman: 'II',
                      label: cm.countries_medal_silver || 'PLATA',
                    }
                  : {
                      bg: '#A9713D',
                      roman: 'III',
                      label: cm.countries_medal_bronze || 'BRONCE',
                    }
              const countryName = countryDisplayFromCode(ct.iso, lang) || ct.iso.toUpperCase()
              const artistsLabel = (ct.artist_count === 1
                ? cm.countries_artist_one || '{n} artista con saves'
                : cm.countries_artists || '{n} artistas con saves'
              ).replace('{n}', String(ct.artist_count))
              return (
                <div key={ct.iso} className={`flex flex-col ${orderCls}`}>
                  <div
                    className="flex flex-col items-center border-[3px] border-t-0 border-b-0 border-[var(--ink)] bg-[var(--paper)] px-1.5 pt-4 sm:px-4 sm:pt-7 text-center min-h-[var(--pod-h)] sm:min-h-[var(--pod-h-sm)]"
                    style={{ ['--pod-h' as string]: `${hangMobile}px`, ['--pod-h-sm' as string]: `${hangDesktop}px` }}
                  >
                    {/* Medallón con numeral romano, flanqueado por laureles. */}
                    <div className="flex items-center justify-center gap-0.5 sm:gap-1.5">
                      <LaurelBranch className="w-3.5 h-8 sm:w-5 sm:h-11 text-[var(--ink)]/65 shrink-0" />
                      <span
                        className="inline-flex items-center justify-center w-11 h-11 sm:w-16 sm:h-16 rounded-full border-[3px] border-[var(--ink)] shadow-[inset_0_0_0_3px_rgba(0,0,0,0.18)]"
                        style={{ backgroundColor: medal.bg }}
                        title={`#${ct.rank}`}
                      >
                        <span
                          className="font-black text-base sm:text-2xl leading-none text-[var(--ink)]"
                          style={{ fontFamily: "'Unbounded', sans-serif" }}
                        >
                          {medal.roman}
                        </span>
                      </span>
                      <LaurelBranch mirrored className="w-3.5 h-8 sm:w-5 sm:h-11 text-[var(--ink)]/65 shrink-0" />
                    </div>
                    <div
                      className="mt-1.5 sm:mt-2 text-[8px] sm:text-[10px] font-bold tracking-[3px] sm:tracking-[4px] text-[var(--ink)]/60 uppercase"
                      style={{ fontFamily: "'Courier Prime', monospace" }}
                    >
                      {medal.label}
                    </div>
                    <CountryFlagSvg iso={ct.iso} size="lg" className="block mt-3 sm:mt-5" />
                    <div
                      className="mt-2 sm:mt-4 text-[10px] sm:text-base font-black uppercase leading-tight break-words tracking-[1px] sm:tracking-[3px]"
                      style={{ fontFamily: "'Unbounded', sans-serif", color: 'var(--ink)' }}
                    >
                      {countryName}
                    </div>
                    {/* Filete decó línea–rombo–línea. */}
                    <div className="flex items-center gap-1.5 w-3/4 my-2 sm:my-4">
                      <span className="flex-1 h-[2px] bg-[var(--ink)]/50" />
                      <span className="w-1.5 h-1.5 rotate-45 bg-[var(--ink)] shrink-0" />
                      <span className="flex-1 h-[2px] bg-[var(--ink)]/50" />
                    </div>
                    <div
                      className="text-2xl sm:text-4xl font-black tabular-nums leading-none"
                      style={{ fontFamily: "'Unbounded', sans-serif", color: 'var(--ink)' }}
                    >
                      {ct.save_count}
                    </div>
                    <div
                      className="mt-1 text-[8px] sm:text-[10px] font-bold tracking-[3px] sm:tracking-[4px] text-[var(--ink)]/55 uppercase"
                      style={{ fontFamily: "'Courier Prime', monospace" }}
                    >
                      {cm.countries_saves || 'saves'}
                    </div>
                    <div
                      className="mt-2 sm:mt-3 text-[9px] sm:text-[11px] font-bold text-[var(--ink)]/60 tabular-nums"
                      style={{ fontFamily: "'Courier Prime', monospace" }}
                    >
                      {artistsLabel}
                    </div>
                    {/* Cola minimalista (deco olímpico años 30): una sola línea vertical roja
                        que rellena el sobrante del banderín, rematada en rombo. */}
                    <div className="mt-3 sm:mt-4 flex-1 w-full flex flex-col items-center justify-start">
                      <span className="w-[2px] sm:w-[3px] flex-1 min-h-[8px] bg-[var(--red)]" />
                      <span className="mt-1.5 w-2 h-2 sm:w-2.5 sm:h-2.5 rotate-45 bg-[var(--red)] shrink-0" />
                    </div>
                  </div>
                  {/* Punta del banderín (V invertida con borde). */}
                  <svg
                    viewBox="0 0 100 18"
                    preserveAspectRatio="none"
                    className="block w-full h-4 sm:h-6 -mt-px"
                    aria-hidden
                  >
                    <polygon points="0,0 100,0 50,16" style={{ fill: 'var(--paper)' }} />
                    <path
                      d="M0 0 L50 16 L100 0"
                      fill="none"
                      style={{ stroke: 'var(--ink)' }}
                      strokeWidth="3"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                </div>
              )
            })}
          </div>
        </div>
      </section>
    ) : null

  return (
    <>
      {pickMode ? null : <TopChartTabs lang={lang} chart={chart} cm={cm} onSelect={selectChart} />}

      {data?.frozen && !pickMode && !actual ? (
        <p
          className="mx-2 sm:mx-0 mb-8 border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-3 py-2 text-[12px] sm:text-[13px] font-bold text-[var(--ink)]"
          style={{ fontFamily: "'Courier Prime', monospace" }}
        >
          {lang === 'es'
            ? `Ranking congelado el ${freezeStamp(data.frozen.at, lang)}: no se mueve hasta el ${freezeStamp(data.frozen.until, lang)}. Los votos de estos días se guardan y se suman entonces.`
            : `Ranking frozen on ${freezeStamp(data.frozen.at, lang)}: it stays put until ${freezeStamp(data.frozen.until, lang)}. Votes from these days are saved and added then.`}
        </p>
      ) : null}

      {pickMode ? null : artistsBlock}

      {pickMode ? null : countriesBlock}

      <section id="community-top" className="mb-12 sm:mb-16 scroll-mt-24">
      <header className="px-4 sm:px-0 mb-6 sm:mb-8">
        <span
          className="inline-block px-2 py-1 text-[10px] font-black tracking-[4px] bg-[var(--acid)] text-[var(--ink)] border-2 border-[var(--ink)] mb-3"
          style={{ fontFamily: "'Courier Prime', monospace" }}
        >
          {pickMode ? (lang === 'es' ? 'VOTA TUS 20' : 'VOTE YOUR 20') : chartCopy.kicker}
        </span>
        <h2
          className="text-3xl sm:text-5xl lg:text-6xl font-black leading-[0.95] mb-3"
          style={{ fontFamily: "'Unbounded', sans-serif", color: 'var(--ink)' }}
        >
          {pickMode ? (lang === 'es' ? 'Todo el catálogo' : 'The whole catalogue') : chartCopy.title}
        </h2>
        <p
          className="text-sm sm:text-base text-[var(--ink)]/60 max-w-4xl"
          style={{ fontFamily: "'Courier Prime', monospace" }}
        >
          {pickMode
            ? lang === 'es'
              ? `Aquí no hay ranking: sale todo lo que hay en la web, en orden aleatorio, sin puestos ni recuentos. Busca lo tuyo o quita épocas y escenas, dale al play y pulsa + en las que te gusten${gateUserId ? '. Solo salen las que aún no tienes' : ''}.`
              : `There is no ranking here: everything on the site comes up in random order, with no positions and no counts. Search for what you like or switch off eras and scenes, press play and hit + on the ones you like${gateUserId ? '. Only the ones you don’t have yet show up' : ''}.`
            : chartCopy.subtitle}
        </p>
      </header>

      <div className="border-[3px] border-[var(--ink)] bg-[var(--paper)] overflow-hidden mx-2 sm:mx-0">
        {pickMode ? (
          <div
            className="flex flex-col gap-3 border-b-4 border-[var(--ink)] bg-[var(--paper)] px-3 py-3 sm:px-4 sm:py-4"
            style={{ fontFamily: "'Courier Prime', monospace" }}
          >
            <label className="flex flex-col gap-1.5">
              <span className="text-[10px] font-black uppercase tracking-[2px] text-[var(--ink)]">
                {lang === 'es' ? 'Buscar' : 'Search'}
              </span>
              <input
                type="search"
                value={voteSearch}
                onChange={(e) => setVoteSearch(e.target.value)}
                maxLength={80}
                enterKeyHint="search"
                autoComplete="off"
                placeholder={lang === 'es' ? 'Artista, sello o título' : 'Artist, label or title'}
                className="min-h-[44px] w-full border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3 text-base font-bold text-[var(--ink)] placeholder:text-[var(--ink)]/40 focus:outline-none focus:bg-[var(--yellow)]/20"
                style={{ fontFamily: "'Courier Prime', monospace" }}
              />
            </label>
            <VoteChips
              legend={lang === 'es' ? 'Época' : 'Era'}
              all={VOTE_ERAS}
              on={voteEras}
              labels={VOTE_ERA_LABELS}
              lang={lang}
              onChange={setVoteEras}
            />
            <VoteChips
              legend={lang === 'es' ? 'Escena' : 'Scene'}
              all={VOTE_SCENES}
              on={voteScenes}
              labels={VOTE_SCENE_LABELS}
              lang={lang}
              onChange={setVoteScenes}
            />
            <VoteChips
              legend={lang === 'es' ? 'Formato' : 'Format'}
              all={VOTE_FORMATS}
              on={voteFormats}
              labels={VOTE_FORMAT_LABELS}
              lang={lang}
              quick={false}
              onChange={setVoteFormats}
            />
            <p className="m-0 text-[11px] leading-snug text-[var(--ink)]/55">
              {lang === 'es'
                ? 'Al entrar está todo encendido. La escena es el país del artista (o de su sello). En cada tanda no se repite artista.'
                : 'Everything is on when you arrive. The scene is the country of the artist (or of the label). No artist repeats within a batch.'}
            </p>
          </div>
        ) : null}
        <div
          className="flex flex-wrap items-center gap-2 sm:gap-3 px-3 py-3 sm:px-4 sm:py-3.5 border-b-4 border-[var(--ink)] bg-[var(--paper-dark)]"
          style={{ fontFamily: "'Courier Prime', monospace" }}
        >
          <span className="text-xs sm:text-sm font-bold tracking-wide text-[var(--ink)] flex-1 min-w-[10rem]">
            {pickMode ? (
              <span className="font-black uppercase">
                {loading || pickPending || voteTotal === null
                  ? lang === 'es' ? 'Orden aleatorio' : 'Random order'
                  : lang === 'es'
                    ? `${voteTotal.toLocaleString('es-ES')} canciones · orden aleatorio`
                    : `${voteTotal.toLocaleString('en-GB')} tracks · random order`}
              </span>
            ) : (
              actual ? (
                <>{cm.tab_actual || (lang === 'es' ? 'Actual' : 'Current')}: <span className="font-black uppercase">{cm.tab_actual_hint || (lang === 'es' ? 'Últimos 90 días' : 'Last 90 days')}</span></>
              ) : (
                <>{cm.scope_label || 'Histórico'}: <span className="font-black uppercase">{cm.all_time || 'Todo el tiempo'}</span></>
              )
            )}
          </span>
          {!pickMode && data && data.totals.saves > 0 && (
            <span className="text-[10px] sm:text-xs text-[var(--ink)]/60 font-bold tabular-nums">
              {(cm.summary || '{tracks} temas · {users} fans · {saves} saves')
                .replace('{tracks}', String(data.totals.unique_tracks))
                .replace('{users}', String(data.totals.unique_users))
                .replace('{saves}', String(data.totals.saves))}
            </span>
          )}
          {previewBundle.length > 0 && (
            isGroupActive ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 text-[10px] sm:text-[11px] font-black tracking-wider border-2 border-[var(--ink)] bg-[var(--red)] text-white transition-all cursor-pointer touch-manipulation select-none whitespace-nowrap"
                style={{ fontFamily: "'Courier Prime', monospace" }}
                title={c.stop_all_title}
              >
                {c.stop_all}
                <span className="text-[9px] font-bold opacity-80 tabular-nums">
                  {c.play_all_counter
                    .replace('{current}', String(previewIndex + 1))
                    .replace('{total}', String(previewQueue.length))}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onPlayAll}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 text-[10px] sm:text-[11px] font-black tracking-wider border-2 border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--red)] hover:text-white transition-all cursor-pointer touch-manipulation select-none whitespace-nowrap"
                  style={{ fontFamily: "'Courier Prime', monospace" }}
                  title={c.play_all_title}
                >
                  {c.play_all}
                </button>
                <button
                  type="button"
                  onClick={onPlayShuffle}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 text-[10px] sm:text-[11px] font-black tracking-wider border-2 border-[var(--ink)] bg-[var(--uv)] text-white hover:bg-[var(--ink)] hover:text-[var(--yellow)] transition-all cursor-pointer touch-manipulation select-none whitespace-nowrap"
                  style={{ fontFamily: "'Courier Prime', monospace" }}
                  title={cm.play_shuffle_title || c.play_all_title}
                >
                  {cm.play_shuffle || '⇄ SHUFFLE'}
                </button>
              </>
            )
          )}
          {isAdmin && !pickMode && data && data.top_tracks.length > 0 && (
            <span className="inline-flex items-center gap-2">
              <VideoShareButtons
                lang={lang}
                title={actual
                  ? (lang === 'es' ? 'Top actual | Optimal Breaks' : 'Current top | Optimal Breaks')
                  : (lang === 'es' ? 'Top histórico | Optimal Breaks' : 'All-time top | Optimal Breaks')}
                fileBase="top100"
                what={actual
                  ? { es: 'del top actual, últimos 90 días (cuenta atrás del 10 al 1)', en: 'of the current top, last 90 days (countdown 10 to 1)' }
                  : { es: 'del top histórico (cuenta atrás del 10 al 1)', en: 'of the all-time top (countdown 10 to 1)' }}
                tone="light"
                makeVideo={(format: ReelFormat, onProgress: (r: number) => void) => top100Video(data.top_tracks, format, onProgress)}
                makeCaption={(platform: SharePlatform) => top100Caption(data.top_tracks, lang, platform, chartPath)}
              />
            </span>
          )}
        </div>

        {(blocking || (pickPending && !error)) && (
          <LoadingBreaks
            es={lang === 'es'}
            title={
              pickMode
                ? lang === 'es' ? 'Cargando las canciones' : 'Loading the tracks'
                : actual
                  ? (lang === 'es' ? 'Cargando el top actual' : 'Loading the current top')
                  : (lang === 'es' ? 'Cargando el top histórico' : 'Loading the all-time top')
            }
            subtitle={
              pickMode
                ? lang === 'es' ? 'Barajando todo el catálogo' : 'Shuffling the whole catalogue'
                : lang === 'es' ? 'Contando los saves de toda la comunidad' : 'Counting saves across the community'
            }
          />
        )}

        {!loading && error && (
          <div className="p-8 text-center text-sm text-[var(--red)]" style={{ fontFamily: "'Courier Prime', monospace" }}>
            {pickMode
              ? (lang === 'es' ? 'No se pudieron cargar las canciones' : 'The tracks could not be loaded') + ': ' + error
              : (cm.error || 'No se pudo cargar el top') + ': ' + error}
          </div>
        )}

        {!loading && !error && data && data.top_tracks.length === 0 && (
          pickMode ? (
            <div className="p-8 text-center text-sm font-bold text-[var(--ink)]" style={{ fontFamily: "'Courier Prime', monospace" }}>
              {voteNothing
                ? lang === 'es'
                  ? 'Has apagado un grupo entero. Enciende al menos una época, una escena y un formato.'
                  : 'You have switched a whole group off. Turn on at least one era, one scene and one format.'
                : voteQuery
                  ? lang === 'es'
                    ? `No hay nada con «${voteQuery}» en lo que tienes encendido. Prueba otra forma de escribirlo o enciende más casillas.`
                    : `Nothing matches “${voteQuery}” in what you have switched on. Try another spelling or turn more boxes on.`
                  : lang === 'es'
                    ? 'No hay canciones con esa combinación. Enciende más casillas.'
                    : 'No tracks with that combination. Turn more boxes on.'}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-[var(--ink)]/50" style={{ fontFamily: "'Courier Prime', monospace" }}>
              {cm.empty || 'Aún no hay saves en la comunidad. Añade tus primeros temas a Mis Tracks y vuelve.'}
            </div>
          )
        )}

        {!blocking && !pickPending && !error && data && data.top_tracks.length > 0 && trackRows.length === 0 && (
          <div className="p-8 text-center text-sm font-bold text-[var(--ink)]" style={{ fontFamily: "'Courier Prime', monospace" }}>
            {lang === 'es' ? 'Ya tienes guardadas todas las de esta tanda.' : 'You already have every track in this batch.'}
          </div>
        )}

        {!blocking && !pickPending && !error && data && trackRows.length > 0 && (
          <div
            className={`divide-y-2 divide-[var(--ink)] transition-opacity ${refreshing ? 'opacity-40' : ''}`}
            aria-busy={refreshing || undefined}
          >
            {trackRows.map((t) => {
              const rowKey = `community-top-${t.canonical_key}`
              const isActive = activeRowKey === rowKey
              const isPausedHere = isActive && !previewPlaying
              const idx = previewBundle.findIndex((m) => m.rowKey === rowKey)
              const hasSample = idx >= 0
              const ytId = t.primary.source === 'vinyl' ? extractYouTubeId(t.youtube_url) : null
              const showYtEmbed = ytId && openYoutubeKey === t.canonical_key
              const rowHighlighted = isActive || showYtEmbed
              // Link a la fuente: si tenemos week_date + chart/featured,
              // enlazamos a /charts?week=...&play=<source>:<id>; si no, al
              // external_url.
              const internalHref = (() => {
                if (t.primary.source === 'chart') {
                  const p = `play=chart:${t.primary.id}`
                  return t.primary.week_date
                    ? `/${lang}/charts?week=${t.primary.week_date}&${p}`
                    : `/${lang}/charts?${p}`
                }
                if (t.primary.source === 'featured') {
                  const p = `play=featured:${t.primary.id}`
                  return t.primary.week_date
                    ? `/${lang}/charts?week=${t.primary.week_date}&${p}`
                    : `/${lang}/charts?${p}`
                }
                return null
              })()

              const ctaLabel = (() => {
                if (t.primary.source === 'vinyl') return c.vinyl_open_youtube || 'YOUTUBE'
                if (t.playback_kind === 'bandcamp') return c.picks_open_bandcamp || 'BANDCAMP'
                if ((t.platform || '').toLowerCase() === 'soundcloud') return c.picks_open_soundcloud || 'SOUNDCLOUD'
                return 'BEATPORT'
              })()

              const externalLink = t.primary.source === 'vinyl' && t.youtube_url
                ? t.youtube_url
                : t.external_url

              const releaseDisp = formatTrackReleaseDisplay(t.release_date, t.year)
              // En la urna una exclusiva es una fila más (decisión de Narciso, 21 dic 2026): sin
              // amarillo, sin banner y sin botón distinto, para no empujar el voto. Suena entera igual.
              const hasFull = !pickMode && !!(t.full_audio_url || '').trim()

              return (
                <div
                  key={t.canonical_key}
                  id={rowKey}
                  className={`flex flex-col gap-3 py-3 sm:py-4 px-3 sm:px-5 transition-colors
                    ${hasFull ? exclusiveRowClass(isActive) : rowHighlighted ? 'bg-[var(--red)]/15' : 'hover:bg-[var(--yellow)]/10'}`}
                >
                  {hasFull ? <ExclusiveFullBanner lang={lang} /> : null}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                    {/* min-w: el crédito no cede todo el hueco a la barra. Con el ancho de /charts
                        (max-w-4xl, el de /votatus20) PLAY FULL + Bandcamp + IG/R/F lo dejaban en ~49 px. */}
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1 sm:min-w-[22rem]">
                      {/* Con el bloqueo la lista va barajada: el puesto no se enseña, para no dar pistas. */}
                      {pickMode ? null : <RankOrderBadge rank={t.rank} />}

                      {t.artwork_url ? (
                        <div className="shrink-0 w-14 h-14 sm:w-20 sm:h-20 border-[3px] border-[var(--ink)] overflow-hidden bg-[var(--paper-dark)] relative">
                          <Image src={t.artwork_url} alt="" fill className="object-cover" sizes="(max-width: 640px) 56px, 80px" unoptimized={false} />
                        </div>
                      ) : null}

                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm sm:text-base font-black leading-snug sm:leading-tight sm:truncate" style={{ fontFamily: "'Unbounded', sans-serif", color: 'var(--ink)' }}>
                          {internalHref ? (
                            <Link href={internalHref} className="hover:text-[var(--red)] transition-colors no-underline">
                              {t.title}
                            </Link>
                          ) : t.title}
                          {t.mix_name ? <span className="font-normal text-xs text-[var(--ink)]/50 ml-1.5">{t.mix_name}</span> : null}
                        </h3>
                        <p className="text-xs sm:text-sm mt-0.5 break-words" style={{ fontFamily: "'Courier Prime', monospace" }}>
                          <ArtistNames
                            artists={splitArtistDisplayLine(t.artists || '').map((name) => ({ name }))}
                            mixName={t.mix_name}
                            slugMap={artistSlugMap}
                            lang={lang}
                          />
                          {t.label ? <><span className="mx-1.5 text-[var(--ink)]/30">|</span><LabelName name={t.label} slugMap={labelSlugMap} lang={lang} /></> : null}
                          {releaseDisp ? <><span className="mx-1.5 text-[var(--ink)]/30">|</span><span className="text-[var(--ink)]/45 font-bold tabular-nums whitespace-nowrap">{releaseDisp}</span></> : null}
                        </p>
                      </div>
                    </div>

                    <div className="track-action-bar">
                      {hasSample && (
                        <button
                          type="button"
                          onClick={() => playFromIndex(idx)}
                          className={hasFull ? fullPlayClass() : `h-[36px] px-2.5 text-[10px] sm:h-auto sm:px-2 sm:py-1 sm:text-[10px] font-black tracking-wider border-2 border-[var(--ink)] transition-all cursor-pointer touch-manipulation ${isActive ? 'bg-[var(--red)] text-white' : 'bg-transparent text-[var(--ink)] hover:bg-[var(--yellow)] active:bg-[var(--yellow)]'}`}
                          style={{ fontFamily: "'Courier Prime', monospace" }}
                          title={isActive && !isPausedHere ? c.preview_pause : hasFull ? (lang === 'es' ? 'Escuchar el tema entero' : 'Play full track') : c.preview_play}
                          aria-label={isActive && !isPausedHere ? c.preview_pause : hasFull ? (lang === 'es' ? 'Escuchar el tema entero' : 'Play full track') : c.preview_play}
                        >
                          {hasFull ? fullPlayLabel(isActive, isPausedHere) : isActive && !isPausedHere ? '❚❚' : '▶'}
                        </button>
                      )}
                      {pickMode ? null : <GiftDownloadLink lang={lang} fullAudioUrl={t.full_audio_url} />}
                      {ytId && (
                        <button
                          type="button"
                          onClick={() => toggleYoutubeEmbed(t.canonical_key)}
                          className={`h-[36px] px-2.5 text-[10px] sm:h-auto sm:px-2 sm:py-1 sm:text-[10px] font-black tracking-wider border-2 border-[var(--ink)] transition-all cursor-pointer touch-manipulation
                            ${showYtEmbed ? 'bg-[var(--red)] text-white' : 'bg-transparent text-[var(--ink)] hover:bg-[var(--yellow)] active:bg-[var(--yellow)]'}`}
                          style={{ fontFamily: "'Courier Prime', monospace" }}
                          title={showYtEmbed ? c.preview_pause : c.preview_play}
                          aria-label={showYtEmbed ? c.preview_pause : c.preview_play}
                        >
                          {showYtEmbed ? '❚❚' : '▶'}
                        </button>
                      )}
                      {t.bpm != null && t.bpm > 0 ? (
                        <span className="inline-flex items-center justify-center h-[36px] px-2 text-[10px] font-bold tracking-wider bg-[var(--uv)] text-white border-2 border-[var(--ink)] sm:h-auto sm:px-1.5 sm:py-0.5" style={{ fontFamily: "'Courier Prime', monospace" }}>
                          {t.bpm}
                        </span>
                      ) : null}
                      {(t.music_key || '').trim() ? (
                        <span className="inline-flex items-center justify-center h-[36px] px-2 text-[10px] font-bold tracking-wider bg-[var(--cyan)] text-white border-2 border-[var(--ink)] sm:h-auto sm:px-1.5 sm:py-0.5 whitespace-nowrap" style={{ fontFamily: "'Courier Prime', monospace" }}>
                          {(t.music_key || '').trim()}
                        </span>
                      ) : null}
                      {/* Save: si la fuente primaria es beatport_top, modo URL; si no, modo ref. */}
                      {t.primary.source === 'beatport_top' && t.external_url ? (
                        <SaveTrackButton
                          externalUrl={t.external_url}
                          externalTrackId={t.primary.id}
                          snapshot={snapshotForBeatportTop(t)}
                          canonicalUrl={t.external_url}
                          lang={lang}
                          size="sm"
                        />
                      ) : (
                        <SaveTrackButton
                          source={t.primary.source}
                          trackId={t.primary.id}
                          canonicalUrl={canonicalUrlForTrack(t)}
                          snapshot={snapshotForBeatportTop(t)}
                          lang={lang}
                          size="sm"
                        />
                      )}
                      {(t.primary.source === 'chart' || t.primary.source === 'featured') && (
                        <TrackShareButton
                          path={buildTrackSharePath(lang, t.primary.source, t.primary.id, t.primary.week_date ?? null)}
                          lang={lang}
                          shareTitle={`${t.title} — ${t.artists}`}
                        />
                      )}
                      {t.primary.source === 'vinyl' && (
                        <TrackShareButton
                          path={buildVinylSharePath(lang, t.primary.id)}
                          lang={lang}
                          shareTitle={`${t.title} — ${t.artists}`}
                        />
                      )}
                      {t.primary.source === 'beatport_top' && (() => {
                        const shareTitle = `${t.title} — ${t.artists}`
                        const bpId = extractBeatportTrackId(t.external_url)
                        const o = t.beatport_share_origin
                        const storyMeta = trackStoryMeta({
                          title: t.title,
                          mix_name: t.mix_name,
                          artists: t.artists,
                          label: t.label,
                          year: t.year,
                          artwork_url: t.artwork_url,
                        })
                        if (
                          o?.slug &&
                          bpId &&
                          (o.kind === 'artist' || o.kind === 'label')
                        ) {
                          const folder = o.kind === 'artist' ? 'artists' : 'labels'
                          return (
                            <TrackShareButton
                              path={buildBeatportSharePath(`/${lang}/${folder}/${o.slug}`, bpId)}
                              lang={lang}
                              shareTitle={shareTitle}
                              storyMeta={storyMeta}
                            />
                          )
                        }
                        if (t.external_url) {
                          return (
                            <TrackShareButton
                              externalUrl={t.external_url}
                              lang={lang}
                              shareTitle={shareTitle}
                              storyMeta={storyMeta}
                            />
                          )
                        }
                        return null
                      })()}
                      {t.primary.source !== 'vinyl' && !isAdvanceRelease(t.release_date) && !(t.platform === 'hosted' && !(t.spotify_url || '').trim()) ? (
                        <SpotifyLinkButton url={t.spotify_url} title={t.title} artists={splitArtistDisplayLine(t.artists || '')} lang={lang} />
                      ) : null}
                      {isAdvanceRelease(t.release_date) ? null : (
                        <TidalLinkButton url={t.tidal_url} lang={lang} />
                      )}
                      {externalLink && t.platform !== 'hosted' && (
                        ctaLabel === 'BEATPORT' ? (
                          <BeatportLinkButton url={externalLink} lang={lang} />
                        ) : (
                          <a
                            href={externalLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center h-[36px] px-2.5 sm:h-auto sm:px-2 sm:py-1 text-[10px] font-black tracking-wider border-2 border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--red)] hover:text-white active:bg-[var(--red)] transition-all no-underline touch-manipulation whitespace-nowrap"
                            style={{ fontFamily: "'Courier Prime', monospace" }}
                          >
                            {ctaLabel}
                          </a>
                        )
                      )}
                      {(t.bandcamp_url || '').trim() && t.platform !== 'bandcamp' ? (
                        <BandcampLinkButton url={t.bandcamp_url} lang={lang} />
                      ) : null}
                    </div>
                  </div>

                  {showYtEmbed && ytId ? (
                    <div className="w-full max-w-sm">
                      <LazyYouTubeEmbed
                        videoId={ytId}
                        title={`${t.title} — ${t.artists}`}
                        className="border-[3px] border-[var(--ink)]"
                        autoplay
                        playSlotId={t.canonical_key}
                        nowPlaying={{
                          title: t.title,
                          artist: t.artists,
                          mixName: t.mix_name,
                          album: t.label,
                          artworkUrl: t.artwork_url,
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}

        {!loading && !error && canLoadMoreTracks ? (
          <div className="border-t-4 border-[var(--ink)] bg-[var(--paper-dark)] px-3 py-4 sm:px-5 text-center">
            <p className="m-0 mb-3 text-[12px] sm:text-[13px] font-bold text-[var(--ink)]" style={{ fontFamily: "'Courier Prime', monospace" }}>
              {lang === 'es'
                ? '¿No encuentras las tuyas entre estas? Hay más, o búscalas arriba por artista, sello o título.'
                : 'Can’t find yours among these? There are more, or search above by artist, label or title.'}
            </p>
            <button
              type="button"
              onClick={loadMoreTracks}
              disabled={loadingMore}
              className="inline-flex min-h-[44px] items-center justify-center border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-5 text-[var(--ink)] shadow-[4px_4px_0_var(--ink)] hover:bg-[var(--acid)] disabled:opacity-60 cursor-pointer touch-manipulation"
              style={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 900, fontSize: '12px', letterSpacing: '0.5px', textTransform: 'uppercase' }}
            >
              {loadingMore
                ? (lang === 'es' ? 'Cargando…' : 'Loading…')
                : (lang === 'es' ? 'Cargar más canciones' : 'Load more tracks')}
            </button>
          </div>
        ) : null}
      </div>
    </section>
    </>
  )
}

// ---------------------------------------------------------------------------
// Vídeos R/F del Top 100 (solo admins): cuenta atrás del 10 al 1.
// ---------------------------------------------------------------------------

function topReelTitle(t: CommunityTopTrack): string {
  const mix = (t.mix_name || '').trim()
  return mix && !/^original/i.test(mix) ? `${t.title} (${mix})` : t.title
}

async function top100Video(tracks: CommunityTopTrack[], format: ReelFormat, onProgress: (r: number) => void) {
  const { renderPageReel } = await import('@/lib/page-reel')
  return renderPageReel(
    {
      kind: 'top100',
      // Puesto = orden de la lista (la animación necesita 1…10 sin repetidos).
      rows: tracks.slice(0, 10).map((t, i) => ({
        pos: i + 1,
        title: topReelTitle(t),
        artists: t.artists,
        label: t.label || '',
        saves: t.save_count,
        artwork: t.artwork_url,
      })),
    },
    format,
    onProgress,
  )
}

/**
 * Cabecera de Top Optimal: el título y las dos pestañas. Son botones, no enlaces: la vista
 * cambia en la misma página (Narciso, 22 dic 2026: nada de portada con botones que lleven
 * a otra página).
 */
function TopChartTabs({
  lang,
  chart,
  cm,
  onSelect,
}: {
  lang: Locale
  chart: TopChart
  cm: Record<string, string>
  onSelect: (next: TopChart) => void
}) {
  const es = lang === 'es'
  const tabs: { id: TopChart; label: string; hint: string }[] = [
    {
      id: 'actual',
      label: cm.tab_actual || (es ? 'Actual' : 'Current'),
      hint: cm.tab_actual_hint || (es ? 'Últimos 90 días' : 'Last 90 days'),
    },
    {
      id: 'all',
      label: cm.tab_all || (es ? 'Histórico' : 'All-time'),
      hint: cm.tab_all_hint || (es ? 'Desde el día uno' : 'Since day one'),
    },
  ]
  return (
    <header className="px-2 sm:px-0 mb-8 sm:mb-10">
      <h1
        className="px-2 sm:px-0 text-2xl sm:text-4xl font-black leading-none mb-4"
        style={{ fontFamily: "'Unbounded', sans-serif", color: 'var(--ink)' }}
      >
        Top Optimal
      </h1>
      <div
        role="tablist"
        aria-label="Top Optimal"
        className="grid grid-cols-2 border-[3px] border-[var(--ink)] bg-[var(--paper)]"
      >
        {tabs.map((tab, i) => {
          const on = chart === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`top-optimal-tab-${tab.id}`}
              aria-selected={on}
              onClick={() => onSelect(tab.id)}
              className={`flex min-h-[64px] flex-col items-center justify-center gap-1 px-2 py-3 text-center cursor-pointer touch-manipulation select-none transition-colors ${
                i > 0 ? 'border-l-[3px] border-[var(--ink)]' : ''
              } ${
                on
                  ? 'bg-[var(--ink)] text-[var(--yellow)]'
                  : 'bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--yellow)]'
              }`}
            >
              <span
                className="text-base sm:text-2xl font-black uppercase leading-none"
                style={{ fontFamily: "'Unbounded', sans-serif" }}
              >
                {tab.label}
              </span>
              <span
                className={`text-[10px] sm:text-[11px] font-bold tracking-[2px] uppercase ${on ? 'text-[var(--paper)]' : 'text-[var(--ink)]/60'}`}
                style={{ fontFamily: "'Courier Prime', monospace" }}
              >
                {tab.hint}
              </span>
            </button>
          )
        })}
      </div>
    </header>
  )
}

function top100Caption(tracks: CommunityTopTrack[], lang: Locale, platform: SharePlatform, path: string) {
  const url = buildAbsoluteShareUrl(path)
  const top = tracks.slice(0, 10)
  const first = top[0] ? `${topReelTitle(top[0])} — ${top[0].artists}` : ''
  return aiShareCaption({
    kind: 'top100',
    platform,
    lang,
    url,
    fallback: (l) => buildPageVideoCaption('top100', { first }, { lang: l, url, platform }),
    context: {
      rows: top.map((t, i) => ({ pos: i + 1, title: topReelTitle(t), artists: t.artists, label: t.label, saves: t.save_count })),
    },
  })
}

