// ============================================
// OPTIMAL BREAKS — Global deck audio (persists across routes)
// Supports two modes: 'deck' (DJ deck tracks) and 'mix' (SoundCloud / MP3)
// ============================================

'use client'

import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { DeckAudioContext, DeckAudioProgressContext } from '@/components/deck-audio-context'
import { DECK_TRACKS, type DeckTrack } from '@/lib/deck-tracks'
import { AUDIO_SESSION_KEY, clearPreviewSession, readPreviewSession, writePreviewSession } from '@/lib/audio-engine-pending'
import {
  assignAudioSrc,
  blobPrefetchSupported,
  clearPreviewPrefetch,
  connectDeckAudio,
  getInitialDeckIndexes,
  getSharedAudioContext,
  getSharedDeckAudio,
  getSharedMixAudio,
  getSharedPreviewAudio,
  isIosDevice,
  isPrefetchedBlobSrc,
  pauseSharedPlayback,
  prefetchPreviewTrack,
  previewSrcOrigin,
  releasePreviewBlob,
  setPrefetchReadyListener,
  startTrackBridge,
  stopTrackBridge,
  takePrefetchedPreview,
} from '@/lib/audio-unlock'
import { audioDiag, playerDiag } from '@/lib/player-diag'
import { useViewportBottomOffset } from '@/hooks/useViewportBottomOffset'
import type { Locale } from '@/lib/i18n-config'
import Image from 'next/image'
import Link from 'next/link'
import CardThumbnail from '@/components/CardThumbnail'
import { usePathname, useRouter } from 'next/navigation'
import SoundCloudWidget, { type SoundCloudWidgetHandle } from '@/components/SoundCloudWidget'
import { canonicalKeyFromTrackPlaySave } from '@/lib/track-canonical-key'
import {
  extractBeatportTrackId,
  parsePlayParam,
  playFromTrackRemovedEvent,
  TRACK_REMOVED_EVENT,
} from '@/lib/share-track'
import { logParkineoPlayOnce } from '@/lib/parkineo'
import { logTrackPlay } from '@/lib/track-play-log'
// Coordinador "una sola fuente audible": los YouTube embebidos (vinilos,
// /mixes, Mis Tracks…) y este reproductor global se excluyen mutuamente.
import {
  broadcastPlaybackClaim,
  getActiveYouTubePlayId,
  registerGlobalPlaybackStopper,
  stopAllYouTube,
} from '@/lib/youtube-play-coordinator'
import {
  applyNowPlaying,
  clearNowPlaying,
  refreshNowPlaying,
} from '@/lib/now-playing-session'
import SaveTrackButton from '@/components/SaveTrackButton'
import TrackShareButton from '@/components/TrackShareButton'
import type { ChartTrackSource } from '@/hooks/useUserData'
import type { SavedChartTrackSnapshot } from '@/types/database'
import type { TrackStoryMeta } from '@/lib/share-track'

export interface DeckDict {
  play: string
  stop: string
  deck_brand: string
  deck_model: string
  mixer: string
  bpm: string
  crossfader: string
}

export type PlayerMode = 'idle' | 'deck' | 'mix' | 'preview'

export interface MixTrack {
  id: string
  title: string
  artist: string
  imageUrl?: string | null
  source: 'mp3' | 'soundcloud'
  src: string
  /** Slug de la ficha `/mixes/<slug>`. El título de la barra vuelve ahí. */
  slug?: string | null
}

/**
 * Datos que el productor de la cola adjunta a cada `PreviewTrack` para que
 * el botón "+/✓" del MiniPreviewBar (añadir/quitar de Mis Tracks) sepa
 * sobre qué fila de qué tabla operar. Reproduce las dos variantes que
 * acepta `<SaveTrackButton>`:
 *  - `mode: 'ref'`  → tracks con fila propia en `chart_tracks` /
 *    `chart_featured_tracks` / `chart_vinyl_tracks` (y también las del
 *    propio `saved_chart_tracks` cuando ya están guardadas, p.ej.
 *    `beatport_top` con id estable).
 *  - `mode: 'url'`  → tracks de Beatport Top 10 que solo viven como
 *    JSONB en la respuesta API; el save se deduplica por URL canónica.
 *
 * Cuando `save` no está presente, el botón simplemente no se renderiza
 * (p.ej. el deck o las pistas del DJ que no tienen ficha guardable).
 */
export type PreviewSaveData =
  | {
      mode: 'ref'
      source: ChartTrackSource
      trackId: string
      relatedRefs?: Array<{ source: ChartTrackSource; id: string }>
      relatedIds?: string[]
      canonicalUrl?: string | null
      snapshot?: SavedChartTrackSnapshot | null
    }
  | {
      mode: 'url'
      externalUrl: string
      externalTrackId?: string
      canonicalUrl?: string | null
      snapshot?: SavedChartTrackSnapshot | null
    }

/**
 * Datos opcionales para pintar el botón "🔗 compartir" dentro del mini
 * reproductor, junto al "+/✓" de Mis Tracks. Reflejan los tres modos de
 * `<TrackShareButton>` para que el productor de la cola (ChartView,
 * BeatportTopTracks, TracksSection, CommunityMonthlyTop…) pase exactamente
 * la misma URL canónica que pasa el botón de la fila origen:
 *
 *  - `mode: 'chart'`  → enlace a `/[lang]/charts?week=&play=chart|featured:<id>`.
 *  - `mode: 'path'`   → path relativo ya construido (Beatport Top de
 *                       artista/sello, Retro Vinyl Picks, etc.).
 *  - `mode: 'url'`    → URL absoluta externa (último recurso, p.ej.
 *                       Beatport Top compartido sin contexto OB interno).
 *
 * Si `share` no está presente, el slot del compartir simplemente no se
 * renderiza (p.ej. el deck o las pistas del DJ que no son piezas
 * compartibles individualmente).
 */
export type PreviewShareData =
  | {
      mode: 'chart'
      source: 'chart' | 'featured'
      trackId: string
      weekDate?: string | null
    }
  | { mode: 'path'; path: string; storyMeta?: TrackStoryMeta }
  | { mode: 'url'; externalUrl: string; storyMeta?: TrackStoryMeta }

/**
 * Track del reproductor global de previews (Beatport/Bandcamp de charts,
 * Top 10 de artistas/sellos, Mis Tracks…). El provider mantiene la cola
 * entre navegaciones para que la reproducción siga sonando aunque el
 * componente que originó la cola ya no esté montado en la ruta activa.
 *
 *   - `rowKey`: identidad estable de la fila origen (consumidor la usa
 *     para marcarla como "reproduciéndose" cuando la página la está mostrando).
 *   - `src`:    URL de audio ya proxyficada si hace falta.
 *   - `domId`:  id del DOM dentro de la página origen para hacer
 *               `scrollIntoView` desde la barra global (si la página
 *               actual no lo contiene, no-op silencioso).
 *   - `originPath`: ruta interna (con lang y query, sin hash) de la LISTA
 *               donde el usuario arrancó la cola (p. ej.
 *               `/es/charts?week=2026-08-17`, `/es/top100`,
 *               `/es/mi-cuenta/tracks`, ficha de artista…). El click en el
 *               título del MiniPreviewBar navega a `originPath#domId` cuando
 *               la fila no está en la ruta actual, sin tocar la reproducción.
 *   - `save`:   datos opcionales para pintar el botón "Añadir a Mis
 *               Tracks" en la barra del reproductor; ver `PreviewSaveData`.
 */
export interface PreviewTrack {
  rowKey: string
  src: string
  /** Tema completo en SoundCloud (sin preview de tienda). El widget oculto suena en modo preview. */
  soundCloudUrl?: string | null
  title: string
  artist: string
  artworkUrl?: string | null
  /** Versión (Original Mix, remix…). La lockscreen la pliega al título. */
  mixName?: string | null
  /** Sello u otro contexto corto → campo `album` de Media Session. */
  album?: string | null
  domId?: string
  originPath?: string
  save?: PreviewSaveData
  /** Datos opcionales para pintar "🔗 compartir" en el mini reproductor.
   *  El productor pasa la misma URL canónica que renderiza en la fila origen
   *  (`<TrackShareButton>`) para que el usuario pueda compartir lo que está
   *  sonando sin tener que volver a la lista. */
  share?: PreviewShareData
  /**
   * Tema MP3 de Parkineo. Al arrancar se anota en `parkineo_play_events`.
   * No lleva `save`: no entra en Mis Tracks ni en `track_play_events`.
   */
  parkineoTrackId?: string
}

export interface PreviewAudioApi {
  previewMode: 'idle' | 'active'
  previewQueue: PreviewTrack[]
  previewIndex: number
  previewPlaying: boolean
  previewGroupKey: string | null
  /** true cuando `audio.play()` falló por NotAllowedError (autoplay bloqueado
   *  por el navegador tras un deep-link). La UI usa esto para pintar el
   *  overlay "Toca para escuchar" y recuperar con un gesto del usuario. */
  previewBlocked: boolean
  playPreviewQueue: (items: PreviewTrack[], startIndex?: number, groupKey?: string) => void
  /** Amplía la cola alrededor del tema que YA suena (enlace compartido →
   *  llega la semana entera). Solo actualiza cola, índice y grupo: no toca el
   *  `<audio>` (ni pause, ni src, ni play, ni progreso, ni watchdog). Si el
   *  item de `index` no es el tema actual (mismo `rowKey`), no hace nada. */
  extendPreviewQueue: (items: PreviewTrack[], index: number, groupKey?: string) => void
  togglePreview: () => void
  stopPreview: () => void
  previewNext: () => void
  previewPrev: () => void
  seekPreviewToRatio: (ratio: number) => void
}

export interface DeckSideState {
  trackIdx: number
  progress: number
  duration: number
  playing: boolean
}

/**
 * Valores de ALTA FRECUENCIA del reproductor (ver nota en
 * `deck-audio-context.ts`). Viven en `DeckAudioProgressContext`, separados
 * del contexto principal, para que los ticks de progreso (~120 ms) y la
 * rotación de los platos (60 fps) NO re-rendericen a los consumidores
 * grandes (ChartView, TracksSection, Top 100…) — solo a las mini barras
 * y al deck de la portada, que son quienes pintan estos números.
 */
export interface DeckAudioProgressValue {
  /** Progreso/duración del deck audible (legacy compat, según crossfader). */
  progress: number
  duration: number
  deckA: DeckSideState
  deckB: DeckSideState
  leftRotation: number
  rightRotation: number
  mixProgress: number
  mixDuration: number
  previewProgress: number
  previewDuration: number
}

interface DeckAudioContextValue {
  dict: DeckDict
  isPlaying: boolean
  crossfader: number
  setCrossfader: (v: number) => void
  currentTrack: number
  scratchingLeft: boolean
  scratchingRight: boolean
  sessionActive: boolean
  initAudio: () => void
  togglePlay: () => void
  switchTrack: (direction: 1 | -1) => void
  seekToRatio: (ratio: number) => void
  handleScratchStart: (side: 'left' | 'right', e: React.MouseEvent | React.TouchEvent) => void
  handleScratchMove: (side: 'left' | 'right', e: React.MouseEvent | React.TouchEvent) => void
  handleScratchEnd: () => void
  track: DeckTrack
  fmt: (s: number) => string
  // Dual-deck extensions
  activeSide: 'A' | 'B'
  trackA: DeckTrack
  trackB: DeckTrack
  switchTrackOnSide: (side: 'A' | 'B', direction: 1 | -1) => void
  togglePlaySide: (side: 'A' | 'B') => void
  // Mix player extensions
  mode: PlayerMode
  currentMix: MixTrack | null
  mixPlaying: boolean
  /** El mix no se pudo cargar (archivo caído, pista privada…). */
  mixError: boolean
  playMix: (mix: MixTrack) => void
  toggleMixPlayback: () => void
  stopMix: () => void
  seekMixToRatio: (ratio: number) => void
  // Preview player (chart/beatport-top/my-tracks) — persiste entre rutas
  previewQueue: PreviewTrack[]
  previewIndex: number
  previewPlaying: boolean
  previewGroupKey: string | null
  previewBlocked: boolean
  playPreviewQueue: (items: PreviewTrack[], startIndex?: number, groupKey?: string) => void
  extendPreviewQueue: (items: PreviewTrack[], index: number, groupKey?: string) => void
  togglePreview: () => void
  stopPreview: () => void
  previewNext: () => void
  previewPrev: () => void
  seekPreviewToRatio: (ratio: number) => void
}

export type DeckAudioShellBind = {
  value: DeckAudioContextValue
  /** Valores de alta frecuencia (ticks de progreso / rotaciones): van en su
   *  propio contexto para no re-renderizar a los consumidores del value
   *  principal en cada tick. */
  progress: DeckAudioProgressValue
  wrapperPb?: string
  overlays: ReactNode
}

export function useDeckAudio() {
  const ctx = useContext(DeckAudioContext) as DeckAudioContextValue | null
  if (!ctx) throw new Error('useDeckAudio must be used within DeckAudioProvider')
  return ctx
}

/** null si el motor de audio aún no se ha cargado (LazyDeckAudioProvider). */
export function useDeckAudioMaybe(): DeckAudioContextValue | null {
  return useContext(DeckAudioContext) as DeckAudioContextValue | null
}

/**
 * Valores de alta frecuencia (progreso/duración/rotaciones). SOLO deben
 * consumirlo componentes que pinten esos números (mini barras, deck de la
 * portada): se re-renderizan en cada tick (~120 ms; 60 fps con el deck
 * girando). El resto de la UI debe usar `useDeckAudio`/`usePreviewAudio`.
 */
export function useDeckAudioProgress(): DeckAudioProgressValue {
  const ctx = useContext(DeckAudioProgressContext) as DeckAudioProgressValue | null
  if (!ctx) throw new Error('useDeckAudioProgress must be used within DeckAudioProvider')
  return ctx
}

/** null si el motor de audio aún no se ha cargado (LazyDeckAudioProvider). */
export function useDeckAudioProgressMaybe(): DeckAudioProgressValue | null {
  return useContext(DeckAudioProgressContext) as DeckAudioProgressValue | null
}

/** Para UI global (BackToTop) cuando el provider aún no ha cargado en rutas ligeras. */
export function useOptionalDeckAudio(): Pick<DeckAudioContextValue, 'sessionActive' | 'mode'> {
  const ctx = useContext(DeckAudioContext) as DeckAudioContextValue | null
  return {
    sessionActive: ctx?.sessionActive ?? false,
    mode: ctx?.mode ?? 'idle',
  }
}

/** Acceso tipado a la API del reproductor global de previews. Shortcut
 *  para consumidores (ChartView, BeatportTopTracks, TracksSection…) que
 *  solo necesitan esa porción del contexto. */
export function usePreviewAudio(): PreviewAudioApi {
  const ctx = useContext(DeckAudioContext) as DeckAudioContextValue | null
  if (!ctx) throw new Error('usePreviewAudio must be used within DeckAudioProvider')
  return {
    previewMode: ctx.previewQueue.length > 0 ? 'active' : 'idle',
    previewQueue: ctx.previewQueue,
    previewIndex: ctx.previewIndex,
    previewPlaying: ctx.previewPlaying,
    previewGroupKey: ctx.previewGroupKey,
    previewBlocked: ctx.previewBlocked,
    playPreviewQueue: ctx.playPreviewQueue,
    extendPreviewQueue: ctx.extendPreviewQueue,
    togglePreview: ctx.togglePreview,
    stopPreview: ctx.stopPreview,
    previewNext: ctx.previewNext,
    previewPrev: ctx.previewPrev,
    seekPreviewToRatio: ctx.seekPreviewToRatio,
  }
}

/** null si el motor de audio aún no se ha cargado (LazyDeckAudioProvider). */
export function usePreviewAudioMaybe(): PreviewAudioApi | null {
  const ctx = useContext(DeckAudioContext) as DeckAudioContextValue | null
  if (!ctx) return null
  return {
    previewMode: ctx.previewQueue.length > 0 ? 'active' : 'idle',
    previewQueue: ctx.previewQueue,
    previewIndex: ctx.previewIndex,
    previewPlaying: ctx.previewPlaying,
    previewGroupKey: ctx.previewGroupKey,
    previewBlocked: ctx.previewBlocked,
    playPreviewQueue: ctx.playPreviewQueue,
    extendPreviewQueue: ctx.extendPreviewQueue,
    togglePreview: ctx.togglePreview,
    stopPreview: ctx.stopPreview,
    previewNext: ctx.previewNext,
    previewPrev: ctx.previewPrev,
    seekPreviewToRatio: ctx.seekPreviewToRatio,
  }
}

export type AudioClaimSource =
  | 'deck'
  | 'mix'
  | 'preview'
  // Alias retrocompatibles: scripts externos / hooks antiguos pueden seguir
  // emitiendo estos `source` strings sin que nada se rompa. A efectos del
  // provider global todos se tratan como "preview".
  | 'chart-preview'
  | 'chart-playall'
  | 'beatport-top'
  | 'my-tracks'
  | 'comic'
  | 'guide'

export function claimAudio(source: AudioClaimSource) {
  // Avisa a otras pestañas/ventanas PWA (lockscreen, Safari + icono…) de que
  // este cliente pasa a ser la fuente de audio: los demás se silencian.
  broadcastPlaybackClaim()
  window.dispatchEvent(new CustomEvent('ob-audio-claim', { detail: { source } }))
}

/** Misma URL de preview aunque una venga relativa y el `<audio>` la haya
 *  absolutizado, o aunque suene desde el `blob:` del prefetch (se compara
 *  con la URL original de la cola). */
function previewSrcEquals(audio: HTMLAudioElement, targetSrc: string): boolean {
  const attr = previewSrcOrigin(audio.getAttribute('src'))
  if (!attr) return false
  if (attr === targetSrc) return true
  try {
    return new URL(attr, window.location.href).href === new URL(targetSrc, window.location.href).href
  } catch {
    return false
  }
}

function previewItemSoundCloudUrl(m: PreviewTrack | undefined): string {
  return (m?.soundCloudUrl || '').trim()
}

/** El provider emite esto al mostrar/ocultar la barra fija de preview
 *  (chart / Top 10 / Mis Tracks) para que `BackToTop` suba el botón por
 *  encima. Se mantiene el nombre histórico (`ob-chart-playall-bar`) por
 *  retro-compatibilidad con consumidores antiguos. */
export const OB_CHART_PLAYALL_BAR_EVENT = 'ob-chart-playall-bar'

// ─── MiniDeckBar ────────────────────────────────────────
/**
 * Overlay que se pinta encima de la página cuando `audio.play()` falla con
 * NotAllowedError (política de autoplay) tras un deep-link compartido. Permite
 * arrancar la reproducción con un único tap del usuario. Se auto-cierra cuando
 * `previewBlocked` vuelve a false (togglePreview/ stopPreview lo limpian).
 */
function PreviewAutoplayOverlay({ lang }: { lang: Locale }) {
  const ctx = useDeckAudio()
  const { previewBlocked, previewQueue, previewIndex, togglePreview, stopPreview } = ctx
  const [artworkFailed, setArtworkFailed] = useState(false)
  const track = previewQueue[previewIndex]
  const artworkUrl = track?.artworkUrl || ''
  // Reset del fallback si cambia la pista actual; así un tema siguiente vuelve
  // a intentar cargar su portada en vez de mostrar para siempre el placeholder.
  const [artworkUrlSeen, setArtworkUrlSeen] = useState(artworkUrl)
  if (artworkUrl !== artworkUrlSeen) {
    setArtworkUrlSeen(artworkUrl)
    setArtworkFailed(false)
  }
  if (!previewBlocked || !track) return null
  const es = lang === 'es'
  const showArtwork = !!artworkUrl && !artworkFailed
  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-[var(--ink)]/70 backdrop-blur-sm px-4"
      role="dialog"
      aria-modal="true"
      aria-label={es ? 'Toca para escuchar el track' : 'Tap to play the track'}
      // Tocar fuera = cerrar sin escuchar: vaciamos la cola (y con ella
      // `previewBlocked`), si no el emergente reaparecería en el siguiente render.
      onClick={stopPreview}
    >
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); togglePreview() }}
        className="flex items-center gap-3 sm:gap-4 bg-[var(--paper)] border-[4px] border-[var(--ink)] px-3 sm:px-5 py-3 sm:py-4 max-w-[520px] w-full hover:bg-[var(--yellow)] active:bg-[var(--yellow)] transition-colors cursor-pointer touch-manipulation text-left"
        style={{ fontFamily: "'Courier Prime', monospace" }}
      >
        <div className="relative w-14 h-14 sm:w-16 sm:h-16 border-[3px] border-[var(--ink)] bg-[var(--paper-dark)] shrink-0 overflow-hidden">
          {showArtwork ? (
            // Sin `unoptimized`: Next proxy (/_next/image) evita el hotlink-block
            // que Beatport aplica a algunas URLs cuando se cargan con <img>
            // directo (403 / Referer). `onError` muestra el placeholder si el
            // dominio no está listado en `next.config.js` → remotePatterns.
            <Image
              src={artworkUrl}
              alt=""
              fill
              sizes="64px"
              className="object-cover"
              onError={() => setArtworkFailed(true)}
            />
          ) : (
            <span
              className="absolute inset-0 flex items-center justify-center text-[var(--ink)]/50 text-xl font-black"
              aria-hidden
            >
              ♪
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] sm:text-xs font-black tracking-widest text-[var(--red)] mb-0.5 sm:mb-1">
            {es ? '▶ TOCA PARA ESCUCHAR' : '▶ TAP TO PLAY'}
          </div>
          <div
            className="text-sm sm:text-base font-black text-[var(--ink)] truncate leading-tight"
            style={{ fontFamily: "'Unbounded', sans-serif" }}
          >
            {track.title}
          </div>
          {track.artist && (
            <div className="text-[11px] sm:text-xs text-[var(--ink)]/70 truncate">{track.artist}</div>
          )}
        </div>
        <span
          className="shrink-0 inline-flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 border-[3px] border-[var(--ink)] bg-[var(--red)] text-white text-lg font-black"
          aria-hidden
        >
          ▶
        </span>
      </button>
    </div>
  )
}

function MiniDeckBar({ lang }: { lang: Locale }) {
  const ctx = useDeckAudio()
  const { mode, sessionActive } = ctx
  const hasPreview = ctx.previewQueue.length > 0
  if (mode === 'idle' && !sessionActive && !hasPreview) return null

  // Prioridad: preview > mix > deck. Preview va primero porque es la acción
  // más reciente del usuario (click play en un track); deck se mantiene "en
  // segundo plano" y vuelve a la barra cuando se cierra la preview.
  if (hasPreview) return <MiniPreviewBar lang={lang} />
  if (mode === 'mix') return <MiniMixBar lang={lang} />
  if (sessionActive) return <MiniDeckBarInner lang={lang} />
  return null
}

/**
 * Cabecera común para las tres mini barras (Preview / Deck / Mix).
 *
 * En móvil, cuando el reproductor está pegado al fondo, tocar cerca del borde
 * superior del componente caía a menudo fuera (sobre enlaces de la página que
 * están justo detrás) y la barra de progreso finita también se cruzaba con
 * esos enlaces. Esta cabecera negra actúa como "colchón" visual y como zona
 * segura de click: identifica el reproductor, separa del contenido y deja
 * claro dónde empieza el player.
 */
function MiniBarHeader({ subtitle, live }: { subtitle: string; live?: boolean }) {
  return (
    <>
      <style>{`@keyframes obRadioBlink { 0%,100% { opacity: 1 } 50% { opacity: 0 } }`}</style>
      <div
        className="flex items-center justify-between px-3 sm:px-4 bg-[var(--ink)] text-[var(--yellow)]"
        style={{
          fontFamily: "'Courier Prime', monospace",
          fontSize: '9px',
          letterSpacing: '2px',
          textTransform: 'uppercase',
          height: 22,
          lineHeight: '22px',
        }}
        aria-hidden
      >
        <span className="inline-flex items-center gap-2">
          {live && (
            <span
              style={{
                display: 'inline-block',
                width: 7,
                height: 7,
                background: 'var(--red)',
                animation: 'obRadioBlink 1s steps(1,end) infinite',
              }}
            />
          )}
          <span style={{ fontWeight: 700 }}>OPTIMAL BREAKS RADIO</span>
        </span>
        <span style={{ fontWeight: 700, opacity: 0.55 }}>{subtitle}</span>
      </div>
    </>
  )
}

// ─── Estilos compartidos de los mini-botones del reproductor ────────────
// Unificamos tamaños (antes unos eran w-9 y otros w-10) para que los tres
// reproductores se sientan iguales al tacto en móvil.
const MINI_BTN_BASE = 'w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center text-base sm:text-sm border-2 border-[var(--ink)] transition-colors touch-manipulation'
const MINI_BTN_GHOST = `${MINI_BTN_BASE} bg-transparent text-[var(--ink)] hover:bg-[var(--yellow)] disabled:opacity-25 disabled:cursor-not-allowed`
const MINI_BTN_PLAY = `${MINI_BTN_BASE} font-black bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--red)] hover:text-white`
const MINI_BTN_PAUSE_YELLOW = `${MINI_BTN_BASE} font-black bg-[var(--yellow)] text-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--paper)]`
const MINI_BTN_PAUSE_RED = `${MINI_BTN_BASE} font-black bg-[var(--red)] text-white hover:bg-[var(--ink)]`
const MINI_BTN_STOP_RED = `${MINI_BTN_BASE} font-black bg-[var(--red)] text-white hover:bg-[var(--ink)]`
const MINI_BTN_CLOSE = `${MINI_BTN_BASE} font-black bg-transparent text-[var(--ink)] hover:bg-[var(--red)] hover:text-white`

/** Un solo gesto de la barra que aterriza un minuto o más atrás es otra escucha. */
const REPLAY_REWIND_SEC = 60

function RestartGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 12a7.5 7.5 0 1 0 1.8-4.9" />
      <path d="M4 4.5V9.5H9" />
    </svg>
  )
}

function RestartButton({ disabled, onClick, es }: { disabled: boolean; onClick: () => void; es: boolean }) {
  const label = es ? 'Empezar de nuevo' : 'Start over'
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={MINI_BTN_GHOST}
      title={label}
      aria-label={label}
    >
      <RestartGlyph />
    </button>
  )
}

/**
 * Shell común para las tres mini-barras del reproductor global.
 *
 * Unifica el contenedor fixed, la safe-area, la cabecera "OPTIMAL BREAKS
 * RADIO", la barra de progreso seekable con hitbox ampliado y el layout
 * [controles] [título/artista] [tiempo + extra]. Cada barra concreta
 * (Preview / Deck / Mix) es un adapter diminuto que le pasa los datos del
 * contexto y los botones específicos como `controls`.
 */
function MiniPlayerShell({
  ariaLabel,
  subtitle,
  progress,
  duration,
  onSeekRatio,
  onRewindReplay,
  fmt,
  controls,
  title,
  subtitleBelow,
  artworkUrl,
  onTitleClick,
  titleClickHint,
  counter,
  extraRight,
}: {
  ariaLabel: string
  subtitle: string
  progress: number
  duration: number
  onSeekRatio: (ratio: number) => void
  /** El gesto de seek terminó un minuto o más antes de donde empezó. */
  onRewindReplay?: () => void
  fmt: (s: number) => string
  controls: ReactNode
  title: string
  subtitleBelow?: ReactNode
  /** Carátula del tema que suena. Sin ella el cambio de pista solo mueve el texto. */
  artworkUrl?: string | null
  onTitleClick?: () => void
  titleClickHint?: string
  counter?: string
  extraRight?: ReactNode
}) {
  const pct = duration ? (progress / duration) * 100 : 0

  const rootRef = useRef<HTMLDivElement | null>(null)
  const barRef = useRef<HTMLDivElement | null>(null)

  // Publica la altura real de la barra en `--ob-bottom-bar-h` (en <html>).
  // La consumen los botones flotantes (BackToTop, FAB de chat admin) para
  // colocarse justo encima sin constantes mágicas: la altura cambia entre
  // breakpoints (layout de dos filas en móvil) y con la safe-area.
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof document === 'undefined') return
    const sync = () =>
      document.documentElement.style.setProperty('--ob-bottom-bar-h', `${el.offsetHeight}px`)
    sync()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      document.documentElement.style.removeProperty('--ob-bottom-bar-h')
    }
  }, [])
  const draggingPointerId = useRef<number | null>(null)
  const moveListenerRef = useRef<((e: PointerEvent) => void) | null>(null)
  const upListenerRef = useRef<((e: PointerEvent) => void) | null>(null)
  const gestureStartSec = useRef(0)
  const gestureLandedSec = useRef<number | null>(null)
  const onRewindReplayRef = useRef(onRewindReplay)
  onRewindReplayRef.current = onRewindReplay

  // iOS PWA standalone: tras lock/unlock, orientación, foco perdido (Web
  // Share / volver de Facebook…) o cambio de barra del sistema, el
  // `visualViewport` puede desincronizarse con `position: fixed; bottom: 0`
  // y dejar la barra "flotando" en mitad de la pantalla. El hook compensa
  // con la diferencia entre `innerHeight` y `visualViewport.height + offsetTop`.
  // Además ignora mediciones transitorias con un overlay nativo encima
  // (share sheet abierto) y, mientras el offset sea > 0, re-mide en un
  // intervalo corto hasta volver a 0 — así la barra recupera el fondo
  // aunque iOS no emita ningún evento al cerrar la hoja de compartir.
  const vvOffset = useViewportBottomOffset()

  const seek = useCallback((clientX: number) => {
    if (!duration) return
    const bar = barRef.current
    if (!bar) return
    const rect = bar.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    gestureLandedSec.current = ratio * duration
    onSeekRatio(ratio)
  }, [duration, onSeekRatio])

  // Drag con listeners a nivel de `document`. Importante: NO usamos
  // `setPointerCapture` sobre el `<div>` de la barra porque el reproductor es
  // un overlay `position: fixed` que persiste entre rutas. Si la navegación
  // (Next.js Link → cambio de árbol) o un cambio de pestaña interrumpe el
  // gesto antes del `pointerup`, la captura quedaba viva y todos los clics
  // posteriores se enrutaban al seek bar — bloqueando el menú/footer hasta
  // refrescar. Con listeners en `document` no hay captura: si el gesto se
  // interrumpe, el efecto de limpieza (abajo) los desmonta y el resto de la
  // página vuelve a recibir clicks/taps con normalidad.
  const stopDragging = useCallback(() => {
    draggingPointerId.current = null
    if (moveListenerRef.current) {
      document.removeEventListener('pointermove', moveListenerRef.current)
      moveListenerRef.current = null
    }
    if (upListenerRef.current) {
      document.removeEventListener('pointerup', upListenerRef.current)
      document.removeEventListener('pointercancel', upListenerRef.current)
      upListenerRef.current = null
    }
  }, [])

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    // Sólo botón principal del ratón; en touch/pen no hay `button`.
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // Si quedó algún listener de un gesto anterior (no debería), lo limpiamos.
    stopDragging()
    draggingPointerId.current = e.pointerId
    gestureStartSec.current = progress
    gestureLandedSec.current = null
    seek(e.clientX)

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== draggingPointerId.current) return
      seek(ev.clientX)
    }
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== draggingPointerId.current) return
      const start = gestureStartSec.current
      const end = gestureLandedSec.current
      stopDragging()
      // Un arrastre largo hacia atrás, medido de un tirón: donde estaba el
      // dedo al bajar y donde soltó. Varios toques cortos no se suman.
      if (end != null && start - end >= REPLAY_REWIND_SEC) onRewindReplayRef.current?.()
    }
    moveListenerRef.current = onMove
    upListenerRef.current = onUp
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onUp)
  }, [seek, stopDragging, progress])

  // Red de seguridad: si la pestaña se oculta o el navegador anuncia
  // `pagehide` (p. ej. transición SPA agresiva en iOS), abortamos el drag.
  // Y al desmontar el shell, garantizamos cero listeners colgando.
  useEffect(() => {
    const onVisibility = () => { if (document.hidden) stopDragging() }
    const onPageHide = () => stopDragging()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('blur', stopDragging)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('blur', stopDragging)
      stopDragging()
    }
  }, [stopDragging])

  const titleInner = (
    <div className="flex items-center gap-2 min-w-0">
      {artworkUrl ? (
        <span className="w-10 sm:w-11 shrink-0">
          <CardThumbnail
            src={artworkUrl}
            alt=""
            aspectClass="aspect-square"
            frameClass="border-[2px] border-[var(--ink)]"
            sizes="44px"
          />
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <p className="text-sm font-black text-[var(--ink)] truncate leading-snug" style={{ fontFamily: "'Unbounded', sans-serif" }} aria-live="polite">
          {title || '—'}
        </p>
        {subtitleBelow ? (
          <p className="text-xs text-[var(--ink)]/60 truncate leading-snug mt-0.5">{subtitleBelow}</p>
        ) : null}
      </span>
    </div>
  )

  return (
    <div
      ref={rootRef}
      className="fixed inset-x-0 z-[199] border-t-[3px] border-[var(--ink)] bg-[var(--paper)] shadow-[0_-4px_20px_rgba(0,0,0,.15)]"
      role="region"
      aria-label={ariaLabel}
      style={{
        fontFamily: "'Courier Prime', monospace",
        // `bottom` dinámico: en navegador normal y la mayoría de PWAs vale 0;
        // en iOS standalone tras lock/unlock compensamos el desfase del
        // `visualViewport` para que la barra siga pegada al borde visible
        // de la pantalla en lugar de quedar flotando a mitad de página.
        bottom: vvOffset ? `${vvOffset}px` : 0,
        // Safe area para el notch / home-bar iOS y la barra del navegador
        // móvil + 10px extra. En iPhones (sobre todo la home-bar) el
        // `safe-area-inset-bottom` por sí solo deja los botones de
        // transporte casi pegados al borde inferior visible; añadimos un
        // colchón fijo de 10px para que el play/pause y los ⏮ ⏭ no se
        // sientan recortados.
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 10px)',
        // Hint al compositor para evitar reflow del resto al desplazar el
        // bottom durante un resize del visual viewport.
        willChange: 'transform',
      }}
    >
      <MiniBarHeader subtitle={subtitle} live />
      {/* Hitbox vertical extendido para evitar clicks accidentales sobre
          enlaces de la página que quedan justo detrás de la barra fina.
          OJO: NO usamos `setPointerCapture` aquí — el drag se gestiona con
          listeners en `document` (ver `onPointerDown`/`stopDragging` arriba).
          Así, si una navegación (o un cambio de pestaña) interrumpe el
          gesto, no quedan eventos «secuestrados» a este overlay y los
          enlaces del menú/footer siguen respondiendo sin tener que
          refrescar la página. */}
      <div
        ref={barRef}
        onPointerDown={onPointerDown}
        className="group relative w-full cursor-pointer touch-manipulation select-none"
        style={{ touchAction: 'none', paddingTop: 10, paddingBottom: 6 }}
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="relative w-full h-2 sm:h-1.5 bg-[var(--ink)]/10">
          <div className="absolute inset-y-0 left-0 bg-[var(--red)]" style={{ width: `${pct}%` }} />
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 sm:w-3 sm:h-3 rounded-full bg-[var(--red)] border-2 border-white shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
            style={{ left: `${pct}%` }}
          />
        </div>
      </div>

      {/* Móvil: dos filas (título a lo ancho / controles + tiempo). Antes los
          controles acotaban el título a ~42% y en pantallas estrechas (p. ej.
          el navegador in-app de Instagram al abrir un link compartido) el
          título quedaba truncado a 2-3 letras. En ≥sm vuelve a una sola fila:
          [controles] [título] [tiempo]. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:gap-3 px-3 sm:px-4 pt-1.5 pb-2.5 sm:py-2.5 max-w-4xl mx-auto">
        {onTitleClick ? (
          <button
            type="button"
            onClick={onTitleClick}
            className="order-1 basis-full sm:order-2 sm:basis-0 sm:flex-1 min-w-0 overflow-hidden text-left cursor-pointer hover:opacity-70 active:opacity-50 transition-opacity"
            title={titleClickHint}
          >
            {titleInner}
          </button>
        ) : (
          <div className="order-1 basis-full sm:order-2 sm:basis-0 sm:flex-1 min-w-0 overflow-hidden">{titleInner}</div>
        )}

        <div className="order-2 sm:order-1 flex items-center gap-1.5 sm:gap-1 shrink-0 max-w-full overflow-x-auto overflow-y-hidden scrollbar-none">{controls}</div>

        <div className="order-3 shrink-0 flex items-center gap-2 ml-auto sm:ml-0">
          <div className="text-right">
            <span className="block text-xs text-[var(--ink)]/50 font-bold tabular-nums whitespace-nowrap">
              {fmt(progress)} / {duration ? fmt(duration) : '—'}
            </span>
            {counter ? (
              <span className="block text-[10px] sm:text-[9px] text-[var(--ink)]/35 font-bold tabular-nums">
                {counter}
              </span>
            ) : null}
          </div>
          {extraRight}
        </div>
      </div>
    </div>
  )
}

/**
 * Botón "+/✓" para añadir/quitar la pista actualmente sonando de "Mis
 * Tracks" sin tener que volver a la fila de la lista. Lo renderizamos
 * dentro del `MiniPreviewBar` cuando el productor de la cola adjuntó
 * `save` al `PreviewTrack`. Reutiliza exactamente el mismo
 * `SaveTrackButton` (tamaño `sm`, redondo blanco/verde) que aparece en
 * cada fila de los charts, Mis Tracks y los Top 10, así que el estado
 * (verde/blanco) está sincronizado con el resto de la UI vía
 * `useSavedChartTracks()`.
 */
function PreviewSaveSlot({
  save,
  lang,
  size = 'lg',
}: {
  save?: PreviewSaveData
  lang: Locale
  size?: 'sm' | 'lg'
}) {
  if (!save) return null
  if (save.mode === 'url') {
    return (
      <SaveTrackButton
        externalUrl={save.externalUrl}
        externalTrackId={save.externalTrackId}
        canonicalUrl={save.canonicalUrl ?? null}
        snapshot={save.snapshot ?? null}
        lang={lang}
        size={size}
      />
    )
  }
  return (
    <SaveTrackButton
      source={save.source}
      trackId={save.trackId}
      relatedRefs={save.relatedRefs}
      relatedIds={save.relatedIds}
      canonicalUrl={save.canonicalUrl ?? null}
      snapshot={save.snapshot ?? null}
      lang={lang}
      size={size}
    />
  )
}

/**
 * Botón "🔗" para compartir la canción que está sonando ahora mismo desde
 * el mini reproductor. Reutiliza exactamente el mismo `<TrackShareButton>`
 * que pinta cada fila de los charts / Mis Tracks / Top 10, así que el
 * enlace que copia/comparte es idéntico al de la lista origen.
 *
 * Necesario porque la barra del reproductor persiste entre rutas: el
 * usuario puede haber empezado a sonar un tema en una página y, al
 * navegar, ya no tiene la fila a mano para compartirlo. Con esto el
 * "🔗" viaja con la canción.
 */
function PreviewShareSlot({
  share,
  title,
  artist,
  lang,
  size = 'lg',
}: {
  share?: PreviewShareData
  title: string
  artist: string
  lang: Locale
  size?: 'sm' | 'lg'
}) {
  if (!share) return null
  const shareTitle = artist ? `${title} — ${artist}` : title
  if (share.mode === 'chart') {
    return (
      <TrackShareButton
        source={share.source}
        trackId={share.trackId}
        weekDate={share.weekDate ?? ''}
        lang={lang}
        shareTitle={shareTitle}
        size={size}
      />
    )
  }
  if (share.mode === 'path') {
    return (
      <TrackShareButton
        path={share.path}
        lang={lang}
        shareTitle={shareTitle}
        size={size}
        storyMeta={share.storyMeta}
      />
    )
  }
  return (
    <TrackShareButton
      externalUrl={share.externalUrl}
      lang={lang}
      shareTitle={shareTitle}
      size={size}
      storyMeta={share.storyMeta}
    />
  )
}

// ─── Adapter: Preview (charts / Top 10 / Mis Tracks) ─────────────────────

/** Scroll suave + destello amarillo sobre la fila origen del tema sonando. */
function highlightPreviewRow(el: HTMLElement) {
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.classList.add('!bg-[var(--yellow)]/25')
  setTimeout(() => el.classList.remove('!bg-[var(--yellow)]/25'), 1500)
}

function MiniPreviewBar({ lang }: { lang: Locale }) {
  const {
    previewQueue, previewIndex, previewPlaying,
    togglePreview, stopPreview, previewNext, previewPrev,
    seekPreviewToRatio, fmt,
  } = useDeckAudio()
  const { previewProgress, previewDuration } = useDeckAudioProgress()
  const router = useRouter()
  const es = lang === 'es'
  const cur = previewQueue[previewIndex]

  // Al pasar de tema (también de la selección al resto del día) la fila nueva
  // puede quedar fuera de la pantalla: el ▶ de la que se veía vuelve a ▶ y
  // parece que el reproductor se ha quedado en el tema anterior. Solo se sigue
  // si la fila que sonaba estaba a la vista, en la página de la lista: quien
  // lee otra parte de la página, ha navegado o acaba de recargar no se mueve.
  const followedDomIdRef = useRef<string | null>(null)
  const curDomId = cur?.domId ?? null
  const curOriginPath = cur?.originPath ?? null
  useEffect(() => {
    const prevId = followedDomIdRef.current
    followedDomIdRef.current = curDomId
    if (!prevId || !curDomId || prevId === curDomId) return
    if (typeof document === 'undefined' || document.hidden) return
    const originPathname = curOriginPath ? curOriginPath.split(/[?#]/)[0] : null
    if (originPathname && window.location.pathname !== originPathname) return
    const barH = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ob-bottom-bar-h')) || 96
    const visible = (el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      return r.bottom > 0 && r.top < window.innerHeight - barH
    }
    const prevEl = document.getElementById(prevId)
    if (!prevEl || !visible(prevEl)) return
    const el = document.getElementById(curDomId)
    if (!el) return
    const r = el.getBoundingClientRect()
    if (r.top >= 0 && r.bottom <= window.innerHeight - barH) return
    highlightPreviewRow(el)
  }, [previewIndex, curDomId, curOriginPath])

  // Reintentos de scroll tras navegar al origen: la lista destino puede
  // tardar en montarse (fetch en cliente del Top 100, acordeón de /charts
  // expandiéndose, paginación de Mis Tracks…). Un click nuevo cancela el
  // bucle anterior.
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
  }, [])

  const retryScrollToRow = useCallback((id: string) => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current)
      retryTimerRef.current = null
    }
    const tryScroll = (attempt: number) => {
      const el = document.getElementById(id)
      if (el) { highlightPreviewRow(el); return }
      if (attempt >= 40) return
      retryTimerRef.current = setTimeout(() => tryScroll(attempt + 1), 250)
    }
    tryScroll(0)
  }, [])

  // Click en el título de la barra = "llévame al origen de esta canción".
  // 1) Si la fila está montada en la página actual → scroll directo.
  // 2) Si no, navegamos a `originPath#domId` (la lista donde se arrancó la
  //    cola: semana de /charts, Top 100, Mis Tracks, ficha…). La navegación
  //    NO toca el <audio> global: la barra persiste y el tema sigue sonando.
  //    Las páginas con acordeón/paginación escuchan el hash y expanden lo
  //    necesario; este bucle de reintentos hace el scroll cuando la fila
  //    por fin existe.
  // Nota: este callback va ANTES del early-return para no romper el orden
  // de hooks entre renders (en la versión previa estaba después y era un
  // bug latente).
  const goToCurrentRow = useCallback(() => {
    if (!cur || typeof document === 'undefined') return
    const id = cur.domId
    const origin = cur.originPath
    const originPathname = origin ? origin.split(/[?#]/)[0] : null
    // El atajo "la fila ya está en el DOM" solo vale si estamos en la página
    // de origen (o si el track no declara origen, comportamiento histórico).
    // Algunos domId se repiten entre páginas (p. ej. `bp-row-3` existe en
    // TODAS las fichas con Top 10 de Beatport): sin este guard, mirando la
    // ficha C mientras suena el Top 10 de la ficha B, el click haría scroll
    // a la fila equivocada en vez de navegar al origen real.
    const onOriginPage = !originPathname || window.location.pathname === originPathname
    if (id && onOriginPage) {
      const el = document.getElementById(id)
      if (el) { highlightPreviewRow(el); return }
    }
    if (!origin) return
    if (window.location.pathname === originPathname) {
      // Misma ruta pero la fila no está montada (acordeón plegado, página
      // sin cargar…): publicar el hash dispara `hashchange` y la propia
      // página expande lo que haga falta.
      if (id) {
        if (window.location.hash === `#${id}`) {
          window.dispatchEvent(new HashChangeEvent('hashchange'))
        } else {
          window.location.hash = id
        }
      }
    } else {
      router.push(id ? `${origin}#${id}` : origin)
    }
    if (id) retryScrollToRow(id)
  }, [cur, router, retryScrollToRow])

  const replayCurrent = useCallback(() => {
    const key = cur?.save ? canonicalKeyFromTrackPlaySave(cur.save) : null
    if (key) logTrackPlay(key)
  }, [cur])

  const restartPreview = useCallback(() => {
    if (previewProgress < 1) return
    seekPreviewToRatio(0)
    if (!previewPlaying) togglePreview()
    replayCurrent()
  }, [previewProgress, previewPlaying, seekPreviewToRatio, togglePreview, replayCurrent])

  if (!cur) return null
  const canGoToRow = !!(cur.domId || cur.originPath)

  return (
    <MiniPlayerShell
      ariaLabel={es ? 'Reproductor de preview' : 'Preview player'}
      subtitle="PREVIEW"
      progress={previewProgress}
      duration={previewDuration}
      onSeekRatio={seekPreviewToRatio}
      onRewindReplay={replayCurrent}
      fmt={fmt}
      title={cur.title || '—'}
      subtitleBelow={cur.artist || ''}
      artworkUrl={cur.artworkUrl}
      onTitleClick={canGoToRow ? goToCurrentRow : undefined}
      titleClickHint={canGoToRow ? (es ? 'Ir a la canción en su lista' : 'Go to song in its list') : undefined}
      counter={`${previewIndex + 1} / ${previewQueue.length}`}
      controls={
        <>
          <button
            type="button"
            onClick={previewPrev}
            disabled={previewIndex === 0}
            className={MINI_BTN_GHOST}
            title={es ? 'Anterior' : 'Previous'}
            aria-label={es ? 'Anterior' : 'Previous'}
          >⏮</button>
          <button
            type="button"
            onClick={togglePreview}
            className={previewPlaying ? MINI_BTN_PAUSE_YELLOW : MINI_BTN_PLAY}
            title={previewPlaying ? (es ? 'Pausar' : 'Pause') : (es ? 'Reproducir' : 'Play')}
            aria-label={previewPlaying ? (es ? 'Pausar' : 'Pause') : (es ? 'Reproducir' : 'Play')}
          >{previewPlaying ? '❚❚' : '▶'}</button>
          <RestartButton es={es} disabled={previewProgress < 1} onClick={restartPreview} />
          <button
            type="button"
            onClick={stopPreview}
            className={MINI_BTN_STOP_RED}
            title={es ? 'Parar' : 'Stop'}
            aria-label={es ? 'Parar' : 'Stop'}
          >■</button>
          <button
            type="button"
            onClick={previewNext}
            disabled={previewIndex >= previewQueue.length - 1}
            className={MINI_BTN_GHOST}
            title={es ? 'Siguiente' : 'Next'}
            aria-label={es ? 'Siguiente' : 'Next'}
          >⏭</button>
          {/* Compartir + Mis Tracks junto al transporte: más visible en
              móvil que pegados al contador de tiempo. */}
          {(cur.share || cur.save) ? (
            <div
              className="flex items-center gap-1.5 ml-0.5 sm:ml-1 pl-1.5 sm:pl-2 border-l-2 border-[var(--ink)]/20 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <PreviewShareSlot
                share={cur.share}
                title={cur.title || ''}
                artist={cur.artist || ''}
                lang={lang}
              />
              <PreviewSaveSlot save={cur.save} lang={lang} />
            </div>
          ) : null}
        </>
      }
    />
  )
}

// ─── Adapter: DJ Deck (home, dual-deck A/B) ──────────────────────────────
function MiniDeckBarInner({ lang }: { lang: Locale }) {
  const { isPlaying, togglePlay, initAudio, switchTrack, track, fmt, seekToRatio } = useDeckAudio()
  const { progress, duration } = useDeckAudioProgress()
  const es = lang === 'es'
  const restartDeck = useCallback(() => {
    if (progress < 1) return
    initAudio()
    seekToRatio(0)
    if (!isPlaying) togglePlay()
  }, [progress, initAudio, seekToRatio, isPlaying, togglePlay])

  return (
    <MiniPlayerShell
      ariaLabel={es ? 'Reproductor del deck' : 'Deck player'}
      subtitle="DECK"
      progress={progress}
      duration={duration}
      onSeekRatio={seekToRatio}
      fmt={fmt}
      title={track.title}
      subtitleBelow="OB DECK"
      extraRight={
        <Link
          href={`/${lang}#dj-deck`}
          className="hidden sm:inline-flex items-center justify-center px-2 py-1 text-[10px] font-black tracking-wider border-2 border-[var(--ink)] bg-transparent text-[var(--ink)] hover:bg-[var(--yellow)] transition-colors no-underline touch-manipulation"
        >
          {es ? 'AL DECK' : 'FULL DECK'}
        </Link>
      }
      controls={
        <>
          <button
            type="button"
            onClick={() => { initAudio(); switchTrack(-1) }}
            className={MINI_BTN_GHOST}
            title={es ? 'Pista anterior' : 'Previous track'}
            aria-label={es ? 'Pista anterior' : 'Previous track'}
          >⏮</button>
          <button
            type="button"
            onClick={() => { initAudio(); togglePlay() }}
            className={isPlaying ? MINI_BTN_PAUSE_RED : MINI_BTN_PLAY}
            title={isPlaying ? 'Stop' : 'Play'}
            aria-label={isPlaying ? 'Stop' : 'Play'}
          >{isPlaying ? '■' : '▶'}</button>
          <RestartButton es={es} disabled={progress < 1} onClick={restartDeck} />
          <button
            type="button"
            onClick={() => { initAudio(); switchTrack(1) }}
            className={MINI_BTN_GHOST}
            title={es ? 'Siguiente pista' : 'Next track'}
            aria-label={es ? 'Siguiente pista' : 'Next track'}
          >⏭</button>
        </>
      }
    />
  )
}

// ─── Adapter: Mix (SoundCloud / MP3 largos) ──────────────────────────────
function MiniMixBar({ lang }: { lang: Locale }) {
  const { currentMix, mixPlaying, mixError, toggleMixPlayback, stopMix, seekMixToRatio, fmt } = useDeckAudio()
  const { mixProgress, mixDuration } = useDeckAudioProgress()
  const router = useRouter()
  const es = lang === 'es'
  const restartMix = useCallback(() => {
    if (mixProgress < 1) return
    seekMixToRatio(0)
    if (!mixPlaying) toggleMixPlayback()
  }, [mixProgress, seekMixToRatio, mixPlaying, toggleMixPlayback])
  const goToSession = useCallback(() => {
    const slug = currentMix?.slug
    if (!slug || typeof window === 'undefined') return
    const path = `/${lang}/mixes/${slug}`
    if (window.location.pathname === path) return
    router.push(path)
  }, [currentMix, lang, router])
  if (!currentMix) return null
  const canGo = !!currentMix.slug

  return (
    <MiniPlayerShell
      ariaLabel={es ? 'Reproductor de mix' : 'Mix player'}
      subtitle="MIX"
      progress={mixProgress}
      duration={mixDuration}
      onSeekRatio={seekMixToRatio}
      fmt={fmt}
      title={currentMix.title}
      onTitleClick={canGo ? goToSession : undefined}
      titleClickHint={canGo ? (es ? 'Ir a la sesión' : 'Go to the set') : undefined}
      subtitleBelow={
        mixError ? (
          <span className="font-bold text-[var(--red)]">
            {es
              ? '⚠ No se pudo cargar este mix. Pulsa ▶ para reintentar.'
              : '⚠ This mix could not be loaded. Press ▶ to retry.'}
          </span>
        ) : <>
          {currentMix.artist}
          <span className="ml-1.5 text-[var(--ink)]/30">·</span>
          <span className="ml-1.5 text-[9px] font-bold tracking-wider uppercase text-[var(--ink)]/35">
            {currentMix.source === 'soundcloud' ? 'SoundCloud' : 'MP3'}
          </span>
        </>
      }
      controls={
        <>
          <button
            type="button"
            onClick={toggleMixPlayback}
            className={mixPlaying ? MINI_BTN_PAUSE_RED : MINI_BTN_PLAY}
            title={mixPlaying ? 'Pause' : 'Play'}
            aria-label={mixPlaying ? 'Pause' : 'Play'}
          >{mixPlaying ? '❚❚' : '▶'}</button>
          <RestartButton es={es} disabled={mixProgress < 1} onClick={restartMix} />
          <button
            type="button"
            onClick={stopMix}
            className={MINI_BTN_CLOSE}
            title={es ? 'Cerrar' : 'Close'}
            aria-label={es ? 'Cerrar' : 'Close'}
          >✕</button>
        </>
      }
    />
  )
}

// ─── Provider ───────────────────────────────────────────
export function DeckAudioProvider({
  children,
  lang,
  dict,
  engineOnly,
  onBind,
}: {
  children?: ReactNode
  lang: Locale
  dict: DeckDict
  /** Monta solo el motor (sin envolver children) para LazyDeckAudioProvider. */
  engineOnly?: boolean
  onBind?: (bind: DeckAudioShellBind) => void
}) {
  const pathname = usePathname()
  // === Dual-deck audio refs ===
  const audioRefA = useRef<HTMLAudioElement | null>(null)
  const audioRefB = useRef<HTMLAudioElement | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const gainRefA = useRef<GainNode | null>(null)
  const gainRefB = useRef<GainNode | null>(null)
  const lastScratchTimeRef = useRef<number>(0)

  const [sessionActive, setSessionActive] = useState(false)
  const [crossfader, setCrossfader] = useState(0) // 0=A, 100=B

  const [trackIdxA, setTrackIdxA] = useState(0)
  const [trackIdxB, setTrackIdxB] = useState(1)
  const trackIdxARef = useRef(0)
  const trackIdxBRef = useRef(1)

  // Mismas pistas iniciales que enseña (y precarga) el deck antes de cargar
  // el motor: ver lib/audio-unlock. Va en efecto (no en el useState) para no
  // desajustar la hidratación: el aleatorio solo existe en el cliente.
  useEffect(() => {
    const { a, b } = getInitialDeckIndexes()
    /* eslint-disable react-hooks/set-state-in-effect -- índices aleatorios tras montar */
    setTrackIdxA(a); trackIdxARef.current = a
    setTrackIdxB(b); trackIdxBRef.current = b
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [])

  const [progressA, setProgressA] = useState(0)
  const [durationA, setDurationA] = useState(0)
  const [playingA, setPlayingA] = useState(false)
  const [progressB, setProgressB] = useState(0)
  const [durationB, setDurationB] = useState(0)
  const [playingB, setPlayingB] = useState(false)

  // Legacy compat
  const progress = crossfader < 50 ? progressA : progressB
  const duration = crossfader < 50 ? durationA : durationB

  const [scratchingLeft, setScratchingLeft] = useState(false)
  const [scratchingRight, setScratchingRight] = useState(false)
  const scratchStartY = useRef(0)
  const scratchStartTime = useRef(0)
  const brakeAnimRefA = useRef<number>(0)
  const brakeAnimRefB = useRef<number>(0)
  const [leftRotation, setLeftRotation] = useState(0)
  const [rightRotation, setRightRotation] = useState(0)
  const animFrameRef = useRef<number>(0)
  const lastTickRef = useRef<number>(0)

  // === Mix player state ===
  const [mode, setMode] = useState<PlayerMode>('idle')
  const [currentMix, setCurrentMix] = useState<MixTrack | null>(null)
  const [mixPlaying, setMixPlaying] = useState(false)
  const [mixProgress, setMixProgress] = useState(0)
  const [mixDuration, setMixDuration] = useState(0)
  /** true si el mix no se puede reproducir (archivo caído, SoundCloud privado…). */
  const [mixError, setMixError] = useState(false)
  const mixAudioRef = useRef<HTMLAudioElement | null>(null)
  // Espejo del progreso para los handlers de la pantalla de bloqueo (±10 s)
  // sin re-registrarlos 4 veces por segundo.
  const mixProgressRef = useRef(0)
  const mixDurationRef = useRef(0)
  const scHandleRef = useRef<SoundCloudWidgetHandle | null>(null)
  const [scTrackUrl, setScTrackUrl] = useState<string | null>(null)
  // Fuerza a remontar el widget al reintentar la MISMA pista de SoundCloud.
  const [scNonce, setScNonce] = useState(0)
  /** Preview de charts con SoundCloud (no confundir con mode === 'mix'). */
  const previewSoundCloudRef = useRef(false)
  const previewScUrlRef = useRef<string | null>(null)

  // === Preview player state (persiste entre rutas) ===
  const [previewQueue, setPreviewQueue] = useState<PreviewTrack[]>([])
  const [previewIndex, setPreviewIndex] = useState(0)
  const [previewPlaying, setPreviewPlaying] = useState(false)
  const [previewProgress, setPreviewProgress] = useState(0)
  const [previewDuration, setPreviewDuration] = useState(0)
  const previewDurationRef = useRef(0)
  const [previewGroupKey, setPreviewGroupKey] = useState<string | null>(null)
  // true cuando `audio.play()` fue rechazado por NotAllowedError (autoplay
  // bloqueado al aterrizar vía link compartido en pestaña nueva, sin gesto).
  // El overlay `PreviewAutoplayOverlay` lo lee para pedirle al usuario un tap.
  const [previewBlocked, setPreviewBlocked] = useState(false)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)
  // Los <audio> compartidos (lib/audio-unlock) sobreviven a este componente;
  // sus listeners no. Si el motor se vuelve a montar (cambio de idioma ES/EN
  // remonta el layout de `[lang]`), los del motor viejo seguían avanzando su
  // propia cola sobre el mismo audio y el nuevo no enganchaba ninguno: sonaba
  // otro tema y la barra se quedaba con el anterior (13 nov 2026).
  const wiredAudioElsRef = useRef(new WeakSet<HTMLAudioElement>())
  const listenersAbortRef = useRef<AbortController | null>(null)
  const listenerOpts = useCallback((): AddEventListenerOptions => {
    if (!listenersAbortRef.current) listenersAbortRef.current = new AbortController()
    return { signal: listenersAbortRef.current.signal }
  }, [])
  useEffect(() => () => {
    listenersAbortRef.current?.abort()
    listenersAbortRef.current = null
    wiredAudioElsRef.current = new WeakSet()
    setPrefetchReadyListener(null)
  }, [])
  const previewRafRef = useRef(0)
  // Refs espejo de la cola y el índice para que los listeners del
  // <audio> (ended/error/timeupdate) tengan SIEMPRE el estado fresco
  // sin depender del closure capturado al añadir el listener. La PWA en
  // iOS, cuando llega `ended` mientras Next.js está en transición de
  // ruta, perdía la cadena con el patrón anterior (`setState` anidados +
  // setTimeout(0)) y se quedaba colgada.
  const previewQueueRef = useRef<PreviewTrack[]>([])
  const previewIndexRef = useRef(0)
  const previewGroupKeyRef = useRef<string | null>(null)
  /** Segundos a los que volver tras un refresco. Solo se aplica si la pista arranca en 0. */
  const pendingRestoreTimeRef = useRef(0)
  /** La reanudación tras refresco no es una escucha nueva. */
  const skipNextPlayLogRef = useRef(false)
  /** Clave ya contada en esta carga. El PLAY de SoundCloud al soltar la pausa no suma otra. */
  const previewScLoggedKeyRef = useRef<string | null>(null)
  // Garantiza que `ended` + `error` + watchdog de fin no encadenen DOS
  // avances para la misma pista (idempotente por track). Se resetea en
  // cada `loadAndPlayPreviewAt`.
  const previewAdvancedRef = useRef(false)
  // Ref a la función `loadAndPlayPreviewAt` para que el listener `ended`
  // (registrado UNA sola vez al crear el <audio>) llame siempre a la
  // versión más reciente sin depender del closure inicial.
  const loadAndPlayRef = useRef<((q: PreviewTrack[], i: number) => void) | null>(null)
  // ── Robustez en segundo plano (pantalla bloqueada) ──
  // true cuando la pausa fue una decisión del USUARIO (botón, lockscreen…).
  // Si está a false y el audio aparece pausado, fue el SO/navegador quien
  // lo paró (pérdida de foco, throttling) y podemos auto-reanudar.
  const previewUserPausedRef = useRef(false)
  /** El documento se va (refresco). El reintento de `pause` no debe volver a arrancar el audio. */
  const pageLeavingRef = useRef(false)
  // true cuando detectamos una pausa NO pedida por el usuario mientras la
  // página estaba oculta (pantalla bloqueada / app en background).
  const previewSystemPausedRef = useRef(false)
  // true cuando otra app tomó el FOCO DE AUDIO del SO y nos pausó (WhatsApp,
  // una llamada, otro reproductor…). Como un reproductor de música de verdad,
  // NO peleamos por recuperar el sonido: nos quedamos en pausa y esperamos a
  // que el usuario pulse play. Se pone a true si el SO nos pausa cuando YA
  // estábamos en segundo plano (la canción sonaba, el usuario se fue, y
  // otra app reclama el altavoz). En móvil `play()` SÍ arranca y le quita
  // el audio a WhatsApp: no se puede usar «el reintento funcionó ⇒ era un
  // blip» como señal. El reintento ~1,5 s queda sólo para la pausa al IR
  // a background / lock (throttling del SO).
  const previewInterruptedRef = useRef(false)
  // Timestamp del último `visibilitychange` → hidden. Distingue «el SO
  // nos pausó al pasar a segundo plano» de «otra app nos cortó mientras
  // ya sonábamos en background».
  const previewHiddenAtRef = useRef(0)
  // Espejo de `previewBlocked` para los watchdogs (no pelear contra la
  // política de autoplay: ahí hace falta un gesto, no un reintento).
  const previewBlockedRef = useRef(false)
  // La SIGUIENTE pista de la cola se baja entera a memoria (Blob) mientras
  // suena la actual (`prefetchPreviewTrack`, lib/audio-unlock). Al llegar el
  // auto-avance con la pantalla bloqueada el `src` pasa a ser `blob:` y el
  // play() no toca la red (Android la congela en cuanto el audio se para).
  // Si el blob no se puede decodificar, se vuelve a la URL UNA vez.
  // Solo fuera de iOS / Safari (`blobPrefetchSupported`): en iOS un blob lo
  // sirve la página, que está suspendida con la pantalla bloqueada, y el
  // siguiente tema no arrancaba (25 oct 2026). Allí sigue el camino de
  // siempre: URL + <audio> oculto que precalienta la caché HTTP.
  const previewBlobRetriedRef = useRef(false)
  const previewPreloadRef = useRef<HTMLAudioElement | null>(null)
  // `true` mientras el propio reproductor para el <audio> para cambiar de
  // pista (⏭, error → avance). El listener de `pause` lo consume y así ese
  // `pause` no se toma por «otra app nos ha quitado el altavoz».
  const previewSwitchingRef = useRef(false)
  // Diagnóstico (lib/player-diag): cuándo se pidió la pista actual.
  const previewLoadAtRef = useRef(0)
  // Watchdog de arranque de pista: si tras el auto-avance el audio no
  // empieza a sonar (red parada en background), reintenta unas veces y,
  // si no hay manera, salta a la siguiente.
  const previewStartWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const previewStartAttemptsRef = useRef(0)

  useEffect(() => { trackIdxARef.current = trackIdxA }, [trackIdxA])
  useEffect(() => { trackIdxBRef.current = trackIdxB }, [trackIdxB])

  useEffect(() => {
    try {
      if (sessionActive || mode !== 'idle' || previewQueue.length > 0) {
        sessionStorage.setItem(AUDIO_SESSION_KEY, '1')
      } else {
        sessionStorage.removeItem(AUDIO_SESSION_KEY)
      }
    } catch {
      /* sessionStorage no disponible */
    }
  }, [sessionActive, mode, previewQueue.length])

  // Adopta el <audio> compartido del lado (quizá ya arrancado dentro del gesto
  // por el deck «gated») y lo enruta por el AudioContext compartido.
  const createDeckAudio = useCallback((
    side: 'A' | 'B',
    ref: React.MutableRefObject<HTMLAudioElement | null>,
    gainRef: React.MutableRefObject<GainNode | null>,
    file: string,
    onDuration: (d: number) => void,
    onEnded: () => void,
  ) => {
    if (ref.current) return
    const audio = getSharedDeckAudio(side)
    if (!audio.getAttribute('src')) audio.src = file
    if (!wiredAudioElsRef.current.has(audio)) {
      wiredAudioElsRef.current.add(audio)
      audio.addEventListener('loadedmetadata', () => onDuration(audio.duration), listenerOpts())
      audio.addEventListener('ended', onEnded, listenerOpts())
    }
    if (Number.isFinite(audio.duration) && audio.duration > 0) onDuration(audio.duration)
    ref.current = audio

    audioCtxRef.current = getSharedAudioContext()
    gainRef.current = connectDeckAudio(side)
  }, [listenerOpts])

  const initAudio = useCallback(() => {
    const ctx = getSharedAudioContext()
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {})
    createDeckAudio(
      'A', audioRefA, gainRefA,
      DECK_TRACKS[trackIdxARef.current].file,
      (d) => setDurationA(d),
      () => {
        const next = (trackIdxARef.current + 1) % DECK_TRACKS.length
        trackIdxARef.current = next; setTrackIdxA(next)
        if (audioRefA.current) {
          audioRefA.current.src = DECK_TRACKS[next].file
          void audioRefA.current.play().catch(() => {})
        }
      },
    )

    createDeckAudio(
      'B', audioRefB, gainRefB,
      DECK_TRACKS[trackIdxBRef.current].file,
      (d) => setDurationB(d),
      () => {
        const next = (trackIdxBRef.current + 1) % DECK_TRACKS.length
        trackIdxBRef.current = next; setTrackIdxB(next)
        if (audioRefB.current) {
          audioRefB.current.src = DECK_TRACKS[next].file
          void audioRefB.current.play().catch(() => {})
        }
      },
    )
  }, [createDeckAudio])

  // === Animation tick: update progress + platter rotation ===
  // OJO con la frecuencia de los `setState` de progreso: cada uno cambia el
  // valor del context (`useMemo` lo incluye en deps) y eso re-renderiza a
  // TODOS los consumidores de `useDeckAudio` (TracksSection, ChartView,
  // BeatportTopTracks, BackToTop…). En React 18 + App Router las
  // navegaciones de `next/link` viven dentro de una transición
  // interrumpible: si llegan `setState` de alta prioridad (como aquí, desde
  // un rAF a 60 fps) más rápido de lo que la transición tarda en commitear
  // el árbol nuevo, la transición se reinicia indefinidamente y la página
  // destino nunca aparece (síntoma reportado: "el menú no funciona, pulso
  // STOP y entonces carga la página"). Por eso el progreso se actualiza
  // throttled cada ~120 ms (≈8 fps, plenty para una barra fina) en lugar
  // de cada frame.
  const lastProgressFlushRef = useRef<{ A: number; B: number }>({ A: 0, B: 0 })
  const PROGRESS_FLUSH_MS = 120
  useEffect(() => {
    // Sin nada sonando en el deck no hace falta bucle: antes corría a 60 fps
    // para siempre (batería) en cuanto se cargaba el motor.
    if (!playingA && !playingB) return
    const tick = (time: number) => {
      if (!lastTickRef.current) lastTickRef.current = time
      const deltaMs = time - lastTickRef.current
      lastTickRef.current = time

      if (audioRefA.current && playingA && time - lastProgressFlushRef.current.A >= PROGRESS_FLUSH_MS) {
        lastProgressFlushRef.current.A = time
        setProgressA(audioRefA.current.currentTime)
      }
      if (audioRefB.current && playingB && time - lastProgressFlushRef.current.B >= PROGRESS_FLUSH_MS) {
        lastProgressFlushRef.current.B = time
        setProgressB(audioRefB.current.currentTime)
      }

      const rpm = 33.33
      const degreesPerSec = (rpm / 60) * 360
      const deltaDeg = degreesPerSec * (deltaMs / 1000)

      if (playingA && !scratchingLeft) setLeftRotation((r) => r + deltaDeg)
      if (playingB && !scratchingRight) setRightRotation((r) => r + deltaDeg)

      animFrameRef.current = requestAnimationFrame(tick)
    }
    lastTickRef.current = performance.now()
    animFrameRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(animFrameRef.current)
  }, [playingA, playingB, scratchingLeft, scratchingRight])

  // === Crossfader sharp cut: A at <=50, B at >=50 (at exactly 50 both are audible) ===
  useEffect(() => {
    const ctx = audioCtxRef.current
    const t = ctx?.currentTime ?? 0
    const fade = 0.03 // 30ms micro-fade to avoid click
    if (gainRefA.current) {
      gainRefA.current.gain.cancelScheduledValues(t)
      gainRefA.current.gain.setTargetAtTime(crossfader <= 50 ? 1 : 0, t, fade)
    }
    if (gainRefB.current) {
      gainRefB.current.gain.cancelScheduledValues(t)
      gainRefB.current.gain.setTargetAtTime(crossfader >= 50 ? 1 : 0, t, fade)
    }
  }, [crossfader])

  // Para el mix que suena: pararlo antes de arrancar un lado del deck.
  // Declarado aquí (y no más abajo) porque `togglePlaySide` lo llama.
  const stopMixInternal = useCallback(() => {
    if (mixAudioRef.current) {
      mixAudioRef.current.pause()
      // `src = ''` hacía que algunos navegadores pidieran la URL de la página
      // como audio (petición inútil + evento error). Así se vacía de verdad.
      mixAudioRef.current.removeAttribute('src')
      try { mixAudioRef.current.load() } catch { /* no-op */ }
    }
    if (scHandleRef.current) {
      scHandleRef.current.pause()
    }
    setScTrackUrl(null)
    scHandleRef.current = null
    setMixPlaying(false)
    setMixProgress(0)
    setMixDuration(0)
    setMixError(false)
    setCurrentMix(null)
    clearNowPlaying()
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('play', null)
      navigator.mediaSession.setActionHandler('pause', null)
      navigator.mediaSession.setActionHandler('seekbackward', null)
      navigator.mediaSession.setActionHandler('seekforward', null)
    }
  }, [])

  // Toggle play for a specific side
  const togglePlaySide = useCallback((side: 'A' | 'B') => {
    initAudio()
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume()
    }
    if (mode === 'mix') stopMixInternal()
    setMode('deck')
    setSessionActive(true)

    if (side === 'A') {
      const audio = audioRefA.current
      if (!audio) return
      if (playingA) {
        setPlayingA(false)
        audio.pause()
      } else {
        claimAudio('deck')
        setPlayingA(true)
        audio.playbackRate = 1
        // Si el navegador rechaza el play, la UI no debe seguir «sonando».
        void audio.play().catch(() => setPlayingA(false))
        if (playingB) setCrossfader(50)
        else setCrossfader(0)
      }
    } else {
      const audio = audioRefB.current
      if (!audio) return
      if (playingB) {
        setPlayingB(false)
        audio.pause()
      } else {
        claimAudio('deck')
        setPlayingB(true)
        audio.playbackRate = 1
        void audio.play().catch(() => setPlayingB(false))
        if (playingA) setCrossfader(50)
        else setCrossfader(100)
      }
    }
  }, [initAudio, playingA, playingB, mode, stopMixInternal])

  // Legacy togglePlay = toggle the active side
  const togglePlay = useCallback(() => {
    togglePlaySide(crossfader < 50 ? 'A' : 'B')
  }, [togglePlaySide, crossfader])

  // === Scratch handlers (adapted for dual deck) ===
  const handleScratchStart = useCallback(
    (side: 'left' | 'right', e: React.MouseEvent | React.TouchEvent) => {
      const audio = side === 'left' ? audioRefA.current : audioRefB.current
      const sPlaying = side === 'left' ? playingA : playingB
      const brakeRef = side === 'left' ? brakeAnimRefA : brakeAnimRefB
      if (!audio || !sPlaying) return
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY
      scratchStartY.current = clientY
      scratchStartTime.current = audio.currentTime
      if (side === 'left') setScratchingLeft(true)
      else setScratchingRight(true)

      cancelAnimationFrame(brakeRef.current)
      let rate = audio.playbackRate
      const step = () => {
        rate = Math.max(0, rate - 0.1)
        audio.playbackRate = rate
        if (rate > 0) brakeRef.current = requestAnimationFrame(step)
      }
      step()
    },
    [playingA, playingB]
  )

  const handleScratchMove = useCallback(
    (side: 'left' | 'right', e: React.MouseEvent | React.TouchEvent) => {
      if ((side === 'left' && !scratchingLeft) || (side === 'right' && !scratchingRight)) return
      const audio = side === 'left' ? audioRefA.current : audioRefB.current
      if (!audio) return
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY
      const delta = (scratchStartY.current - clientY) * 0.02

      if (Math.abs(delta) > 0.02 && audioCtxRef.current && audioCtxRef.current.state === 'running') {
        const ctx = audioCtxRef.current
        const now = ctx.currentTime
        if (now - lastScratchTimeRef.current > 0.1) {
          lastScratchTimeRef.current = now
          try {
            const osc = ctx.createOscillator()
            const gain = ctx.createGain()
            const filter = ctx.createBiquadFilter()

            osc.type = 'sawtooth'
            const startFreq = delta > 0 ? 800 : 300
            const endFreq = delta > 0 ? 300 : 800
            osc.frequency.setValueAtTime(startFreq, now)
            osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.08)

            filter.type = 'bandpass'
            filter.frequency.value = 1500
            filter.Q.value = 1.5

            gain.gain.setValueAtTime(0, now)
            gain.gain.linearRampToValueAtTime(0.4, now + 0.01)
            gain.gain.linearRampToValueAtTime(0, now + 0.08)

            osc.connect(filter)
            filter.connect(gain)
            gain.connect(ctx.destination)

            osc.start(now)
            osc.stop(now + 0.08)
          } catch { /* scratch osc no-op */ }
        }
      }

      const dur = audio.duration || (side === 'left' ? durationA : durationB)
      const newTime = Math.max(0, Math.min(scratchStartTime.current + delta, dur))
      audio.currentTime = newTime

      const rotDelta = (scratchStartY.current - clientY) * 2
      if (side === 'left') setLeftRotation((r) => r + rotDelta * 0.5)
      else setRightRotation((r) => r + rotDelta * 0.5)

      scratchStartY.current = clientY
      scratchStartTime.current = newTime
    },
    [scratchingLeft, scratchingRight, durationA, durationB]
  )

  const handleScratchEnd = useCallback(() => {
    const wasLeft = scratchingLeft
    const wasRight = scratchingRight
    setScratchingLeft(false)
    setScratchingRight(false)

    const audio = wasLeft ? audioRefA.current : wasRight ? audioRefB.current : null
    const sPlaying = wasLeft ? playingA : wasRight ? playingB : false
    const brakeRef = wasLeft ? brakeAnimRefA : brakeAnimRefB
    if (audio && sPlaying) {
      cancelAnimationFrame(brakeRef.current)
      let rate = audio.playbackRate
      const step = () => {
        rate = Math.min(1, rate + 0.1)
        audio.playbackRate = rate
        if (rate < 1) brakeRef.current = requestAnimationFrame(step)
      }
      step()
    }
  }, [scratchingLeft, scratchingRight, playingA, playingB])

  // Switch track on a specific side
  const switchTrackOnSide = useCallback((side: 'A' | 'B', direction: 1 | -1) => {
    if (side === 'A') {
      const next = (trackIdxARef.current + direction + DECK_TRACKS.length) % DECK_TRACKS.length
      trackIdxARef.current = next; setTrackIdxA(next)
      if (audioRefA.current) {
        audioRefA.current.src = DECK_TRACKS[next].file
        if (playingA) void audioRefA.current.play().catch(() => {})
      }
    } else {
      const next = (trackIdxBRef.current + direction + DECK_TRACKS.length) % DECK_TRACKS.length
      trackIdxBRef.current = next; setTrackIdxB(next)
      if (audioRefB.current) {
        audioRefB.current.src = DECK_TRACKS[next].file
        if (playingB) void audioRefB.current.play().catch(() => {})
      }
    }
  }, [playingA, playingB])

  // Legacy switchTrack: affects active side
  const switchTrack = useCallback(
    (direction: 1 | -1) => {
      switchTrackOnSide(crossfader < 50 ? 'A' : 'B', direction)
    },
    [switchTrackOnSide, crossfader]
  )

  const seekToRatio = useCallback(
    (ratio: number) => {
      const audio = crossfader < 50 ? audioRefA.current : audioRefB.current
      const dur = crossfader < 50 ? durationA : durationB
      if (!audio || !dur) return
      audio.currentTime = Math.max(0, Math.min(1, ratio)) * dur
      if (crossfader < 50) setProgressA(audio.currentTime)
      else setProgressB(audio.currentTime)
    },
    [crossfader, durationA, durationB]
  )

  const fmt = useCallback((s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`, [])

  // Lado audible y si suena: derivados (antes un efecto los copiaba a estado
  // un frame más tarde). Con el fader en 50 se oyen los dos.
  const currentTrack = crossfader < 50 ? trackIdxA : trackIdxB
  const isPlaying = (crossfader <= 50 && playingA) || (crossfader >= 50 && playingB)
  const track = DECK_TRACKS[currentTrack]
  const trackA = DECK_TRACKS[trackIdxA]
  const trackB = DECK_TRACKS[trackIdxB]
  const activeSide: 'A' | 'B' = crossfader < 50 ? 'A' : 'B'

  const deckA: DeckSideState = { trackIdx: trackIdxA, progress: progressA, duration: durationA, playing: playingA }
  const deckB: DeckSideState = { trackIdx: trackIdxB, progress: progressB, duration: durationB, playing: playingB }

  // === Mix player: internal stop helper ===
  const mixPlayLoggedRef = useRef(false)
  const currentMixIdRef = useRef<string | null>(null)

  const logMixPlayOnce = useCallback(() => {
    const id = currentMixIdRef.current
    if (!id || mixPlayLoggedRef.current) return
    mixPlayLoggedRef.current = true
    void fetch('/api/mix-play', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mixId: id }),
    }).catch(() => {})
  }, [])

  // Engancha los listeners del <audio> de mixes UNA sola vez. Antes cada
  // playMix añadía otra tanda (loadedmetadata/timeupdate/ended) al mismo
  // elemento y se acumulaban; tampoco había `error` (una exclusiva que daba
  // 403/404 dejaba la barra en 0:00 para siempre) ni `play`/`pause` (pausar
  // con auriculares o desde la pantalla de bloqueo desincronizaba el botón).
  const wireMixAudio = useCallback((audio: HTMLAudioElement) => {
    if (wiredAudioElsRef.current.has(audio)) return
    wiredAudioElsRef.current.add(audio)
    const opts = listenerOpts()
    const hasSrc = () => !!audio.getAttribute('src')
    audio.addEventListener('loadedmetadata', () => {
      if (hasSrc()) setMixDuration(Number.isFinite(audio.duration) ? audio.duration : 0)
    }, opts)
    audio.addEventListener('timeupdate', () => {
      if (hasSrc()) setMixProgress(audio.currentTime)
    }, opts)
    audio.addEventListener('play', () => {
      if (!hasSrc()) return
      setMixPlaying(true)
      setMixError(false)
    }, opts)
    audio.addEventListener('playing', () => {
      if (!hasSrc()) return
      setMixPlaying(true)
      logMixPlayOnce()
      refreshNowPlaying()
    }, opts)
    audio.addEventListener('pause', () => {
      if (hasSrc()) setMixPlaying(false)
    }, opts)
    audio.addEventListener('ended', () => {
      if (!hasSrc()) return
      setMixPlaying(false)
      setMode((m) => (m === 'mix' ? 'idle' : m))
      setCurrentMix(null)
      clearNowPlaying()
    }, opts)
    audio.addEventListener('error', () => {
      if (!hasSrc()) return
      setMixPlaying(false)
      setMixError(true)
    }, opts)
  }, [logMixPlayOnce, listenerOpts])

  // === Mix player: playMix ===
  const playMix = useCallback((mix: MixTrack) => {
    claimAudio('mix')
    // Parar el deck en AMBOS lados. Antes solo se pausaba `audioRef` (= A):
    // con el lado B sonando, el mix y el deck sonaban a la vez.
    if (audioRefA.current && playingA) {
      audioRefA.current.pause()
      audioRefA.current.playbackRate = 1
      setPlayingA(false)
    }
    if (audioRefB.current && playingB) {
      audioRefB.current.pause()
      audioRefB.current.playbackRate = 1
      setPlayingB(false)
    }
    setSessionActive(false)

    // Stop any previous mix (sin tocar el <audio> si es el mismo MP3 que
    // ya se arrancó dentro del gesto: ver lib/audio-unlock).
    const shared = mix.source === 'mp3' ? getSharedMixAudio() : null
    // (Si el elemento quedó en error, no cuenta: hay que volver a cargarlo.)
    const alreadyPrimed = !!shared && shared.getAttribute('src') === mix.src && !shared.error
    if (alreadyPrimed) {
      if (scHandleRef.current) scHandleRef.current.pause()
      setScTrackUrl(null)
      scHandleRef.current = null
      setMixError(false)
    } else {
      stopMixInternal()
    }

    mixPlayLoggedRef.current = false
    currentMixIdRef.current = mix.id

    setCurrentMix(mix)
    setMode('mix')
    setMixProgress(0)
    setMixDuration(0)

    if (mix.source === 'mp3' && shared) {
      mixAudioRef.current = shared
      wireMixAudio(shared)
      if (!alreadyPrimed) shared.src = mix.src
      shared.preload = 'auto'
      if (Number.isFinite(shared.duration) && shared.duration > 0) setMixDuration(shared.duration)

      void shared
        .play()
        .then(() => {
          setMixPlaying(true)
          logMixPlayOnce()
        })
        .catch((err: unknown) => {
          setMixPlaying(false)
          // NotAllowedError = falta un gesto: el ▶ de la barra lo arranca.
          // Cualquier otro error = el archivo no carga: se avisa en la barra.
          const name = (err && typeof err === 'object' && 'name' in err) ? (err as { name?: string }).name : ''
          if (name !== 'NotAllowedError' && name !== 'AbortError') setMixError(true)
        })
    } else if (mix.source === 'soundcloud') {
      setScNonce((n) => n + 1)
      setScTrackUrl(mix.src)
      // SC widget will auto-play via onReady; state managed by callbacks
    }

    // Media Session — lockscreen: título, artista, carátula (same-origin).
    applyNowPlaying({
      title: mix.title,
      artist: mix.artist,
      album: mix.source === 'soundcloud' ? 'SoundCloud' : 'Optimal Breaks',
      artworkUrl: mix.imageUrl,
    })
  }, [playingA, playingB, stopMixInternal, logMixPlayOnce, wireMixAudio])

  // === Mix player: play / pause explícitos (pantalla de bloqueo, auriculares) ===
  const resumeMix = useCallback(() => {
    if (!currentMix) return
    broadcastPlaybackClaim()
    stopAllYouTube()
    if (currentMix.source === 'mp3' && mixAudioRef.current) {
      setMixError(false)
      void mixAudioRef.current.play().catch(() => {})
    } else if (currentMix.source === 'soundcloud' && scHandleRef.current) {
      scHandleRef.current.play()
    }
  }, [currentMix])

  const pauseMix = useCallback(() => {
    if (!currentMix) return
    if (currentMix.source === 'mp3' && mixAudioRef.current) {
      mixAudioRef.current.pause()
    } else if (currentMix.source === 'soundcloud' && scHandleRef.current) {
      scHandleRef.current.pause()
    }
    setMixPlaying(false)
  }, [currentMix])

  // === Mix player: toggle pause/resume ===
  const toggleMixPlayback = useCallback(() => {
    if (!currentMix) return

    // Tras un error, ▶ = reintentar desde cero (recarga el MP3 o el widget).
    if (mixError) {
      playMix(currentMix)
      return
    }

    if (currentMix.source === 'mp3' && mixAudioRef.current) {
      // Estado REAL del elemento (no `mixPlaying`, que podía estar desfasado
      // si el SO o unos auriculares pausaron el audio).
      if (!mixAudioRef.current.paused) pauseMix()
      else resumeMix()
    } else if (currentMix.source === 'soundcloud' && scHandleRef.current) {
      // El estado real llega por los eventos PLAY/PAUSE del widget.
      if (mixPlaying) pauseMix()
      else resumeMix()
    }
  }, [currentMix, mixPlaying, mixError, playMix, pauseMix, resumeMix])

  // === Mix player: stop ===
  const stopMix = useCallback(() => {
    stopMixInternal()
    setMode('idle')
  }, [stopMixInternal])

  // === Mix player: seek ===
  const seekMixToRatio = useCallback((ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio))
    if (!currentMix) return

    if (currentMix.source === 'mp3' && mixAudioRef.current && mixDuration) {
      mixAudioRef.current.currentTime = clamped * mixDuration
      setMixProgress(mixAudioRef.current.currentTime)
    } else if (currentMix.source === 'soundcloud' && scHandleRef.current && mixDuration) {
      scHandleRef.current.seekTo(clamped * mixDuration * 1000)
      setMixProgress(clamped * mixDuration)
    }
  }, [currentMix, mixDuration])

  // === Preview player: internos ===
  const stopPreviewInternal = useCallback(() => {
    setPreviewBlocked(false)
    previewBlockedRef.current = false
    previewUserPausedRef.current = false
    previewSystemPausedRef.current = false
    previewInterruptedRef.current = false
    previewSoundCloudRef.current = false
    previewScUrlRef.current = null
    if (scHandleRef.current) scHandleRef.current.pause()
    setScTrackUrl(null)
    scHandleRef.current = null
    if (previewStartWatchdogRef.current) {
      clearTimeout(previewStartWatchdogRef.current)
      previewStartWatchdogRef.current = null
    }
    cancelAnimationFrame(previewRafRef.current)
    const a = previewAudioRef.current
    if (a && a.getAttribute('src')) playerDiag('stop', { idx: previewIndexRef.current, n: previewQueueRef.current.length })
    stopTrackBridge('stop')
    if (a) {
      a.pause()
      const attr = a.getAttribute('src')
      a.removeAttribute('src')
      a.load()
      releasePreviewBlob(attr)
    }
    clearPreviewPrefetch()
    const pre = previewPreloadRef.current
    if (pre) { pre.removeAttribute('src'); try { pre.load() } catch { /* no-op */ } }
    setPreviewPlaying(false)
    setPreviewQueue([])
    setPreviewIndex(0)
    setPreviewProgress(0)
    setPreviewDuration(0)
    setPreviewGroupKey(null)
    clearPreviewSession()
    clearNowPlaying()
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('play', null)
      navigator.mediaSession.setActionHandler('pause', null)
      navigator.mediaSession.setActionHandler('previoustrack', null)
      navigator.mediaSession.setActionHandler('nexttrack', null)
      navigator.mediaSession.setActionHandler('seekbackward', null)
      navigator.mediaSession.setActionHandler('seekforward', null)
      try { navigator.mediaSession.setActionHandler('seekto', null) } catch { /* no-op */ }
      try { navigator.mediaSession.playbackState = 'none' } catch { /* no-op */ }
    }
  }, [])

  // ── Exclusión con los embeds de YouTube en fila ──
  // Modelo completo en `lib/youtube-play-coordinator.ts`. Aquí cerramos el
  // lado "reproductor global" (preview/mix/deck) cuando un iframe de YouTube
  // (vinilos, /mixes, Mis Tracks, Top 100) toma el relevo. La dirección
  // contraria se cubre llamando `stopAllYouTube()` en cada arranque global.
  const silenceGlobalPlaybackForYouTube = useCallback(() => {
    if (previewQueueRef.current.length > 0 || previewAudioRef.current?.getAttribute('src')) {
      stopPreviewInternal()
      setMode((m) => (m === 'preview' ? 'idle' : m))
    }
    if (currentMix) {
      stopMixInternal()
      setMode((m) => (m === 'mix' ? 'idle' : m))
    }
    if (playingA && audioRefA.current) {
      audioRefA.current.pause()
      setPlayingA(false)
    }
    if (playingB && audioRefB.current) {
      audioRefB.current.pause()
      setPlayingB(false)
    }
    setSessionActive(false)
  }, [currentMix, playingA, playingB, stopPreviewInternal, stopMixInternal])

  // Registra el "stopper" en el coordinador: así un YouTube que arranca puede
  // silenciar este reproductor sin acoplar el coordinador al provider.
  useEffect(() => {
    registerGlobalPlaybackStopper(silenceGlobalPlaybackForYouTube)
    return () => registerGlobalPlaybackStopper(null)
  }, [silenceGlobalPlaybackForYouTube])

  // Avance idempotente al siguiente tema de la cola. Se llama desde
  // `ended`, desde `error` (URL caída / stream cortado) y desde el
  // watchdog de `timeupdate` (red de seguridad por si `ended` no llega
  // en iOS PWA tras un cambio de visibility). El flag
  // `previewAdvancedRef` garantiza que las tres rutas no encadenen
  // dobles avances sobre la misma pista.
  const advanceFromCurrentTrack = useCallback(() => {
    if (previewAdvancedRef.current) return
    previewAdvancedRef.current = true
    const q = previewQueueRef.current
    const cur = previewIndexRef.current
    let next = cur + 1
    // Pantalla bloqueada / app en segundo plano: un tema que solo existe en
    // SoundCloud suena por el iframe del widget, que pide su stream a
    // SoundCloud en ese momento — justo cuando Android congela la red (y
    // no se puede bajar antes a memoria como los de tienda). Si se queda
    // mudo, la lista muere ahí hasta desbloquear. En background se salta;
    // en primer plano (y con ⏭ manual) suena como siempre. Son 9 temas de
    // 22.000 (oct 2026).
    if (typeof document !== 'undefined' && document.hidden) {
      while (next < q.length && previewItemSoundCloudUrl(q[next])) next += 1
    }
    playerDiag('advance', { from: cur, to: next, n: q.length, skipped: next - cur - 1 })
    if (next >= q.length) {
      stopPreviewInternal()
      return
    }
    setPreviewIndex(next)
    previewIndexRef.current = next
    const fn = loadAndPlayRef.current
    if (fn) fn(q, next)
  }, [stopPreviewInternal])

  // Baja la siguiente pista de la cola ENTERA a memoria (Blob) mientras
  // suena la actual. Así el auto-avance con la pantalla bloqueada no
  // depende de la red: Android la congela en cuanto el <audio> se para y
  // el `play()` del siguiente tema se quedaba esperando bytes (la lista
  // «no enganchaba» hasta desbloquear). Idempotente: se puede llamar en
  // cada `timeupdate`. SoundCloud va por iframe: no aplica.
  const preloadNextPreview = useCallback((queue: PreviewTrack[], idx: number) => {
    // El siguiente tema de tienda (los de SoundCloud no se bajan: van por
    // iframe, y en background se saltan).
    let j = idx + 1
    while (j < queue.length && previewItemSoundCloudUrl(queue[j])) j += 1
    const next = queue[j]
    if (!next || !next.src) return
    if (blobPrefetchSupported()) {
      prefetchPreviewTrack(next.src)
      return
    }
    // iOS / Safari: camino de siempre. <audio> oculto y mudo con
    // preload="auto" que deja la siguiente pista en la caché HTTP.
    let pre = previewPreloadRef.current
    if (!pre) {
      pre = new Audio()
      pre.preload = 'auto'
      pre.muted = true
      previewPreloadRef.current = pre
    }
    assignAudioSrc(pre, next.src)
  }, [])

  // Watchdog de arranque: si tras (auto-)avanzar la pista el <audio> no
  // llega a sonar (p. ej. la red está parada porque la pantalla lleva un
  // rato bloqueada), reintenta `play()` unas veces y, si no hay manera,
  // salta a la siguiente en vez de dejar la lista muerta.
  const armPreviewStartWatchdog = useCallback((idx: number) => {
    if (previewStartWatchdogRef.current) {
      clearTimeout(previewStartWatchdogRef.current)
      previewStartWatchdogRef.current = null
    }
    // «Ya suena» = no pausado y con posición, o con datos suficientes
    // (readyState ≥ HAVE_FUTURE_DATA) sin pausa. Cubre el <audio> compartido
    // arrancado dentro del gesto ANTES de que el motor enganchara sus
    // listeners (ese `playing` no lo vimos): un tema que suena nunca se
    // reintenta, recarga ni salta.
    const alreadyPlaying = (a: HTMLAudioElement) =>
      !a.paused && !a.ended && (a.currentTime > 0 || a.readyState >= 3)
    const armed = previewAudioRef.current
    if (armed && alreadyPlaying(armed)) return
    const schedule = () => {
      previewStartWatchdogRef.current = setTimeout(() => {
        previewStartWatchdogRef.current = null
        if (previewIndexRef.current !== idx) return
        if (previewUserPausedRef.current || previewBlockedRef.current) return
        if (previewInterruptedRef.current) return
        if (getActiveYouTubePlayId()) return // un embed tomó el relevo
        const a = previewAudioRef.current
        if (!a || !a.getAttribute('src')) return
        if (alreadyPlaying(a)) return // ya suena
        playerDiag('watchdog', {
          idx,
          attempt: previewStartAttemptsRef.current,
          ms: Date.now() - previewLoadAtRef.current,
          ...audioDiag(a),
        })
        if (a.ended) { advanceFromCurrentTrack(); return }
        if (previewStartAttemptsRef.current >= 3) {
          playerDiag('watchdog_give_up', { idx, skip: !!a.error })
          // Tras varios intentos sin arrancar hay que distinguir la causa:
          //  - `a.error` presente → la URL/medios están caídos (proxy muerto,
          //    formato no soportado): saltamos a la siguiente pista.
          //  - sin error → el `play()` está bloqueado por el SO (autoplay en
          //    segundo plano / pantalla bloqueada). NO quemamos la cola
          //    saltando pistas una a una (era el bug "suenan 4-5 temas y de
          //    repente para"): nos quedamos en la pista actual; se reanuda al
          //    volver a primer plano (visibilitychange) o al pulsar play.
          if (a.error) advanceFromCurrentTrack()
          return
        }
        // Reintento sin `load()`: en iOS PWA `load()` rompe la cadena del
        // user-gesture original y el play() siguiente caería en
        // NotAllowedError (ver nota larga en loadAndPlayPreviewAt).
        previewStartAttemptsRef.current += 1
        void a.play().catch(() => { /* el siguiente intento lo cubre */ })
        schedule()
      }, 4000)
    }
    schedule()
  }, [advanceFromCurrentTrack])

  const loadAndPlayPreviewAt = useCallback((queue: PreviewTrack[], idx: number) => {
    if (!queue[idx]) return
    stopAllYouTube()
    // Refs siempre frescas para los listeners del <audio>.
    previewQueueRef.current = queue
    previewIndexRef.current = idx
    previewAdvancedRef.current = false
    previewUserPausedRef.current = false
    previewSystemPausedRef.current = false
    previewInterruptedRef.current = false
    previewStartAttemptsRef.current = 0
    previewLoadAtRef.current = Date.now()
    previewScLoggedKeyRef.current = null
    if (previewStartWatchdogRef.current) {
      clearTimeout(previewStartWatchdogRef.current)
      previewStartWatchdogRef.current = null
    }

    const scUrl = previewItemSoundCloudUrl(queue[idx])
    if (scUrl) {
      playerDiag('load_sc', { idx, n: queue.length })
      previewSoundCloudRef.current = true
      if (!previewAudioRef.current) previewAudioRef.current = getSharedPreviewAudio()
      const audio = previewAudioRef.current
      try { audio.pause() } catch { /* no-op */ }
      const prevAttr = audio.getAttribute('src')
      audio.removeAttribute('src')
      try { audio.load() } catch { /* no-op */ }
      releasePreviewBlob(prevAttr)
      setPreviewProgress(0)
      setPreviewDuration(0)
      setPreviewPlaying(false)
      setPreviewBlocked(false)
      if (previewScUrlRef.current !== scUrl) {
        previewScUrlRef.current = scUrl
        setScNonce((n) => n + 1)
        setScTrackUrl(scUrl)
      } else {
        scHandleRef.current?.play()
      }
      const m = queue[idx]
      applyNowPlaying({
        title: m.title || '',
        artist: m.artist,
        mixName: m.mixName,
        album: m.album || 'SoundCloud',
        artworkUrl: m.artworkUrl,
      })
      if ('mediaSession' in navigator) {
        try { navigator.mediaSession.playbackState = 'playing' } catch { /* no-op */ }
      }
      preloadNextPreview(queue, idx)
      return
    }

    previewSoundCloudRef.current = false
    previewScUrlRef.current = null
    if (scHandleRef.current) scHandleRef.current.pause()
    setScTrackUrl(null)
    scHandleRef.current = null

    // <audio> compartido (lib/audio-unlock): si el usuario pulsó ▶ antes de
    // que cargara el motor, este elemento YA arrancó dentro de su gesto, así
    // que lo adoptamos en vez de crear otro (el nuevo caería en autoplay
    // bloqueado en iOS). Los listeners se enganchan una sola vez.
    if (!previewAudioRef.current) previewAudioRef.current = getSharedPreviewAudio()
    if (!wiredAudioElsRef.current.has(previewAudioRef.current)) {
      const a = previewAudioRef.current
      wiredAudioElsRef.current.add(a)
      const opts = listenerOpts()
      a.addEventListener('loadedmetadata', () => {
        if (previewAudioRef.current === a) {
          setPreviewDuration(a.duration || 0)
          // Anuncia la duración al SO para pintar la barra de progreso
          // en la lockscreen (Android Chrome / iOS PWA).
          if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
            try {
              navigator.mediaSession.setPositionState({
                duration: Number.isFinite(a.duration) ? a.duration : 0,
                playbackRate: 1,
                position: 0,
              })
            } catch { /* setPositionState puede no estar soportado */ }
          }
        }
      }, opts)
      // El listener se registra UNA sola vez (al crear el <audio>) y
      // delega en `advanceFromCurrentTrack` (idempotente) que lee la
      // cola/índice por refs. Antes había `setState` anidados con
      // `setTimeout(0)` que se perdían cuando el evento `ended` llegaba
      // en mitad de una transición de Next.js (síntoma reportado: track
      // termina y no salta al siguiente en la PWA).
      // Helper: solo avanzamos si el <audio> tiene una src real. Tras
      // `stopPreviewInternal` quitamos el src y eso dispara un `error`
      // (MEDIA_SRC_NOT_SUPPORTED) que NO debe encadenar un avance.
      // `getAttribute('src')` devuelve null tras `removeAttribute`,
      // mientras que `a.src` (getter) puede resolver a la URL de la
      // página. Por eso usamos el atributo directo.
      const hasRealSrc = () => !!a.getAttribute('src')
      a.addEventListener('ended', () => {
        playerDiag('ended', { idx: previewIndexRef.current, ...audioDiag(a) })
        if (hasRealSrc()) advanceFromCurrentTrack()
      }, opts)
      for (const ev of ['waiting', 'stalled', 'suspend', 'emptied', 'abort'] as const) {
        a.addEventListener(ev, () => {
          if (!hasRealSrc()) return
          playerDiag(ev, { idx: previewIndexRef.current, ms: Date.now() - previewLoadAtRef.current, ...audioDiag(a) })
        }, opts)
      }
      // Si la URL falla (proxy caído, stream cortado, formato no
      // soportado tras un sleep largo del SO), antes el reproductor se
      // quedaba pillado a 0:00 sin avanzar nunca. Ahora salta al
      // siguiente como si hubiera terminado.
      a.addEventListener('error', () => {
        if (!hasRealSrc()) return
        playerDiag('error', { idx: previewIndexRef.current, ...audioDiag(a) })
        // Sonaba desde el blob del prefetch y no se pudo decodificar
        // (respuesta rara del proxy): una vuelta a la URL de red antes
        // de dar la pista por perdida.
        const attr = a.getAttribute('src')
        if (isPrefetchedBlobSrc(attr) && !previewBlobRetriedRef.current) {
          previewBlobRetriedRef.current = true
          const origin = previewSrcOrigin(attr)
          releasePreviewBlob(attr)
          if (origin) {
            a.src = origin
            void a.play().catch(() => { /* el watchdog / error siguiente lo cubren */ })
            return
          }
        }
        advanceFromCurrentTrack()
      }, opts)
      // Watchdog de fin de pista. En iOS PWA en background, a veces el
      // evento `ended` no se dispara aunque el flag `audio.ended` se
      // ponga a true (el SO suspende el JS justo en el último packet o
      // el stream del proxy se corta). Si detectamos `audio.ended` en
      // un `timeupdate` sin que `ended` haya disparado todavía,
      // forzamos el avance. Solo confiamos en el flag `ended` (NO en
      // `paused`, porque si el usuario pausa manualmente cerca del
      // final NO queremos saltar). `previewAdvancedRef` impide dobles
      // avances si el evento `ended` sí termina llegando después.
      let lastPosStateFlush = 0
      a.addEventListener('timeupdate', () => {
        if (a.ended && hasRealSrc()) advanceFromCurrentTrack()
        // Con la pista ya fluyendo (≥ 1,5 s) baja la siguiente a memoria.
        // Event-driven a propósito: los timers se throttlean en background,
        // `timeupdate` no mientras hay audio. Idempotente, y reintenta solo
        // si un intento anterior falló (back-off en `prefetchPreviewTrack`).
        if (blobPrefetchSupported() && !a.paused && a.currentTime >= 1.5 && hasRealSrc()) {
          preloadNextPreview(previewQueueRef.current, previewIndexRef.current)
          // Android: el puente de silencio entra antes del final para que
          // Chrome nunca vea la sesión terminada (lib/audio-unlock).
          if (
            Number.isFinite(a.duration) &&
            a.duration - a.currentTime <= 1.5 &&
            previewIndexRef.current + 1 < previewQueueRef.current.length
          ) {
            startTrackBridge('near_end')
          }
        }
        // Refresca la posición en la lockscreen (~1.5 s). El rAF de la UI
        // no corre en background, así que sin esto la barra del SO se
        // quedaba congelada en 0:00 con la pantalla bloqueada.
        const now = Date.now()
        if (now - lastPosStateFlush > 1500 && hasRealSrc() && Number.isFinite(a.duration) && a.duration > 0) {
          lastPosStateFlush = now
          if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
            try {
              navigator.mediaSession.setPositionState({
                duration: a.duration,
                playbackRate: a.playbackRate || 1,
                position: Math.min(a.currentTime, a.duration),
              })
            } catch { /* no-op */ }
          }
        }
      }, opts)
      // Distinguir pausas del SO (pantalla bloqueada, pérdida de foco) de
      // las del usuario: si llega un `pause` con la página oculta y sin que
      // el usuario lo pidiera, lo marcamos para que el keeper/visibility
      // puedan reanudar la lista.
      a.addEventListener('pause', () => {
        playerDiag('pause', {
          idx: previewIndexRef.current,
          switching: previewSwitchingRef.current,
          user: previewUserPausedRef.current,
          hiddenMs: previewHiddenAtRef.current > 0 ? Date.now() - previewHiddenAtRef.current : 0,
          ...audioDiag(a),
        })
        // Pausa nuestra, justo antes de cambiar de pista: no es del SO.
        if (previewSwitchingRef.current) {
          previewSwitchingRef.current = false
          return
        }
        if (previewUserPausedRef.current) stopTrackBridge('user_pause')
        if (previewUserPausedRef.current || a.ended || !hasRealSrc()) return
        if (!document.hidden) return
        previewSystemPausedRef.current = true
        if (previewInterruptedRef.current) return

        const hiddenAt = previewHiddenAtRef.current
        const hiddenForMs = hiddenAt > 0 ? Date.now() - hiddenAt : 0
        if (hiddenAt === 0) previewHiddenAtRef.current = Date.now()

        const markInterrupted = () => {
          playerDiag('interrupted', { idx: previewIndexRef.current, hiddenMs: hiddenForMs })
          stopTrackBridge('interrupted')
          previewInterruptedRef.current = true
          try {
            if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'
          } catch { /* no-op */ }
        }

        // Ya sonábamos en segundo plano (el usuario se fue hace rato) y el
        // SO nos acaba de pausar: otra app ha tomado el altavoz (nota de
        // voz de WhatsApp, llamada…). En móvil `play()` SÍ arranca y le
        // quita el audio a esa app — no reintentar. El umbral evita
        // confundirlo con la pausa inmediata al ir a background / lock.
        if (hiddenForMs > 1000) {
          markInterrupted()
          return
        }

        // Pausa al pasar a segundo plano / bloquear: un único reintento
        // para no morir en la lockscreen por throttling del SO. Si ese
        // `play()` se rechaza, back-off.
        window.setTimeout(() => {
          if (pageLeavingRef.current) return
          if (previewUserPausedRef.current || previewBlockedRef.current) return
          if (previewInterruptedRef.current) return
          if (getActiveYouTubePlayId()) return
          const el = previewAudioRef.current
          if (!el || el !== a || !el.getAttribute('src') || el.ended) return
          if (!el.paused) return
          void el.play().catch(() => {
            markInterrupted()
          })
        }, 1500)
      }, opts)
      // El SO debe ver «playing» cuando el audio arranca de verdad. El
      // `pause` que dispara `pause()` justo antes de cambiar de src (⏭ en la
      // lockscreen, `error` → avance) llega DESPUÉS del `play()` síncrono y
      // dejaba `playbackState = 'paused'` con la música sonando: en Android
      // la notificación enseñaba ▶ y el usuario tenía que pulsarlo dos veces.
      const markPlayingState = () => {
        if ('mediaSession' in navigator) {
          try { navigator.mediaSession.playbackState = 'playing' } catch { /* no-op */ }
        }
      }
      a.addEventListener('play', () => {
        // Cualquier arranque real limpia el estado de interrupción: el foco de
        // audio ha vuelto a ser nuestro.
        previewSystemPausedRef.current = false
        previewInterruptedRef.current = false
        previewSwitchingRef.current = false
        markPlayingState()
        // iOS solo pinta MediaMetadata de forma fiable tras el evento play.
        refreshNowPlaying()
      }, opts)
      a.addEventListener('playing', () => {
        playerDiag('playing', {
          idx: previewIndexRef.current,
          ms: Date.now() - previewLoadAtRef.current,
          blob: (a.getAttribute('src') || '').startsWith('blob:'),
          t: a.currentTime,
        })
        stopTrackBridge('playing')
        markPlayingState()
        refreshNowPlaying()
      }, opts)
      // La pista acabó antes de que la siguiente terminara de bajar (red
      // lenta): se cargó por URL y puede estar sin bytes con la pantalla
      // bloqueada. Cuando el blob de ESA pista llega, si aún no ha
      // arrancado, se cambia a él y sigue sin red. Si ya suena, el blob se
      // queda guardado y lo libera el prefetch de la siguiente.
      setPrefetchReadyListener((src) => {
        if (previewAudioRef.current !== a || !hasRealSrc()) return
        const cur = previewQueueRef.current[previewIndexRef.current]
        if (!cur || cur.src !== src || previewItemSoundCloudUrl(cur)) return
        if (previewUserPausedRef.current || previewInterruptedRef.current) return
        if (a.readyState >= 2 || a.currentTime >= 0.5 || a.error) return
        if (!previewSrcEquals(a, src)) return
        const blobUrl = takePrefetchedPreview(src)
        if (!blobUrl) return
        const wasPlaying = !a.paused
        playerDiag('blob_swap', { idx: previewIndexRef.current, wasPlaying, ms: Date.now() - previewLoadAtRef.current })
        a.src = blobUrl
        previewStartAttemptsRef.current = 0
        if (wasPlaying) void a.play().catch(() => { /* el watchdog lo cubre */ })
      })
    }
    const audio = previewAudioRef.current
    // Pause antes de cambiar src: en algunos navegadores móviles el
    // siguiente play() ignora el cambio si el elemento sigue en estado
    // "playing" interno. Y NO llamamos a `audio.load()` después: en iOS
    // PWA `load()` rompe la cadena del user-gesture original cuando el
    // tema cambia automáticamente al final del anterior, dejando el
    // siguiente `play()` en NotAllowedError silencioso (el bug que el
    // usuario describía como «termina y no pasa al siguiente»).
    // Si el src ya es el pedido (arrancado en el gesto), no se toca: así no
    // se corta ni se reinicia lo que ya está sonando.
    const targetSrc = queue[idx].src
    previewBlobRetriedRef.current = false
    if (!previewSrcEquals(audio, targetSrc)) {
      // iOS (25 oct 2026): NO se llama a `pause()` antes de cambiar el src.
      // Con la pantalla bloqueada, ⏭ en la lockscreen cambiaba la carátula y
      // el contador corría, pero no sonaba nada hasta tocar el móvil. El
      // `pause()` saca la sesión de medios de WebKit del estado «Playing»; el
      // `play()` siguiente tiene que pedir admisión otra vez y reactivar la
      // AVAudioSession desde segundo plano, cosa que iOS no concede hasta
      // volver a primer plano (el `play()` queda pendiente: ni `play` event,
      // ni sonido). El fin natural de pista sí funcionaba porque ahí el
      // elemento ya estaba parado y el `pause()` no hacía nada. Asignar el
      // src sobre un elemento que suena ya descarta el reproductor anterior
      // (algoritmo de carga) y la sesión sigue en «Playing», así que el
      // `play()` entra por la vía corta sin tocar la sesión de audio.
      // En Android/Chromium se conserva el `pause()` previo: algunos ignoran
      // el cambio de src si el elemento sigue «playing» por dentro.
      // Camino iOS verificado en iPhone: tocarlo exige repetir la QA I14.
      if (!isIosDevice() && !audio.paused) {
        // ⏭ con un tema sonando: el puente cubre el hueco del pause().
        startTrackBridge('switch')
        previewSwitchingRef.current = true
        try { audio.pause() } catch { previewSwitchingRef.current = false }
      }
      const prevAttr = audio.getAttribute('src')
      // Si la pista ya está en memoria (bajada mientras sonaba la anterior)
      // suena desde el blob: cero red en el cambio de tema con la pantalla
      // bloqueada. Si no llegó, la URL de siempre.
      const blobUrl = takePrefetchedPreview(targetSrc)
      audio.src = blobUrl ?? targetSrc
      releasePreviewBlob(prevAttr)
      playerDiag('load', { idx, n: queue.length, blob: !!blobUrl, paused: audio.paused })
    } else {
      playerDiag('load_same', { idx, n: queue.length, ended: audio.ended, paused: audio.paused })
      if (audio.ended) {
        try { audio.currentTime = 0 } catch { /* no-op */ }
      }
    }
    if (Number.isFinite(audio.duration) && audio.duration > 0) setPreviewDuration(audio.duration)
    const resumeAt = pendingRestoreTimeRef.current
    pendingRestoreTimeRef.current = 0
    if (resumeAt > 1 && audio.currentTime < 0.5 && (!Number.isFinite(audio.duration) || resumeAt < audio.duration - 0.3)) {
      const applyResume = () => {
        if (audio.currentTime < 0.5 && resumeAt < (audio.duration || Infinity) - 0.3) {
          try { audio.currentTime = resumeAt } catch { /* metadata aún no lista */ }
        }
      }
      if (audio.readyState >= 1) applyResume()
      else audio.addEventListener('loadedmetadata', applyResume, { once: true })
    }
    audio.play()
      .then(() => {
        playerDiag('play_ok', { idx, ms: Date.now() - previewLoadAtRef.current, rs: audio.readyState })
        setPreviewPlaying(true)
        setPreviewBlocked(false)
        const item = queue[idx]
        const playKey = item?.save ? canonicalKeyFromTrackPlaySave(item.save) : null
        if (!skipNextPlayLogRef.current) {
          if (playKey) logTrackPlay(playKey)
          else if (item?.parkineoTrackId) logParkineoPlayOnce('track', item.parkineoTrackId)
        }
        skipNextPlayLogRef.current = false
        // Android: la siguiente pista se baja a memoria desde `timeupdate`
        // (≥ 1,5 s), no aquí, para que la actual tenga la red al arrancar.
        // iOS / Safari: el precalentamiento de siempre, en cuanto suena.
        if (!blobPrefetchSupported()) preloadNextPreview(queue, idx)
      })
      .catch((err: unknown) => {
        skipNextPlayLogRef.current = false
        setPreviewPlaying(false)
        // NotAllowedError = política de autoplay del navegador (link compartido
        // abierto en pestaña nueva, sin gesto previo). Mantenemos la cola
        // cargada y pedimos al usuario un tap en el overlay para arrancar.
        const name = (err && typeof err === 'object' && 'name' in err) ? (err as { name?: string }).name : ''
        playerDiag('play_err', { idx, name: name || 'unknown', ms: Date.now() - previewLoadAtRef.current, ...audioDiag(audio) })
        setPreviewBlocked(name === 'NotAllowedError')
      })
    // Watchdog de arranque: reintenta/salta si la pista no llega a sonar
    // (típico en background con la red throttleada al cambiar de tema).
    armPreviewStartWatchdog(idx)

    // mediaSession — titular, artwork (same-origin) y album/sello.
    // Se vuelve a aplicar en play()/playing y al bloquear la pantalla
    // (`now-playing-session`): iOS a menudo ignora el primer set.
    const m = queue[idx]
    applyNowPlaying({
      title: m.title || '',
      artist: m.artist,
      mixName: m.mixName,
      album: m.album,
      artworkUrl: m.artworkUrl,
    })
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = 'playing' } catch { /* no-op */ }
    }
  }, [advanceFromCurrentTrack, preloadNextPreview, armPreviewStartWatchdog, listenerOpts])

  // Mantén `loadAndPlayRef` apuntando a la versión más reciente; los
  // listeners del <audio> la usan vía la ref para no quedarse colgados
  // del closure inicial.
  useEffect(() => {
    loadAndPlayRef.current = loadAndPlayPreviewAt
  }, [loadAndPlayPreviewAt])

  // Sincroniza las refs espejo de cola e índice con el estado actual
  // para que `advanceFromCurrentTrack` siempre lea valores frescos.
  useEffect(() => { previewQueueRef.current = previewQueue }, [previewQueue])
  useEffect(() => { previewIndexRef.current = previewIndex }, [previewIndex])
  useEffect(() => { previewGroupKeyRef.current = previewGroupKey }, [previewGroupKey])
  useEffect(() => { previewDurationRef.current = previewDuration }, [previewDuration])

  // Mantén la lockscreen alineada con la pista actual (navegación Next.js
  // pisa `document.title`; iOS usa ese título si Media Session flaquea).
  useEffect(() => {
    if (previewQueue.length === 0) return
    const m = previewQueue[previewIndex]
    if (!m) return
    applyNowPlaying({
      title: m.title || '',
      artist: m.artist,
      mixName: m.mixName,
      album: m.album,
      artworkUrl: m.artworkUrl,
    })
  }, [previewQueue, previewIndex, pathname])

  useEffect(() => {
    if (mode !== 'mix' || !currentMix) return
    applyNowPlaying({
      title: currentMix.title,
      artist: currentMix.artist,
      album: currentMix.source === 'soundcloud' ? 'SoundCloud' : 'Optimal Breaks',
      artworkUrl: currentMix.imageUrl,
    })
  }, [mode, currentMix, pathname])

  const playPreviewQueue = useCallback((items: PreviewTrack[], startIndex = 0, groupKey?: string) => {
    if (!items.length) return
    const clampedIdx = Math.max(0, Math.min(items.length - 1, startIndex))
    const next = items[clampedIdx]
    const current = previewQueueRef.current[previewIndexRef.current]
    const audio = previewAudioRef.current
    // Aterrizaje de un enlace compartido: la cola pasa de 1 tema a la semana
    // entera. Mismo tema y misma URL → no recargar el <audio> (no corta ni
    // vuelve a 0:00) y no poner el progreso a cero.
    const sameSc =
      !!next &&
      !!current &&
      current.rowKey === next.rowKey &&
      !!previewItemSoundCloudUrl(current) &&
      previewItemSoundCloudUrl(current) === previewItemSoundCloudUrl(next)
    const sameTrack =
      sameSc ||
      (!!next &&
        !!current &&
        !!audio &&
        current.rowKey === next.rowKey &&
        !previewItemSoundCloudUrl(current) &&
        current.src === next.src &&
        previewSrcEquals(audio, next.src))

    // Preview excluye deck y mix: claim → el handler global para las
    // otras fuentes, y aquí mismo paramos deck/mix por si acaso.
    claimAudio('preview')
    if (audioRefA.current && playingA) { audioRefA.current.pause(); setPlayingA(false) }
    if (audioRefB.current && playingB) { audioRefB.current.pause(); setPlayingB(false) }
    if (currentMix) stopMixInternal()
    setMode('preview')
    setSessionActive(false)

    setPreviewQueue(items)
    setPreviewIndex(clampedIdx)
    setPreviewGroupKey(groupKey ?? null)
    if (sameTrack) {
      previewQueueRef.current = items
      previewIndexRef.current = clampedIdx
      preloadNextPreview(items, clampedIdx)
      return
    }
    setPreviewProgress(0)
    setPreviewDuration(0)
    loadAndPlayPreviewAt(items, clampedIdx)
  }, [playingA, playingB, currentMix, stopMixInternal, loadAndPlayPreviewAt, preloadNextPreview])

  // La barra vive en estado de React: un refresco la borra y el <audio> de
  // módulo puede seguir sonando sin controles. Guardamos la cola y, al montar
  // el motor, la volvemos a pintar. `pagehide` (documento que se va, no bfcache)
  // pausa el elemento para que no quede huérfano en la página nueva.
  const previewRestoredRef = useRef(false)
  useEffect(() => {
    if (!previewRestoredRef.current) {
      const saved = readPreviewSession()
      if (saved && previewQueueRef.current.length === 0) {
        const id = window.setTimeout(() => {
          previewRestoredRef.current = true
          if (saved.playing) {
            pendingRestoreTimeRef.current = saved.currentTime
            skipNextPlayLogRef.current = true
            playPreviewQueue(saved.items, saved.index, saved.groupKey ?? undefined)
            return
          }
          const idx = saved.index
          previewQueueRef.current = saved.items
          previewIndexRef.current = idx
          previewGroupKeyRef.current = saved.groupKey
          setPreviewQueue(saved.items)
          setPreviewIndex(idx)
          setPreviewGroupKey(saved.groupKey)
          setMode('preview')
          const item = saved.items[idx]
          const audio = getSharedPreviewAudio()
          previewAudioRef.current = audio
          if (item?.src && !previewItemSoundCloudUrl(item) && !previewSrcEquals(audio, item.src)) {
            audio.src = item.src
          }
          if (saved.currentTime > 1) {
            try { audio.currentTime = saved.currentTime } catch { /* sin metadata */ }
          }
        }, 0)
        return () => window.clearTimeout(id)
      }
      previewRestoredRef.current = true
    }
    if (previewQueue.length === 0) {
      clearPreviewSession()
      return
    }
    const audio = previewAudioRef.current
    writePreviewSession({
      items: previewQueue,
      index: previewIndex,
      groupKey: previewGroupKey,
      currentTime: audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
      playing: previewPlaying,
    })
  }, [previewQueue, previewIndex, previewGroupKey, previewPlaying, playPreviewQueue])

  useEffect(() => {
    const onPageHide = (e: PageTransitionEvent) => {
      pageLeavingRef.current = !e.persisted
      const q = previewQueueRef.current
      const audio = getSharedPreviewAudio()
      if (q.length > 0) {
        writePreviewSession({
          items: q,
          index: previewIndexRef.current,
          groupKey: previewGroupKeyRef.current,
          currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
          playing: !audio.paused && !previewUserPausedRef.current,
        })
      }
      if (e.persisted) return
      pauseSharedPlayback()
    }
    window.addEventListener('pagehide', onPageHide)
    return () => window.removeEventListener('pagehide', onPageHide)
  }, [])

  // Ampliación de cola SIN tocar el <audio>. Caso: enlace compartido — el
  // receptor toca el emergente y suena el tema suelto; cuando ChartView baja la
  // semana/año, la cola pasa a ser la sección entera con ese mismo tema en su
  // posición. Nada de pause/src/play/progreso/watchdog/claimAudio/logTrackPlay:
  // el audio que suena (o está en pausa, si el usuario pausó) no se entera.
  // Si el `src` del item difiere del que suena, se conserva el que suena.
  const extendPreviewQueue = useCallback((items: PreviewTrack[], index: number, groupKey?: string) => {
    if (!items.length) return
    const idx = Math.max(0, Math.min(items.length - 1, index))
    const current = previewQueueRef.current[previewIndexRef.current]
    const next = items[idx]
    if (!current || !next || current.rowKey !== next.rowKey) return
    let queue = items
    const curSc = previewItemSoundCloudUrl(current)
    const nextSc = previewItemSoundCloudUrl(next)
    if (curSc && curSc === nextSc) {
      /* misma pista SC */
    } else if (next.src !== current.src) {
      queue = items.slice()
      queue[idx] = { ...next, src: current.src }
    }
    previewQueueRef.current = queue
    previewIndexRef.current = idx
    setPreviewQueue(queue)
    setPreviewIndex(idx)
    setPreviewGroupKey(groupKey ?? null)
    preloadNextPreview(queue, idx)
  }, [preloadNextPreview])

  const togglePreviewRef = useRef<(() => void) | null>(null)

  // Play / pause EXPLÍCITOS para la pantalla de bloqueo y los auriculares.
  // Antes ambos handlers llamaban a `togglePreview`: si el SO ya había
  // pausado el audio y llegaba un «pause», la música se reanudaba.
  const resumePreview = useCallback(() => {
    const a = previewAudioRef.current
    if (!a || previewQueueRef.current.length === 0) return
    if (!a.paused) return
    togglePreviewRef.current?.()
  }, [])

  const pausePreview = useCallback(() => {
    const a = previewAudioRef.current
    if (!a || previewQueueRef.current.length === 0) return
    if (a.paused) {
      setPreviewPlaying(false)
      return
    }
    togglePreviewRef.current?.()
  }, [])

  const togglePreview = useCallback(() => {
    if (previewQueue.length === 0) return

    const m = previewQueueRef.current[previewIndexRef.current]
    const scUrl = previewItemSoundCloudUrl(m)
    if (scUrl && previewSoundCloudRef.current) {
      if (previewPlaying) {
        previewUserPausedRef.current = true
        scHandleRef.current?.pause()
        setPreviewPlaying(false)
        if ('mediaSession' in navigator) {
          try { navigator.mediaSession.playbackState = 'paused' } catch { /* no-op */ }
        }
      } else {
        stopAllYouTube()
        broadcastPlaybackClaim()
        previewUserPausedRef.current = false
        previewInterruptedRef.current = false
        previewSystemPausedRef.current = false
        scHandleRef.current?.play()
      }
      return
    }

    const a = previewAudioRef.current
    if (!a) return
    if (a.paused) {
      stopAllYouTube()
      broadcastPlaybackClaim()
      // Cola restaurada tras recargar (o heredada de otro montaje del motor):
      // este motor aún no tiene listeners en el <audio>. Con el mismo src,
      // `loadAndPlayPreviewAt` los engancha y reanuda donde estaba.
      if (!wiredAudioElsRef.current.has(a)) {
        loadAndPlayPreviewAt(previewQueueRef.current, previewIndexRef.current)
        return
      }
      previewUserPausedRef.current = false
      // Acción explícita del usuario: recupera el foco de audio, olvida la
      // interrupción previa (otra app) para que el keeper vuelva a operar.
      previewInterruptedRef.current = false
      previewSystemPausedRef.current = false
      a.play().then(() => {
        setPreviewPlaying(true)
        setPreviewBlocked(false)
        // Reanudar tras una pausa no es otra escucha: el tema ya se contó al arrancar.
        refreshNowPlaying()
        if ('mediaSession' in navigator) {
          try { navigator.mediaSession.playbackState = 'playing' } catch { /* no-op */ }
        }
      }).catch(() => {})
    } else {
      previewUserPausedRef.current = true
      a.pause()
      setPreviewPlaying(false)
      if ('mediaSession' in navigator) {
        try { navigator.mediaSession.playbackState = 'paused' } catch { /* no-op */ }
      }
    }
  }, [previewQueue.length, previewPlaying, loadAndPlayPreviewAt])

  useEffect(() => { togglePreviewRef.current = togglePreview }, [togglePreview])

  const stopPreview = useCallback(() => {
    stopPreviewInternal()
    setMode((m) => (m === 'preview' ? 'idle' : m))
  }, [stopPreviewInternal])

  // El admin quitó un tema: si era el que sonaba, se para; si estaba más
  // adelante en la cola, se saca y sigue el que ya estaba sonando.
  useEffect(() => {
    const matches = (item: PreviewTrack, play: string): boolean => {
      const parsed = parsePlayParam(play)
      if (!parsed || parsed.kind === 'legacy') return false
      if (parsed.kind === 'track' || parsed.kind === 'vinyl') {
        const source = parsed.kind === 'vinyl' ? 'vinyl' : parsed.source
        if (item.save?.mode === 'ref') {
          if (item.save.source === source && item.save.trackId === parsed.id) return true
          if (item.save.relatedRefs?.some((r) => r.source === source && r.id === parsed.id)) return true
        }
        if (item.share?.mode === 'chart' && parsed.kind === 'track'
          && item.share.source === parsed.source && item.share.trackId === parsed.id) return true
        if (item.rowKey === `chart-row-${parsed.id}` || item.rowKey === `nr-${parsed.id}`
          || item.rowKey === `chart-vinyl-row-${parsed.id}`
          || item.domId === `chart-row-${parsed.id}` || item.domId === `nr-row-${parsed.id}`
          || item.domId === `chart-vinyl-row-${parsed.id}`) return true
        return false
      }
      const urls = [
        item.save?.mode === 'ref' ? item.save.canonicalUrl : null,
        item.save?.mode === 'url' ? (item.save.canonicalUrl || item.save.externalUrl) : null,
        item.share?.mode === 'url' ? item.share.externalUrl : null,
        item.share?.mode === 'path' ? item.share.path : null,
      ]
      if (item.save?.mode === 'url' && item.save.externalTrackId === parsed.id) return true
      return urls.some((u) => extractBeatportTrackId(u) === parsed.id || (!!u && u.includes(`beatport:${parsed.id}`)))
    }
    const onRemoved = (event: Event) => {
      const play = playFromTrackRemovedEvent(event)
      if (!play) return
      const queue = previewQueueRef.current
      if (!queue.length) return
      const current = queue[previewIndexRef.current]
      if (current && matches(current, play)) {
        stopPreview()
        return
      }
      if (!queue.some((item) => matches(item, play))) return
      const next = queue.filter((item) => !matches(item, play))
      const idx = next.findIndex((item) => item.rowKey === current?.rowKey)
      if (!next.length || idx < 0) {
        stopPreview()
        return
      }
      previewQueueRef.current = next
      previewIndexRef.current = idx
      setPreviewQueue(next)
      setPreviewIndex(idx)
    }
    window.addEventListener(TRACK_REMOVED_EVENT, onRemoved)
    return () => window.removeEventListener(TRACK_REMOVED_EVENT, onRemoved)
  }, [stopPreview])

  // Siguiente / anterior leyendo cola e índice de las refs. Antes el
  // `loadAndPlayPreviewAt` iba DENTRO del updater de `setPreviewIndex`: los
  // updaters deben ser puros (React puede re-ejecutarlos; en desarrollo con
  // StrictMode se reproducía dos veces).
  const previewNext = useCallback(() => {
    const q = previewQueueRef.current
    const next = previewIndexRef.current + 1
    if (next >= q.length) return
    previewIndexRef.current = next
    setPreviewIndex(next)
    loadAndPlayPreviewAt(q, next)
  }, [loadAndPlayPreviewAt])

  const previewPrev = useCallback(() => {
    const q = previewQueueRef.current
    const next = previewIndexRef.current - 1
    if (next < 0 || next >= q.length) return
    previewIndexRef.current = next
    setPreviewIndex(next)
    loadAndPlayPreviewAt(q, next)
  }, [loadAndPlayPreviewAt])

  const seekPreviewToRatio = useCallback((ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio))
    if (previewSoundCloudRef.current && scHandleRef.current) {
      const d = previewDurationRef.current || 1
      scHandleRef.current.seekTo(clamped * d * 1000)
      setPreviewProgress(clamped * d)
      return
    }
    const a = previewAudioRef.current
    if (!a || !a.duration) return
    a.currentTime = clamped * a.duration
    setPreviewProgress(a.currentTime)
  }, [])

  // Tick de progreso de la preview (rAF, solo mientras sea el modo activo).
  // Throttled a ~120 ms — ver la nota larga del rAF del deck arriba: si
  // hacemos `setPreviewProgress` cada frame, todos los consumidores del
  // context se re-renderizan a 60 fps y las transiciones de `next/link`
  // no llegan nunca a commitear (el menú "no funciona" hasta pulsar STOP).
  // 8 fps es más que suficiente para una barra de progreso y elimina por
  // completo la avalancha de re-renders contra la transición de Next.
  useEffect(() => {
    if (previewQueue.length === 0) return
    let cancelled = false
    let lastFlush = 0
    const PREVIEW_FLUSH_MS = 120
    const tick = (time: number) => {
      if (cancelled) return
      // SoundCloud no usa el <audio>: si lo leemos, pisamos el progreso del widget a 0:00.
      if (previewSoundCloudRef.current) {
        previewRafRef.current = requestAnimationFrame(tick)
        return
      }
      const a = previewAudioRef.current
      if (a && a.duration && Number.isFinite(a.duration) && time - lastFlush >= PREVIEW_FLUSH_MS) {
        lastFlush = time
        // setState con el mismo valor hace bail-out en React, así que no
        // pasa nada por incluir duration y playing aunque casi nunca cambien.
        setPreviewProgress(a.currentTime)
        setPreviewDuration(a.duration)
        setPreviewPlaying(!a.paused && !a.ended)
      }
      previewRafRef.current = requestAnimationFrame(tick)
    }
    previewRafRef.current = requestAnimationFrame(tick)
    return () => { cancelled = true; cancelAnimationFrame(previewRafRef.current) }
  }, [previewQueue.length, previewIndex])

  // Espejo de `previewBlocked` para los watchdogs/keepers (que viven en
  // listeners y timers sin re-suscribirse a cada render).
  useEffect(() => { previewBlockedRef.current = previewBlocked }, [previewBlocked])

  // Keeper de la cola en segundo plano.
  // el SO pausa el <audio> (pérdida de foco transitoria, throttling de red
  // entre pistas) o se pierde el `ended`. Este intervalo de baja frecuencia
  // (el SO lo degrada a ~1/min en background, suficiente) re-arranca la
  // reproducción SOLO cuando la pausa no fue del usuario, para que la lista
  // no se quede muerta hasta que el usuario desbloquee el móvil.
  useEffect(() => {
    if (previewQueue.length === 0) return
    const iv = window.setInterval(() => {
      if (previewUserPausedRef.current || previewBlockedRef.current) return
      // Si hay un embed (YouTube/SoundCloud) sonando, NO re-arrancar el
      // preview por encima: era una de las fuentes del "suenan dos cosas".
      if (getActiveYouTubePlayId()) return
      // Otra app tomó el foco de audio (WhatsApp, llamada…): NO insistir en
      // reanudar; nos quedamos en pausa como haría un reproductor de música.
      if (previewInterruptedRef.current) return
      const a = previewAudioRef.current
      if (!a || !a.getAttribute('src')) return
      if (a.ended) { playerDiag('keeper_advance', audioDiag(a)); advanceFromCurrentTrack(); return }
      if (a.paused && previewSystemPausedRef.current) {
        playerDiag('keeper_play', audioDiag(a))
        void a.play().catch(() => {
          // El foco es de otra app: back-off (deja de pelear en cada tick).
          previewInterruptedRef.current = true
        })
      }
    }, 10000)
    return () => window.clearInterval(iv)
  }, [previewQueue.length, advanceFromCurrentTrack])

  // Al volver a primer plano (desbloquear pantalla, volver a la pestaña):
  // si la cola debería estar sonando y el SO la dejó pausada o se comió el
  // `ended` final, recupera inmediatamente sin esperar al keeper.
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden) {
        if (!previewHiddenAtRef.current) previewHiddenAtRef.current = Date.now()
        return
      }
      previewHiddenAtRef.current = 0
      if (previewQueueRef.current.length === 0) return
      playerDiag('visible_state', {
        idx: previewIndexRef.current,
        user: previewUserPausedRef.current,
        blocked: previewBlockedRef.current,
        interrupted: previewInterruptedRef.current,
        attempts: previewStartAttemptsRef.current,
        ...audioDiag(previewAudioRef.current),
      })
      if (previewUserPausedRef.current || previewBlockedRef.current) return
      // Un embed activo (YouTube/SoundCloud) tiene prioridad: no auto-reanudar
      // el preview encima al volver del background.
      if (getActiveYouTubePlayId()) return
      const a = previewAudioRef.current
      if (!a || !a.getAttribute('src')) return
      if (a.ended) { advanceFromCurrentTrack(); return }
      // Si otra app nos interrumpió (nota de voz de WhatsApp, una llamada…),
      // NO revivas la música al volver: el usuario decide con play. Sí
      // reanudamos las pausas benignas del SO (throttling / lock sin que
      // otra fuente sonara), que nunca marcan `previewInterruptedRef`.
      if (previewInterruptedRef.current) return
      if (a.paused) { void a.play().catch(() => { /* no-op */ }); return }
      // «Suena» según el elemento pero no ha llegado ni un byte: el SO cortó
      // la red al cambiar de pista con la pantalla bloqueada (la siguiente no
      // estaba aún en memoria) y el socket murió sin `error`. Antes el usuario
      // tenía que dar pause + play. Reasignar el src relanza la carga y, como
      // el elemento ya sonó en un gesto, el `play()` está permitido. Solo
      // Android: en iOS la carga la lleva el sistema y no se toca.
      if (
        blobPrefetchSupported() &&
        previewStartAttemptsRef.current >= 1 &&
        a.readyState < 2 &&
        a.currentTime < 0.5 &&
        !a.error
      ) {
        const attr = a.getAttribute('src')
        if (!attr) return
        previewStartAttemptsRef.current = 0
        playerDiag('nudge', { idx: previewIndexRef.current })
        try { a.src = attr } catch { /* no-op */ }
        void a.play().catch(() => { /* no-op */ })
        armPreviewStartWatchdog(previewIndexRef.current)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [advanceFromCurrentTrack, armPreviewStartWatchdog])

  // Media Session handlers específicos de preview.
  //
  // IMPORTANTE: en iOS (y en algunos Android) la pantalla de bloqueo
  // muestra `seekbackward`/`seekforward` (±10 s) cuando están registrados,
  // *a costa* de ocultar `previoustrack`/`nexttrack`. Como aquí la cola
  // tiene varias canciones, preferimos prev/next y explícitamente
  // **ponemos a null** los de seek para que el SO muestre los botones
  // de pista.
  useEffect(() => {
    if (previewQueue.length === 0) return
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.setActionHandler('play', () => { playerDiag('ms_play'); resumePreview() })
    navigator.mediaSession.setActionHandler('pause', () => { playerDiag('ms_pause'); pausePreview() })
    navigator.mediaSession.setActionHandler('previoustrack', () => { playerDiag('ms_prev'); previewPrev() })
    navigator.mediaSession.setActionHandler('nexttrack', () => { playerDiag('ms_next'); previewNext() })
    try { navigator.mediaSession.setActionHandler('seekbackward', null) } catch { /* no-op */ }
    try { navigator.mediaSession.setActionHandler('seekforward', null) } catch { /* no-op */ }
    // `seekto` sí lo dejamos activo: permite al usuario arrastrar la
    // chincheta del progress en la lockscreen cuando el navegador la
    // pinta (Android Chrome), sin ocupar uno de los slots de botón.
    try {
      navigator.mediaSession.setActionHandler('seekto', (details: MediaSessionActionDetails) => {
        if (typeof details.seekTime !== 'number') return
        const dur = previewDuration || 1
        seekPreviewToRatio(Math.max(0, Math.min(1, details.seekTime / dur)))
      })
    } catch { /* seekto puede no estar soportado */ }
    return () => {
      // Limpieza al desmontar o al salir del preview: los handlers se
      // re-asignan desde `stopPreviewInternal` si corresponde.
    }
  }, [previewQueue.length, previewIndex, resumePreview, pausePreview, previewPrev, previewNext, seekPreviewToRatio, previewDuration])

  // Emite evento para BackToTop (compat con OB_CHART_PLAYALL_BAR_EVENT).
  useEffect(() => {
    if (typeof window === 'undefined') return
    window.dispatchEvent(
      new CustomEvent(OB_CHART_PLAYALL_BAR_EVENT, { detail: { visible: previewQueue.length > 0 } }),
    )
  }, [previewQueue.length])

  useEffect(() => { mixProgressRef.current = mixProgress }, [mixProgress])
  useEffect(() => { mixDurationRef.current = mixDuration }, [mixDuration])

  // === Media Session action handlers (mix) ===
  // play/pause EXPLÍCITOS: antes ambos llamaban a toggle y, si el estado
  // estaba desfasado (pausa del SO), el «pause» de la pantalla de bloqueo
  // reanudaba la música. Tampoco se re-registran en cada tick de progreso.
  useEffect(() => {
    if (mode !== 'mix' || !('mediaSession' in navigator)) return

    navigator.mediaSession.setActionHandler('play', () => resumeMix())
    navigator.mediaSession.setActionHandler('pause', () => pauseMix())
    try { navigator.mediaSession.setActionHandler('previoustrack', null) } catch { /* no-op */ }
    try { navigator.mediaSession.setActionHandler('nexttrack', null) } catch { /* no-op */ }
    navigator.mediaSession.setActionHandler('seekbackward', () => {
      const d = mixDurationRef.current || 1
      seekMixToRatio(Math.max(0, (mixProgressRef.current - 10) / d))
    })
    navigator.mediaSession.setActionHandler('seekforward', () => {
      const d = mixDurationRef.current || 1
      seekMixToRatio(Math.min(1, (mixProgressRef.current + 10) / d))
    })
  }, [mode, resumeMix, pauseMix, seekMixToRatio])

  // === SC Widget callbacks ===
  // READY no significa «sonando»: si el navegador bloquea el autoplay del
  // iframe (habitual en iOS), antes la barra mostraba «pausa» sin sonido.
  // El estado real llega con los eventos PLAY/PAUSE del widget.
  const handleScReady = useCallback(() => {
    setMixError(false)
  }, [])

  const handleScError = useCallback(() => {
    // En preview el widget dispara ERROR al montar el iframe aunque el audio
    // siga. Ese error abría «Toca para escuchar» y congelaba la barra.
    if (previewSoundCloudRef.current) return
    setMixPlaying(false)
    setMixError(true)
  }, [])

  const handleScProgress = useCallback((posMs: number, durMs: number) => {
    if (previewSoundCloudRef.current) {
      setPreviewProgress(posMs / 1000)
      setPreviewDuration(durMs / 1000)
      return
    }
    setMixProgress(posMs / 1000)
    setMixDuration(durMs / 1000)
  }, [])

  const handleScFinish = useCallback(() => {
    if (previewSoundCloudRef.current && previewQueueRef.current.length > 0) {
      previewAdvancedRef.current = false
      setPreviewPlaying(false)
      advanceFromCurrentTrack()
      return
    }
    setMixPlaying(false)
    setMode((m) => (m === 'mix' ? 'idle' : m))
    setCurrentMix(null)
    setScTrackUrl(null)
    clearNowPlaying()
  }, [advanceFromCurrentTrack])

  const handleScPause = useCallback(() => {
    if (previewSoundCloudRef.current) {
      setPreviewPlaying(false)
      return
    }
    setMixPlaying(false)
  }, [])

  const handleScPlay = useCallback(() => {
    if (previewSoundCloudRef.current) {
      setPreviewPlaying(true)
      setPreviewBlocked(false)
      const m = previewQueueRef.current[previewIndexRef.current]
      const playKey = m?.save ? canonicalKeyFromTrackPlaySave(m.save) : null
      if (skipNextPlayLogRef.current) {
        skipNextPlayLogRef.current = false
        if (playKey) previewScLoggedKeyRef.current = playKey
      } else if (playKey && previewScLoggedKeyRef.current !== playKey) {
        previewScLoggedKeyRef.current = playKey
        logTrackPlay(playKey)
      }
      refreshNowPlaying()
      if ('mediaSession' in navigator) {
        try { navigator.mediaSession.playbackState = 'playing' } catch { /* no-op */ }
      }
      return
    }
    setMixPlaying(true)
    setMixError(false)
    logMixPlayOnce()
    refreshNowPlaying()
  }, [logMixPlayOnce])

  const handleScHandleRef = useCallback((h: SoundCloudWidgetHandle | null) => {
    scHandleRef.current = h
  }, [])

  // === Deck Media Session: lockscreen metadata + controls ===
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    if (mode === 'deck' && sessionActive && (playingA || playingB)) {
      const t = crossfader < 50 ? trackA : trackB
      applyNowPlaying({
        title: t.title,
        artist: t.artist,
        album: 'OB Deck',
      })
      navigator.mediaSession.setActionHandler('play', () => {
        if (audioCtxRef.current?.state === 'suspended') audioCtxRef.current.resume()
        togglePlay()
      })
      navigator.mediaSession.setActionHandler('pause', () => togglePlay())
      navigator.mediaSession.setActionHandler('previoustrack', () => switchTrack(-1))
      navigator.mediaSession.setActionHandler('nexttrack', () => switchTrack(1))
    } else if (mode !== 'mix' && mode !== 'preview') {
      // OJO: en modo 'preview' la Media Session la gestiona el bloque de
      // preview (applyNowPlaying en loadAndPlayPreviewAt + handlers en su
      // effect). Antes este else limpiaba metadata/handlers también con
      // mode==='preview' (este effect corre después), dejando la lockscreen
      // de iOS huérfana: sin título, botones muertos o apuntando a otra sesión.
      clearNowPlaying()
      navigator.mediaSession.setActionHandler('play', null)
      navigator.mediaSession.setActionHandler('pause', null)
      navigator.mediaSession.setActionHandler('previoustrack', null)
      navigator.mediaSession.setActionHandler('nexttrack', null)
    }
  }, [mode, sessionActive, playingA, playingB, crossfader, trackA, trackB, togglePlay, switchTrack])

  // === Global audio exclusion: only ONE player audible at a time ===
  // Fuentes reconocidas:
  //  - 'deck' / 'mix'        → parte del provider (DJ deck y mixes).
  //  - 'preview'             → reproductor global de previews.
  //  - 'chart-*', 'beatport-top', 'my-tracks' → aliases retrocompatibles
  //                                              que equivalen a 'preview'.
  useEffect(() => {
    const handler = (e: Event) => {
      stopAllYouTube()
      const src = (e as CustomEvent).detail?.source as AudioClaimSource | undefined
      // El deck y el mix se excluyen mutuamente con preview
      if (src === 'deck' || src === 'mix') {
        // → parar preview
        if (previewQueue.length > 0) stopPreviewInternal()
        setMode((m) => (m === 'preview' ? 'idle' : m))
        return
      }
      if (src === 'comic' || src === 'guide') {
        if (previewQueue.length > 0) stopPreviewInternal()
        setMode((m) => (m === 'preview' ? 'idle' : m))
        if (playingA && audioRefA.current) { audioRefA.current.pause(); setPlayingA(false) }
        if (playingB && audioRefB.current) { audioRefB.current.pause(); setPlayingB(false) }
        if (currentMix) stopMixInternal()
        setSessionActive(false)
        return
      }
      // Cualquier otra cosa la tratamos como "preview" (inclusive los alias legacy):
      // → parar deck y mix, mantener preview.
      if (playingA && audioRefA.current) { audioRefA.current.pause(); setPlayingA(false) }
      if (playingB && audioRefB.current) { audioRefB.current.pause(); setPlayingB(false) }
      if (currentMix) stopMixInternal()
      setSessionActive(false)
    }
    window.addEventListener('ob-audio-claim', handler)
    return () => window.removeEventListener('ob-audio-claim', handler)
  }, [playingA, playingB, currentMix, stopMixInternal, previewQueue.length, stopPreviewInternal])

  // === Context value ===
  // OJO: aquí NO van los valores de alta frecuencia (progreso/duración/
  // rotaciones). Van en `progressValue` (DeckAudioProgressContext) para que
  // el tick de ~120 ms del rAF no re-renderice a TODOS los consumidores del
  // contexto principal (ChartView entero, TracksSection, Top 100…): eso
  // producía lag general de página durante la reproducción y retrasaba el
  // repintado del botón "+" de la barra al auto-avanzar de pista.
  const value = useMemo<DeckAudioContextValue>(
    () => ({
      dict,
      isPlaying,
      crossfader,
      setCrossfader,
      currentTrack,
      scratchingLeft,
      scratchingRight,
      sessionActive,
      initAudio,
      togglePlay,
      switchTrack,
      seekToRatio,
      handleScratchStart,
      handleScratchMove,
      handleScratchEnd,
      track,
      fmt,
      activeSide,
      trackA,
      trackB,
      switchTrackOnSide,
      togglePlaySide,
      mode,
      currentMix,
      mixPlaying,
      mixError,
      playMix,
      toggleMixPlayback,
      stopMix,
      seekMixToRatio,
      previewQueue,
      previewIndex,
      previewPlaying,
      previewGroupKey,
      previewBlocked,
      playPreviewQueue,
      extendPreviewQueue,
      togglePreview,
      stopPreview,
      previewNext,
      previewPrev,
      seekPreviewToRatio,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      dict,
      isPlaying,
      crossfader,
      currentTrack,
      scratchingLeft,
      scratchingRight,
      sessionActive,
      initAudio,
      togglePlay,
      switchTrack,
      seekToRatio,
      handleScratchStart,
      handleScratchMove,
      handleScratchEnd,
      track,
      fmt,
      trackIdxA, playingA,
      trackIdxB, playingB,
      activeSide,
      trackA,
      trackB,
      switchTrackOnSide,
      togglePlaySide,
      mode,
      currentMix,
      mixPlaying,
      mixError,
      playMix,
      toggleMixPlayback,
      stopMix,
      seekMixToRatio,
      previewQueue,
      previewIndex,
      previewPlaying,
      previewGroupKey,
      previewBlocked,
      playPreviewQueue,
      extendPreviewQueue,
      togglePreview,
      stopPreview,
      previewNext,
      previewPrev,
      seekPreviewToRatio,
    ]
  )

  // Valores de alta frecuencia: cambian en cada tick del rAF (~120 ms; las
  // rotaciones del deck a 60 fps). Solo los consumen las mini barras y el
  // deck de la portada vía `useDeckAudioProgress()`.
  const progressValue = useMemo<DeckAudioProgressValue>(
    () => ({
      progress,
      duration,
      deckA,
      deckB,
      leftRotation,
      rightRotation,
      mixProgress,
      mixDuration,
      previewProgress,
      previewDuration,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      progress,
      duration,
      trackIdxA, progressA, durationA, playingA,
      trackIdxB, progressB, durationB, playingB,
      leftRotation,
      rightRotation,
      mixProgress,
      mixDuration,
      previewProgress,
      previewDuration,
    ]
  )

  const showBar = mode !== 'idle' || sessionActive || previewQueue.length > 0

  // El wrapper reserva espacio bajo la página para que la última fila no
  // quede tapada por la barra fija. Antes era estático (4.75rem / 5rem) y
  // se quedaba corto en iPhones porque no contaba la `safe-area-inset-bottom`
  // de la home-bar. Con calc() incluimos esa zona segura más los mismos
  // 10px de colchón que añade el reproductor a su `paddingBottom`.
  const wrapperPb = showBar
    ? 'pb-[calc(4.75rem+env(safe-area-inset-bottom,0px)+10px)] sm:pb-[calc(5rem+env(safe-area-inset-bottom,0px)+10px)]'
    : undefined

  const overlays = useMemo(
    () => (
      <>
        <MiniDeckBar lang={lang} />
        <PreviewAutoplayOverlay lang={lang} />
        {scTrackUrl && (
          <SoundCloudWidget
            key={scNonce}
            trackUrl={scTrackUrl}
            onError={handleScError}
            onReady={handleScReady}
            onPlay={handleScPlay}
            onPause={handleScPause}
            onFinish={handleScFinish}
            onProgress={handleScProgress}
            handleRef={handleScHandleRef}
          />
        )}
      </>
    ),
    [
      lang,
      scTrackUrl,
      scNonce,
      handleScReady,
      handleScPlay,
      handleScPause,
      handleScFinish,
      handleScProgress,
      handleScHandleRef,
      handleScError,
    ],
  )

  useLayoutEffect(() => {
    if (!engineOnly || !onBind) return
    onBind({ value, progress: progressValue, wrapperPb, overlays })
  }, [engineOnly, onBind, value, progressValue, wrapperPb, overlays])

  if (engineOnly) return null

  return (
    <DeckAudioContext.Provider value={value}>
      <DeckAudioProgressContext.Provider value={progressValue}>
        <div className={wrapperPb}>{children}</div>
        {overlays}
      </DeckAudioProgressContext.Provider>
    </DeckAudioContext.Provider>
  )
}
