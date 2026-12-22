// ============================================
// OPTIMAL BREAKS — User Hooks
// Favorites, sightings, attendance, ratings
// ============================================

'use client'

import { useCallback, useEffect, useState } from 'react'
import { createBrowserSupabase } from '@/lib/supabase'
import { useAuth } from '@/components/AuthProvider'
import type { ProfileRow, BreakbeatProfileRow, BreakbeatProfileStats } from '@/types/database'

// Tipos manuales: Insert/Omit no encajan con `GenericTable` de supabase-js → mutaciones inferidas como `never`; el runtime es correcto.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const supabase: any = createBrowserSupabase()

// =============================================
// FAVORITE ARTISTS
// =============================================
export function useFavoriteArtists() {
  const { user } = useAuth()
  const [favorites, setFavorites] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    if (!user) { setFavorites([]); setLoading(false); return }
    const { data } = await supabase.from('favorite_artists').select('artist_id').eq('user_id', user.id)
    setFavorites(data?.map((d: { artist_id: string }) => d.artist_id) || [])
    setLoading(false)
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al cambiar de usuario
  useEffect(() => { fetch() }, [fetch])

  const toggle = async (artistId: string) => {
    if (!user) return
    if (favorites.includes(artistId)) {
      await supabase.from('favorite_artists').delete().eq('user_id', user.id).eq('artist_id', artistId)
      setFavorites((f) => f.filter((id) => id !== artistId))
    } else {
      await supabase.from('favorite_artists').insert({ user_id: user.id, artist_id: artistId })
      setFavorites((f) => [...f, artistId])
    }
  }

  return { favorites, loading, toggle, isFavorite: (id: string) => favorites.includes(id), refetch: fetch }
}

// =============================================
// FAVORITE LABELS
// =============================================
export function useFavoriteLabels() {
  const { user } = useAuth()
  const [favorites, setFavorites] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    if (!user) { setFavorites([]); setLoading(false); return }
    const { data } = await supabase.from('favorite_labels').select('label_id').eq('user_id', user.id)
    setFavorites(data?.map((d: { label_id: string }) => d.label_id) || [])
    setLoading(false)
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al cambiar de usuario
  useEffect(() => { fetch() }, [fetch])

  const toggle = async (labelId: string) => {
    if (!user) return
    if (favorites.includes(labelId)) {
      await supabase.from('favorite_labels').delete().eq('user_id', user.id).eq('label_id', labelId)
      setFavorites((f) => f.filter((id) => id !== labelId))
    } else {
      await supabase.from('favorite_labels').insert({ user_id: user.id, label_id: labelId })
      setFavorites((f) => [...f, labelId])
    }
  }

  return { favorites, loading, toggle, isFavorite: (id: string) => favorites.includes(id), refetch: fetch }
}

// =============================================
// SAVED MIXES
// =============================================
export function useSavedMixes() {
  const { user } = useAuth()
  const [saved, setSaved] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    if (!user) { setSaved([]); setLoading(false); return }
    const { data } = await supabase.from('saved_mixes').select('mix_id').eq('user_id', user.id)
    setSaved(data?.map((d: { mix_id: string }) => d.mix_id) || [])
    setLoading(false)
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al cambiar de usuario
  useEffect(() => { fetch() }, [fetch])

  const toggle = async (mixId: string) => {
    if (!user) return
    if (saved.includes(mixId)) {
      await supabase.from('saved_mixes').delete().eq('user_id', user.id).eq('mix_id', mixId)
      setSaved((s) => s.filter((id) => id !== mixId))
    } else {
      await supabase.from('saved_mixes').insert({ user_id: user.id, mix_id: mixId })
      setSaved((s) => [...s, mixId])
    }
  }

  return { saved, loading, toggle, isSaved: (id: string) => saved.includes(id), refetch: fetch }
}

// =============================================
// FAVORITE EVENTS (corazón; independiente de event_attendance)
// =============================================
export function useFavoriteEvents() {
  const { user } = useAuth()
  const [favorites, setFavorites] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    if (!user) { setFavorites([]); setLoading(false); return }
    const { data } = await supabase.from('favorite_events').select('event_id').eq('user_id', user.id)
    setFavorites(data?.map((d: { event_id: string }) => d.event_id) || [])
    setLoading(false)
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al cambiar de usuario
  useEffect(() => { fetch() }, [fetch])

  const toggle = async (eventId: string) => {
    if (!user) return
    if (favorites.includes(eventId)) {
      await supabase.from('favorite_events').delete().eq('user_id', user.id).eq('event_id', eventId)
      setFavorites((f) => f.filter((id) => id !== eventId))
    } else {
      await supabase.from('favorite_events').insert({ user_id: user.id, event_id: eventId })
      setFavorites((f) => [...f, eventId])
    }
  }

  return { favorites, loading, toggle, isFavorite: (id: string) => favorites.includes(id), refetch: fetch }
}

// =============================================
// EVENT ATTENDANCE
// =============================================
type AttendanceStatus = 'wishlist' | 'attending' | 'attended' | null

export function useEventAttendance() {
  const { user } = useAuth()
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>({})
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    if (!user) { setAttendance({}); setLoading(false); return }
    const { data } = await supabase.from('event_attendance').select('event_id, status').eq('user_id', user.id)
    const map: Record<string, AttendanceStatus> = {}
    data?.forEach((d: { event_id: string; status: AttendanceStatus }) => { map[d.event_id] = d.status })
    setAttendance(map)
    setLoading(false)
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al cambiar de usuario
  useEffect(() => { fetch() }, [fetch])

  const setStatus = async (eventId: string, status: AttendanceStatus) => {
    if (!user) return
    if (status === null) {
      await supabase.from('event_attendance').delete().eq('user_id', user.id).eq('event_id', eventId)
      setAttendance((a) => { const n = { ...a }; delete n[eventId]; return n })
    } else {
      await supabase.from('event_attendance').upsert(
        { user_id: user.id, event_id: eventId, status },
        { onConflict: 'user_id,event_id' }
      )
      setAttendance((a) => ({ ...a, [eventId]: status }))
    }
  }

  return { attendance, loading, setStatus, getStatus: (id: string): AttendanceStatus => attendance[id] || null, refetch: fetch }
}

// =============================================
// ARTIST SIGHTINGS
// =============================================
export interface Sighting {
  id: string
  artist_id: string
  seen_at: string | null
  venue: string
  city: string
  country: string
  event_name: string
  notes: string
  rating: number
  /** Rellenado al listar (join vía segunda query) */
  artist_name?: string
  artist_slug?: string
}

export function useArtistSightings() {
  const { user } = useAuth()
  const [sightings, setSightings] = useState<Sighting[]>([])
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    if (!user) { setSightings([]); setLoading(false); return }
    const { data } = await supabase.from('artist_sightings').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
    const rows = (data as Sighting[]) || []
    const artistIds = Array.from(new Set(rows.map((r) => r.artist_id).filter(Boolean)))
    const nameById: Record<string, { name: string; slug: string }> = {}
    if (artistIds.length) {
      const { data: artists } = await supabase.from('artists').select('id, name, slug').in('id', artistIds)
      artists?.forEach((a: { id: string; name: string; slug: string }) => {
        nameById[a.id] = { name: a.name, slug: a.slug }
      })
    }
    setSightings(
      rows.map((r) => ({
        ...r,
        artist_name: nameById[r.artist_id]?.name,
        artist_slug: nameById[r.artist_id]?.slug,
      }))
    )
    setLoading(false)
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al cambiar de usuario
  useEffect(() => { fetch() }, [fetch])

  const add = async (sighting: Omit<Sighting, 'id'>) => {
    if (!user) return false
    const payload = {
      user_id: user.id,
      artist_id: sighting.artist_id,
      seen_at: sighting.seen_at || null,
      venue: sighting.venue ?? '',
      city: sighting.city ?? '',
      country: sighting.country ?? '',
      event_name: sighting.event_name ?? '',
      notes: sighting.notes ?? '',
      rating: sighting.rating,
    }
    const { error } = await supabase.from('artist_sightings').insert(payload)
    if (error) {
      console.error('[artist_sightings insert]', error)
      return false
    }
    await fetch()
    return true
  }

  const remove = async (id: string) => {
    if (!user) return
    await supabase.from('artist_sightings').delete().eq('id', id).eq('user_id', user.id)
    setSightings((s) => s.filter((sight) => sight.id !== id))
  }

  return { sightings, loading, add, remove, refetch: fetch }
}

// =============================================
// EVENT RATINGS
// =============================================
export type EventRatingSummary = {
  rating: number
  review: string
  attended_at: string | null
  venue: string
  city: string
  country: string
}

export type EventRatingSave = {
  rating: number
  review?: string
  attended_at?: string | null
  venue?: string
  city?: string
  country?: string
}

export function useEventRatings() {
  const { user } = useAuth()
  const [ratings, setRatings] = useState<Record<string, EventRatingSummary>>({})
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    if (!user) { setRatings({}); setLoading(false); return }
    const { data } = await supabase
      .from('event_ratings')
      .select('event_id, rating, review, attended_at, venue, city, country')
      .eq('user_id', user.id)
    const map: Record<string, EventRatingSummary> = {}
    data?.forEach((d: {
      event_id: string
      rating: number
      review: string | null
      attended_at: string | null
      venue: string | null
      city: string | null
      country: string | null
    }) => {
      map[d.event_id] = {
        rating: d.rating,
        review: d.review || '',
        attended_at: d.attended_at ?? null,
        venue: d.venue || '',
        city: d.city || '',
        country: d.country || '',
      }
    })
    setRatings(map)
    setLoading(false)
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al cambiar de usuario
  useEffect(() => { fetch() }, [fetch])

  const rate = async (eventId: string, data: EventRatingSave) => {
    if (!user) return { error: new Error('Not signed in') }
    const payload = {
      user_id: user.id,
      event_id: eventId,
      rating: data.rating,
      review: data.review ?? '',
      attended_at: data.attended_at?.trim() ? data.attended_at.trim() : null,
      venue: data.venue ?? '',
      city: data.city ?? '',
      country: data.country ?? '',
    }
    const { error } = await supabase.from('event_ratings').upsert(payload, { onConflict: 'user_id,event_id' })
    if (error) return { error: new Error(error.message) }
    setRatings((r) => ({
      ...r,
      [eventId]: {
        rating: payload.rating,
        review: payload.review,
        attended_at: payload.attended_at,
        venue: payload.venue,
        city: payload.city,
        country: payload.country,
      },
    }))
    return { error: null }
  }

  return { ratings, loading, rate, getRating: (id: string) => ratings[id] || null, refetch: fetch }
}

// =============================================
// UNIFIED FAVORITE TOGGLE
// Single hook for FavoriteButton across all entity types
// =============================================
export type FavoriteType = 'artist' | 'label' | 'event' | 'mix' | 'parkineo'

const FAV_CONFIG: Record<FavoriteType, { table: string; column: string }> = {
  artist: { table: 'favorite_artists', column: 'artist_id' },
  label: { table: 'favorite_labels', column: 'label_id' },
  event: { table: 'favorite_events', column: 'event_id' },
  mix: { table: 'saved_mixes', column: 'mix_id' },
  parkineo: { table: 'favorite_parkineo', column: 'session_id' },
}

// Almacén compartido de favoritos por tipo (a nivel de módulo).
// ANTES: cada <FavoriteButton> lanzaba SU PROPIA consulta a Supabase al
// montarse. En /mixes, /events, /artists o /labels eso eran N peticiones por
// visita de un usuario logueado (una por tarjeta), creciendo con el catálogo.
// AHORA: una sola consulta por tipo y usuario (todos sus ids), compartida por
// todos los botones; los cambios se propagan al instante a todas las tarjetas.
type FavStore = {
  userId: string | null
  ids: Set<string>
  loaded: boolean
  inflight: Promise<void> | null
  listeners: Set<() => void>
}

const favStores: Record<FavoriteType, FavStore> = {
  artist: { userId: null, ids: new Set(), loaded: false, inflight: null, listeners: new Set() },
  label: { userId: null, ids: new Set(), loaded: false, inflight: null, listeners: new Set() },
  event: { userId: null, ids: new Set(), loaded: false, inflight: null, listeners: new Set() },
  mix: { userId: null, ids: new Set(), loaded: false, inflight: null, listeners: new Set() },
  parkineo: { userId: null, ids: new Set(), loaded: false, inflight: null, listeners: new Set() },
}

function notifyFav(type: FavoriteType) {
  favStores[type].listeners.forEach((l) => l())
}

function ensureFavoritesLoaded(type: FavoriteType, userId: string): Promise<void> {
  const store = favStores[type]
  if (store.userId === userId && store.loaded) return Promise.resolve()
  if (store.userId === userId && store.inflight) return store.inflight
  const cfg = FAV_CONFIG[type]
  store.userId = userId
  store.loaded = false
  store.ids = new Set()
  const run = (async () => {
    const PAGE = 1000
    const ids = new Set<string>()
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from(cfg.table)
        .select(cfg.column)
        .eq('user_id', userId)
        .range(from, from + PAGE - 1)
      if (error) break
      const rows = (data as Record<string, string>[] | null) ?? []
      rows.forEach((r) => { if (r[cfg.column]) ids.add(r[cfg.column]) })
      if (rows.length < PAGE) break
    }
    // Si mientras tanto cambió el usuario, descartamos este resultado.
    if (store.userId !== userId) return
    store.ids = ids
    store.loaded = true
    store.inflight = null
    notifyFav(type)
  })()
  store.inflight = run
  return run
}

export function useFavoriteToggle(type: FavoriteType, entityId: string) {
  const { user } = useAuth()
  const store = favStores[type]
  const cfg = FAV_CONFIG[type]
  const [, forceRender] = useState(0)

  useEffect(() => {
    const listener = () => forceRender((n) => n + 1)
    store.listeners.add(listener)
    return () => { store.listeners.delete(listener) }
  }, [store])

  useEffect(() => {
    if (!user) return
    void ensureFavoritesLoaded(type, user.id)
  }, [user, type])

  const ready = !!user && store.userId === user.id && store.loaded
  const isFavorite = ready && !!entityId && store.ids.has(entityId)
  const loading = !!user && !ready

  const toggle = useCallback(async () => {
    if (!user || !entityId) return
    const was = store.ids.has(entityId)
    // Optimista: todas las tarjetas del mismo elemento se actualizan ya.
    if (was) store.ids.delete(entityId)
    else store.ids.add(entityId)
    notifyFav(type)
    const { error } = was
      ? await supabase.from(cfg.table).delete().eq('user_id', user.id).eq(cfg.column, entityId)
      : await supabase.from(cfg.table).insert({ user_id: user.id, [cfg.column]: entityId })
    if (error) {
      // Revertir si la escritura falló.
      if (was) store.ids.add(entityId)
      else store.ids.delete(entityId)
      notifyFav(type)
    }
  }, [user, entityId, type, store, cfg.table, cfg.column])

  return { isFavorite, loading, toggle, isLoggedIn: !!user }
}

/** Ids que el usuario tiene marcados de un tipo. Misma carga que el corazón. */
export function useFavoriteIds(type: FavoriteType) {
  const { user } = useAuth()
  const store = favStores[type]
  const [, forceRender] = useState(0)

  useEffect(() => {
    const listener = () => forceRender((n) => n + 1)
    store.listeners.add(listener)
    return () => { store.listeners.delete(listener) }
  }, [store])

  useEffect(() => {
    if (!user) return
    void ensureFavoritesLoaded(type, user.id)
  }, [user, type])

  const ready = !!user && store.userId === user.id && store.loaded
  return {
    ids: ready ? [...store.ids] : [],
    loading: !!user && !ready,
  }
}

// =============================================
// SAVED CHART TRACKS  (polymorphic: chart | featured | vinyl | beatport_top)
// Stored in saved_chart_tracks (migraciones 053 + 054).
// =============================================
export type ChartTrackSource = 'chart' | 'featured' | 'vinyl' | 'beatport_top'

import type { SavedChartTrackSnapshot } from '@/types/database'
import { trackSaveIdentityKey } from '@/lib/track-canonical-key'
import { MIN_SAVES_TO_UNLOCK, SAVES_GATE_WINDOW_DAYS } from '@/lib/saves-gate'

export interface SavedChartTrackRef {
  track_source: ChartTrackSource
  track_id: string
  canonical_url?: string | null
  snapshot?: SavedChartTrackSnapshot | null
  created_at?: string
}

function makeKey(source: ChartTrackSource, id: string) {
  return `${source}:${id}`
}

// Normaliza URLs para comparar canónicamente entre fuentes distintas.
// Para YouTube usamos el ID de vídeo (el `watch?v=…` queda en el querystring
// y un simple `host + pathname` colapsaría todos los vídeos en la misma clave).
function normalizeCanonicalUrl(u: string | null | undefined): string {
  const s = (u || '').trim().toLowerCase()
  if (!s) return ''
  const ytMatch = s.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([a-z0-9_-]{11})/i,
  )
  if (ytMatch) return `yt:${ytMatch[1]}`
  try {
    const url = new URL(s)
    return `${url.host}${url.pathname.replace(/\/$/, '')}`
  } catch {
    return s.replace(/[?#].*$/, '').replace(/\/$/, '')
  }
}

// =============================================
// Store compartido a nivel módulo para saved_chart_tracks.
// Cada instancia de `useSavedChartTracks()` lee/escribe de este único store,
// así todas las filas de la página (muchísimas en /charts, por ejemplo) se
// mantienen sincronizadas sin hacer un round-trip a Supabase por cada render.
// Cuando una instancia muta el estado (toggle/toggleGroup/toggleGroupRefs),
// se notifica a todas las demás para que repinten al instante.
// =============================================
let savedChartTracksCache: SavedChartTrackRef[] = []
let savedChartTracksUserId: string | null = null
const savedChartTracksListeners = new Set<(rows: SavedChartTrackRef[]) => void>()

function setSavedChartTracksCache(
  next: SavedChartTrackRef[] | ((prev: SavedChartTrackRef[]) => SavedChartTrackRef[]),
) {
  savedChartTracksCache =
    typeof next === 'function'
      ? (next as (prev: SavedChartTrackRef[]) => SavedChartTrackRef[])(savedChartTracksCache)
      : next
  savedChartTracksListeners.forEach((l) => l(savedChartTracksCache))
}

// Índices derivados de los guardados (claves, URLs canónicas, identidad
// título+mix+artistas), calculados UNA vez por cada cambio de la lista y
// compartidos por todas las instancias. Antes cada <SaveTrackButton> los
// reconstruía en cada render parseando todas las URLs del usuario: con un año
// del archivo abierto (cientos/miles de filas) y muchos guardados, un solo
// toggle costaba millones de operaciones y la página se congelaba.
type SavedDerived = {
  rows: SavedChartTrackRef[]
  keySet: Set<string>
  urlSet: Set<string>
  identitySet: Set<string>
}
let savedDerivedCache: SavedDerived | null = null

function deriveSaved(rows: SavedChartTrackRef[]): SavedDerived {
  if (savedDerivedCache && savedDerivedCache.rows === rows) return savedDerivedCache
  savedDerivedCache = buildSavedDerived(rows)
  return savedDerivedCache
}

/**
 * ¿Está este tema en `rows`? Mismo criterio que el «+»: la fila, la URL de tienda
 * o título + mix + artistas. Sirve para comparar con una foto de la biblioteca
 * (la lista de /votatus20 esconde lo que la cuenta ya tenía al entrar).
 */
export function savedRowsMatcher(rows: SavedChartTrackRef[]) {
  const d = buildSavedDerived(rows)
  return (t: {
    source?: ChartTrackSource
    id?: string
    url?: string | null
    snapshot?: SavedChartTrackSnapshot | null
  }): boolean => {
    if (t.source && t.id && d.keySet.has(makeKey(t.source, t.id))) return true
    for (const u of [t.url, t.snapshot?.beatport_url]) {
      const k = normalizeCanonicalUrl(u)
      if (k && d.urlSet.has(k)) return true
    }
    const want = trackSaveIdentityKey(t.snapshot?.title, t.snapshot?.mix_name, t.snapshot?.artists)
    return !!want && d.identitySet.has(want)
  }
}

function buildSavedDerived(rows: SavedChartTrackRef[]): SavedDerived {
  const keySet = new Set<string>()
  const urlSet = new Set<string>()
  const identitySet = new Set<string>()
  for (const s of rows) {
    keySet.add(makeKey(s.track_source, s.track_id))
    for (const u of [s.canonical_url, s.snapshot?.beatport_url]) {
      const k = normalizeCanonicalUrl(u)
      if (k) urlSet.add(k)
    }
    if (s.track_source !== 'vinyl') {
      const id = trackSaveIdentityKey(s.snapshot?.title, s.snapshot?.mix_name, s.snapshot?.artists)
      if (id) identitySet.add(id)
    }
  }
  return { rows, keySet, urlSet, identitySet }
}

// Una sola lectura de la biblioteca, compartida por todos los botones +.
// Si cada fila de la semana lanzara la suya, al llegar el tema de un enlace
// compartido se pisaban entre sí y el clic del + parpadeaba varias veces.
let savedEpoch = 0
let savedSession = 0
let savedLoadFlight: { userId: string; promise: Promise<void> } | null = null
let savedLoadRetry = false
const saveLocks = new Set<string>()

function cacheHasSaved(source: ChartTrackSource, id: string) {
  return savedChartTracksCache.some((r) => r.track_source === source && r.track_id === id)
}

async function readSavedPages(userId: string): Promise<SavedChartTrackRef[]> {
  const PAGE = 1000
  const all: SavedChartTrackRef[] = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase
      .from('saved_chart_tracks')
      .select('track_source, track_id, canonical_url, snapshot, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + PAGE - 1)
    if (error) break
    const rows = (data as SavedChartTrackRef[] | null) || []
    all.push(...rows)
    if (rows.length < PAGE) break
  }
  return all
}

function scheduleSavedReload(userId: string, session: number) {
  if (savedLoadRetry) return
  savedLoadRetry = true
  setTimeout(() => {
    savedLoadRetry = false
    if (session !== savedSession || saveLocks.size > 0) return
    void loadSavedChartTracks(userId, true)
  }, 0)
}

async function loadSavedChartTracks(userId: string, force = false): Promise<void> {
  if (!force && savedChartTracksUserId === userId && !savedLoadFlight) return
  if (savedLoadFlight?.userId === userId) return savedLoadFlight.promise
  const epochAtStart = savedEpoch
  const sessionAtStart = savedSession
  const promise = (async () => {
    const all = await readSavedPages(userId)
    if (sessionAtStart !== savedSession) return
    if (savedEpoch !== epochAtStart || saveLocks.size > 0) {
      if (savedChartTracksUserId !== userId) scheduleSavedReload(userId, sessionAtStart)
      return
    }
    savedChartTracksUserId = userId
    setSavedChartTracksCache(all)
  })()
  const flight = { userId, promise }
  savedLoadFlight = flight
  try {
    await promise
  } finally {
    if (savedLoadFlight === flight) savedLoadFlight = null
  }
}

function lockSaveKeys(keys: string[]): boolean {
  if (keys.some((k) => saveLocks.has(k))) return false
  for (const k of keys) saveLocks.add(k)
  savedEpoch += 1
  return true
}

function unlockSaveKeys(keys: string[], userId: string) {
  for (const k of keys) saveLocks.delete(k)
  if (savedChartTracksUserId !== userId) scheduleSavedReload(userId, savedSession)
}

export function useSavedChartTracks() {
  const { user } = useAuth()
  const [saved, setSaved] = useState<SavedChartTrackRef[]>(savedChartTracksCache)
  const [loading, setLoading] = useState(true)

  // Suscripción al store: cada cambio global propaga el nuevo array a este hook.
  useEffect(() => {
    const listener = (rows: SavedChartTrackRef[]) => setSaved(rows)
    savedChartTracksListeners.add(listener)
    return () => { savedChartTracksListeners.delete(listener) }
  }, [])

  useEffect(() => {
    if (!user) {
      savedSession += 1
      savedChartTracksUserId = null
      savedEpoch += 1
      setSavedChartTracksCache([])
      /* eslint-disable react-hooks/set-state-in-effect -- cerrar sesión vacía la biblioteca */
      setLoading(false)
      /* eslint-enable react-hooks/set-state-in-effect */
      return
    }
    // Solo una lectura de red por usuario. Si ya está en cache, adoptarla.
    if (user.id === savedChartTracksUserId) {
      /* eslint-disable react-hooks/set-state-in-effect -- adoptar la cache ya cargada */
      setSaved(savedChartTracksCache)
      setLoading(false)
      /* eslint-enable react-hooks/set-state-in-effect */
      return
    }
    let alive = true
    setLoading(true)
    loadSavedChartTracks(user.id).finally(() => {
      if (alive) setLoading(false)
    })
    return () => { alive = false }
  }, [user])

  const derived = deriveSaved(saved)
  const savedSet = derived.keySet

  // Set de URLs canónicas de todos los saves del usuario (cualquier fuente).
  // Se usa para mostrar en verde un botón "+" cuyo Beatport URL coincida con
  // una canción ya guardada desde otra lista (p.ej. 40 Breaks Vitales vs
  // Beatport Top 10 de un artista).
  const savedUrlSet = derived.urlSet

  const isSaved = (source: ChartTrackSource, id: string) => savedSet.has(makeKey(source, id))

  const isSavedByUrl = (url: string | null | undefined) => {
    const key = normalizeCanonicalUrl(url)
    return !!key && savedUrlSet.has(key)
  }

  const identityOfSaved = (row: SavedChartTrackRef) => {
    if (row.track_source === 'vinyl') return ''
    return trackSaveIdentityKey(
      row.snapshot?.title,
      row.snapshot?.mix_name,
      row.snapshot?.artists,
    )
  }

  /** URL canónica O (título + mix + artistas): single Beatport ≠ corte de álbum. */
  const isSavedByIdentity = (opts: {
    url?: string | null
    snapshot?: SavedChartTrackSnapshot | null
  }) => {
    if (isSavedByUrl(opts.url)) return true
    const snapUrl = opts.snapshot?.beatport_url
    if (snapUrl && isSavedByUrl(snapUrl)) return true
    const want = trackSaveIdentityKey(opts.snapshot?.title, opts.snapshot?.mix_name, opts.snapshot?.artists)
    if (!want) return false
    // O(1) con los índices precalculados (antes recorría todos los guardados
    // parseando URLs en cada llamada).
    if (derived.identitySet.has(want)) return true
    const incoming = normalizeCanonicalUrl(opts.url) || normalizeCanonicalUrl(snapUrl)
    return !!incoming && savedUrlSet.has(incoming)
  }

  const toggle = async (
    source: ChartTrackSource,
    id: string,
    canonicalUrl?: string | null,
    snapshot?: SavedChartTrackSnapshot | null,
  ) => {
    if (!user || !id) return
    const key = makeKey(source, id)
    if (!lockSaveKeys([key])) return
    const had = cacheHasSaved(source, id)
    const previous = savedChartTracksCache.find((r) => r.track_source === source && r.track_id === id) ?? null
    if (had) {
      setSavedChartTracksCache((s) => s.filter((r) => !(r.track_source === source && r.track_id === id)))
    } else {
      setSavedChartTracksCache((s) => [
        { track_source: source, track_id: id, canonical_url: canonicalUrl ?? null, snapshot: snapshot ?? null },
        ...s.filter((r) => !(r.track_source === source && r.track_id === id)),
      ])
    }
    try {
      if (had) {
        const { error } = await supabase
          .from('saved_chart_tracks')
          .delete()
          .eq('user_id', user.id)
          .eq('track_source', source)
          .eq('track_id', id)
        if (error) throw error
      } else {
        const insert: Record<string, unknown> = { user_id: user.id, track_source: source, track_id: id }
        if (canonicalUrl) insert.canonical_url = canonicalUrl
        if (snapshot) insert.snapshot = snapshot
        const { data, error } = await supabase
          .from('saved_chart_tracks')
          .insert(insert)
          .select('track_source, track_id, canonical_url, snapshot, created_at')
          .single()
        if (error && error.code !== '23505') throw error
        if (data) {
          const row = data as SavedChartTrackRef
          setSavedChartTracksCache((s) => s.map((r) => (r.track_source === source && r.track_id === id ? row : r)))
        }
      }
    } catch {
      savedEpoch += 1
      if (had && previous) {
        setSavedChartTracksCache((s) => [previous, ...s.filter((r) => !(r.track_source === source && r.track_id === id))])
      } else {
        setSavedChartTracksCache((s) => s.filter((r) => !(r.track_source === source && r.track_id === id)))
      }
    } finally {
      unlockSaveKeys([key], user.id)
    }
  }

  // Considera guardado el grupo si CUALQUIER id del grupo está guardado.
  // Útil para tracks que aparecen en varias semanas (misma URL canónica).
  const isAnySaved = (source: ChartTrackSource, ids: string[]) =>
    ids.some((id) => savedSet.has(makeKey(source, id)))

  // Alterna todo un grupo canónico (distintos id que representan la misma
  // canción). Al desmarcar borra todas las filas del grupo en una sola
  // sentencia. Al marcar inserta solo `primaryId` (el de la fila visible).
  const toggleGroup = async (
    source: ChartTrackSource,
    primaryId: string,
    groupIds: string[],
    canonicalUrl?: string | null,
    snapshot?: SavedChartTrackSnapshot | null,
  ) => {
    if (!user || !primaryId) return
    const ids = groupIds.length ? groupIds : [primaryId]
    const keys = ids.map((id) => makeKey(source, id))
    if (ids.some((id) => cacheHasSaved(source, id))) {
      if (!lockSaveKeys(keys)) return
      const previous = savedChartTracksCache.filter((r) => r.track_source === source && ids.includes(r.track_id))
      setSavedChartTracksCache((s) => s.filter((r) => !(r.track_source === source && ids.includes(r.track_id))))
      try {
        const { error } = await supabase
          .from('saved_chart_tracks')
          .delete()
          .eq('user_id', user.id)
          .eq('track_source', source)
          .in('track_id', ids)
        if (error) throw error
      } catch {
        savedEpoch += 1
        setSavedChartTracksCache((s) => [...previous, ...s])
      } finally {
        unlockSaveKeys(keys, user.id)
      }
    } else {
      await toggle(source, primaryId, canonicalUrl ?? null, snapshot ?? null)
    }
  }

  // ---- Variante polimórfica (refs con fuente + id) ----
  // La misma canción puede aparecer en distintas fuentes (p.ej. mismo Beatport
  // URL presente como fila en `chart_tracks` y en `chart_featured_tracks`).
  // Estas funciones permiten tratar esa mezcla como un único grupo: marcarla
  // desde cualquier fuente la deja marcada en todas y, al desmarcar, se borran
  // todas las filas guardadas del grupo.
  type Ref = { source: ChartTrackSource; id: string }

  const isAnySavedRefs = (refs: Ref[]) =>
    refs.some((r) => savedSet.has(makeKey(r.source, r.id)))

  const toggleGroupRefs = async (
    primary: Ref,
    refs: Ref[],
    canonicalUrl?: string | null,
    snapshot?: SavedChartTrackSnapshot | null,
  ) => {
    if (!user || !primary.id) return
    const group = refs.length ? refs : [primary]
    const keys = group.map((r) => makeKey(r.source, r.id))
    const savedNow = group.some((r) => cacheHasSaved(r.source, r.id))
    if (savedNow) {
      if (!lockSaveKeys(keys)) return
      const bySource = new Map<ChartTrackSource, string[]>()
      for (const r of group) {
        const arr = bySource.get(r.source) || []
        arr.push(r.id)
        bySource.set(r.source, arr)
      }
      const previous = savedChartTracksCache.filter((row) => {
        const ids = bySource.get(row.track_source)
        return !!(ids && ids.includes(row.track_id))
      })
      setSavedChartTracksCache((s) =>
        s.filter((row) => {
          const ids = bySource.get(row.track_source)
          return !(ids && ids.includes(row.track_id))
        }),
      )
      try {
        const results = await Promise.all(
          Array.from(bySource.entries()).map(([src, ids]) =>
            supabase
              .from('saved_chart_tracks')
              .delete()
              .eq('user_id', user.id)
              .eq('track_source', src)
              .in('track_id', ids),
          ),
        )
        if (results.some((r) => r.error)) throw new Error('delete')
      } catch {
        savedEpoch += 1
        setSavedChartTracksCache((s) => [...previous, ...s])
      } finally {
        unlockSaveKeys(keys, user.id)
      }
    } else {
      await toggle(primary.source, primary.id, canonicalUrl ?? null, snapshot ?? null)
    }
  }

  // ---- Variante por URL / identidad (beatport_top y singles vs álbum) ----
  // Si CUALQUIER save ya coincide por URL canónica O por título+mix+artistas
  // (p.ej. single de abril vs corte del LP), se borran todos. Si no, insert
  // `beatport_top`.
  const toggleByUrl = async (
    url: string,
    opts: {
      trackId?: string
      snapshot?: SavedChartTrackSnapshot
    } = {},
  ) => {
    if (!user || !url) return
    const normalized = normalizeCanonicalUrl(url)
    if (!normalized) return

    const wantIdentity = trackSaveIdentityKey(
      opts.snapshot?.title,
      opts.snapshot?.mix_name,
      opts.snapshot?.artists,
    )
    const matching = savedChartTracksCache.filter((r) => {
      if (r.track_source === 'vinyl') {
        return !!r.canonical_url && normalizeCanonicalUrl(r.canonical_url) === normalized
      }
      if (r.canonical_url && normalizeCanonicalUrl(r.canonical_url) === normalized) return true
      if (r.snapshot?.beatport_url && normalizeCanonicalUrl(r.snapshot.beatport_url) === normalized) return true
      if (wantIdentity && identityOfSaved(r) === wantIdentity) return true
      return false
    })
    const urlKey = `url:${normalized}`

    if (matching.length > 0) {
      const bySource = new Map<ChartTrackSource, string[]>()
      for (const r of matching) {
        const arr = bySource.get(r.track_source) || []
        arr.push(r.track_id)
        bySource.set(r.track_source, arr)
      }
      const keys = [urlKey, ...matching.map((r) => makeKey(r.track_source, r.track_id))]
      if (!lockSaveKeys(keys)) return
      const previous = matching.slice()
      setSavedChartTracksCache((s) =>
        s.filter((row) => {
          const ids = bySource.get(row.track_source)
          return !(ids && ids.includes(row.track_id))
        }),
      )
      try {
        const results = await Promise.all(
          Array.from(bySource.entries()).map(([src, ids]) =>
            supabase
              .from('saved_chart_tracks')
              .delete()
              .eq('user_id', user.id)
              .eq('track_source', src)
              .in('track_id', ids),
          ),
        )
        if (results.some((r) => r.error)) throw new Error('delete')
      } catch {
        savedEpoch += 1
        setSavedChartTracksCache((s) => [...previous, ...s])
      } finally {
        unlockSaveKeys(keys, user.id)
      }
      return
    }

    const track_id = opts.trackId || normalized
    const keys = [urlKey, makeKey('beatport_top', track_id)]
    if (!lockSaveKeys(keys)) return
    const optimistic: SavedChartTrackRef = {
      track_source: 'beatport_top',
      track_id,
      canonical_url: url,
      snapshot: opts.snapshot ?? null,
    }
    setSavedChartTracksCache((s) => [optimistic, ...s.filter((r) => !(r.track_source === 'beatport_top' && r.track_id === track_id))])
    try {
      const insert = {
        user_id: user.id,
        track_source: 'beatport_top' as const,
        track_id,
        canonical_url: url,
        snapshot: opts.snapshot ?? null,
      }
      const { data, error } = await supabase
        .from('saved_chart_tracks')
        .insert(insert)
        .select('track_source, track_id, canonical_url, snapshot, created_at')
        .single()
      if (error && error.code !== '23505') throw error
      if (data) {
        const row = data as SavedChartTrackRef
        setSavedChartTracksCache((s) => s.map((r) => (r.track_source === 'beatport_top' && r.track_id === track_id ? row : r)))
      }
    } catch {
      savedEpoch += 1
      setSavedChartTracksCache((s) => s.filter((r) => !(r.track_source === 'beatport_top' && r.track_id === track_id)))
    } finally {
      unlockSaveKeys(keys, user.id)
    }
  }

  return {
    saved,
    loading,
    isSaved,
    isSavedByUrl,
    isSavedByIdentity,
    isAnySaved,
    isAnySavedRefs,
    toggle,
    toggleGroup,
    toggleGroupRefs,
    toggleByUrl,
    refetch: fetch,
  }
}

export type SavedChartTrackGroupRef = { source: ChartTrackSource; id: string }

// =============================================
// BLOQUEO: 20 TEMAS GUARDADOS EN LOS ÚLTIMOS 30 DÍAS (21 dic 2026)
// Ventana móvil: la web está abierta mientras la cuenta tenga al menos
// MIN_SAVES_TO_UNLOCK «+» con fecha de los últimos SAVES_GATE_WINDOW_DAYS días.
// Si no, la web se sombrea y hay que ponerse al día en /votatus20.
// Arranque: una lectura del 20.º «+» más reciente (no baja la biblioteca: este
// hook vive en el layout). Si cae dentro de la ventana, la cuenta queda abierta
// hasta que ese «+» cumpla 30 días; esa hora se apunta en este dispositivo y
// hasta entonces no se vuelve a preguntar. Si no, un HEAD cuenta los de la
// ventana. Si la lectura falla, no se bloquea. El contador vivo sale del store
// de saves en cuanto un «+» de la página lo ha cargado.
//
// Ficha reclamada (22 dic 2026): el «+» de esa cuenta a un tema que la acredita
// no cuenta para los 20. El navegador no sabe qué créditos lleva cada guardado,
// así que a esas cuentas el recuento se lo da el servidor
// (/api/vote-standing?gate=1) y se vuelve a pedir tras cada «+».
// =============================================
// «2»: las horas apuntadas antes del 22 dic 2026 contaban los «+» a temas propios.
const SAVES_GATE_OPEN_KEY = 'ob_saves_gate_open2:'
const SAVES_GATE_WINDOW_MS = SAVES_GATE_WINDOW_DAYS * 24 * 60 * 60 * 1000
type SavesGateBase = {
  userId: string
  /** `null` = sin bloqueo (al día, o no se pudo leer). */
  count: number | null
  /** Cuenta con ficha reclamada: `count` viene del servidor, ya sin los «+» propios. */
  claimed?: boolean
  /** «+» a temas propios en la ventana (no cuentan). */
  own?: number
  /** Hasta cuándo sigue abierta, según el servidor. */
  openUntil?: number | null
}
let savesGateBase: SavesGateBase | null = null
let savesGateFlight: { userId: string; promise: Promise<void> } | null = null
const savesGateListeners = new Set<() => void>()

type ClaimedGate = { count: number; own: number; openUntil: number | null }

async function fetchClaimedGate(): Promise<ClaimedGate | null> {
  try {
    const res = await fetch('/api/vote-standing?gate=1', { cache: 'no-store' })
    if (!res.ok) return null
    const v = (await res.json()) as Partial<ClaimedGate>
    if (typeof v.count !== 'number') return null
    return { count: v.count, own: typeof v.own === 'number' ? v.own : 0, openUntil: typeof v.openUntil === 'number' ? v.openUntil : null }
  } catch {
    return null
  }
}

// Cuenta con ficha reclamada y bloqueada: cada cambio en la biblioteca vuelve a
// preguntar al servidor, cuando el «+» ya está guardado.
let claimedGateTimer: ReturnType<typeof setTimeout> | null = null
function scheduleClaimedGateRefresh() {
  const base = savesGateBase
  if (!base?.claimed || base.count === null) return
  if (claimedGateTimer) clearTimeout(claimedGateTimer)
  claimedGateTimer = setTimeout(async () => {
    claimedGateTimer = null
    if (saveLocks.size > 0) return scheduleClaimedGateRefresh()
    const gate = await fetchClaimedGate()
    const now = savesGateBase
    if (!gate || !now?.claimed || now.count === null || now.userId !== base.userId) return
    savesGateBase = { ...now, count: gate.count, own: gate.own, openUntil: gate.openUntil }
    savesGateListeners.forEach((l) => l())
  }, 400)
}
savedChartTracksListeners.add(scheduleClaimedGateRefresh)

/** Fecha de un «+»; el que aún no ha vuelto del servidor cuenta como ahora. */
function saveTimeMs(row: SavedChartTrackRef, now: number): number {
  const ms = row.created_at ? Date.parse(row.created_at) : NaN
  return Number.isFinite(ms) ? ms : now
}

function savesInWindow(rows: SavedChartTrackRef[]): number {
  const now = Date.now()
  const cutoff = now - SAVES_GATE_WINDOW_MS
  let n = 0
  for (const r of rows) if (saveTimeMs(r, now) >= cutoff) n += 1
  return n
}

/** Hasta cuándo sigue abierta con estos «+»: el 20.º más reciente + 30 días. */
function openUntilFromRows(rows: SavedChartTrackRef[], now: number): number | null {
  if (rows.length < MIN_SAVES_TO_UNLOCK) return null
  const times = rows.map((r) => saveTimeMs(r, now)).sort((x, y) => y - x)
  return times[MIN_SAVES_TO_UNLOCK - 1] + SAVES_GATE_WINDOW_MS
}

function savesGateOpenUntil(userId: string): number {
  try {
    const v = Number(window.localStorage.getItem(SAVES_GATE_OPEN_KEY + userId))
    return Number.isFinite(v) ? v : 0
  } catch {
    return 0
  }
}

function rememberOpenUntil(userId: string, until: number | null) {
  try {
    if (until && until > Date.now()) window.localStorage.setItem(SAVES_GATE_OPEN_KEY + userId, String(until))
    else window.localStorage.removeItem(SAVES_GATE_OPEN_KEY + userId)
  } catch {
    /* modo privado / sin storage */
  }
}

/** La cuenta está al día: se abre y se apunta hasta cuándo (si el store de saves ya está leído). */
export function markSavesGateOpen(userId: string) {
  const base = savesGateBase?.userId === userId ? savesGateBase : null
  if (base?.claimed) {
    rememberOpenUntil(userId, base.openUntil ?? null)
  } else if (savedChartTracksUserId === userId) {
    rememberOpenUntil(userId, openUntilFromRows(savedChartTracksCache, Date.now()))
  }
  savesGateBase = { userId, count: null }
  savesGateListeners.forEach((l) => l())
}

async function loadSavesGateBase(userId: string): Promise<void> {
  if (savesGateBase?.userId === userId) return
  if (savesGateFlight?.userId === userId) return savesGateFlight.promise
  const promise = (async () => {
    let count: number | null = null
    let claimedGate: ClaimedGate | null = null
    let claimed = false
    const now = Date.now()
    if (savesGateOpenUntil(userId) <= now) {
      try {
        const [nth, claim] = await Promise.all([
          supabase
            .from('saved_chart_tracks')
            .select('created_at')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .range(MIN_SAVES_TO_UNLOCK - 1, MIN_SAVES_TO_UNLOCK - 1),
          supabase.from('artists').select('id').eq('claimed_by', userId).limit(1),
        ])
        claimed = !claim.error && (claim.data?.length ?? 0) > 0
        if (claimed) {
          // Si el servidor no contesta, no se bloquea.
          claimedGate = await fetchClaimedGate()
          if (claimedGate) {
            rememberOpenUntil(userId, claimedGate.openUntil)
            count = claimedGate.count
          }
        } else if (!nth.error) {
          const at = Date.parse(((nth.data as { created_at?: string }[] | null)?.[0]?.created_at) || '')
          if (Number.isFinite(at) && at + SAVES_GATE_WINDOW_MS > now) {
            rememberOpenUntil(userId, at + SAVES_GATE_WINDOW_MS)
          } else {
            rememberOpenUntil(userId, null)
            const res = await supabase
              .from('saved_chart_tracks')
              .select('track_id', { count: 'exact', head: true })
              .eq('user_id', userId)
              .gte('created_at', new Date(now - SAVES_GATE_WINDOW_MS).toISOString())
            if (!res.error && typeof res.count === 'number') count = res.count
          }
        }
      } catch {
        /* sin red: no se bloquea */
      }
    }
    const locked = count !== null && count < MIN_SAVES_TO_UNLOCK
    savesGateBase =
      locked && claimed && claimedGate
        ? { userId, count, claimed: true, own: claimedGate.own, openUntil: claimedGate.openUntil }
        : { userId, count: locked ? count : null }
    savesGateListeners.forEach((l) => l())
  })()
  const flight = { userId, promise }
  savesGateFlight = flight
  try {
    await promise
  } finally {
    if (savesGateFlight === flight) savesGateFlight = null
  }
}
export function useSavesGate() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [, setTick] = useState(0)

  useEffect(() => {
    const bump = () => setTick((n) => n + 1)
    savesGateListeners.add(bump)
    savedChartTracksListeners.add(bump)
    return () => {
      savesGateListeners.delete(bump)
      savedChartTracksListeners.delete(bump)
    }
  }, [])

  useEffect(() => {
    if (userId) void loadSavesGateBase(userId)
  }, [userId])

  const entry = userId && savesGateBase?.userId === userId ? savesGateBase : null
  const base = entry ? entry.count : null
  /** Ficha reclamada: el recuento es el del servidor (sin los «+» a temas propios). */
  const ownRule = !!entry?.claimed && base !== null
  const storeReady = !!userId && savedChartTracksUserId === userId
  const count = base === null ? 0 : ownRule ? base : storeReady ? savesInWindow(savedChartTracksCache) : base
  const locked = base !== null && count < MIN_SAVES_TO_UNLOCK
  /** Acaba de llegar al mínimo en esta sesión (estaba bloqueada al cargar). */
  const reached = base !== null && count >= MIN_SAVES_TO_UNLOCK

  return {
    userId,
    locked,
    reached,
    count,
    /** La cuenta tiene una ficha reclamada: sus propios temas no cuentan para el mínimo. */
    ownRule,
    /** «+» a temas propios en la ventana (guardados, pero no cuentan). */
    ownSkipped: ownRule ? entry?.own ?? 0 : 0,
    /** La biblioteca de esta cuenta ya está leída (hay un «+» en la página). */
    storeReady,
    min: MIN_SAVES_TO_UNLOCK,
    remaining: Math.max(0, MIN_SAVES_TO_UNLOCK - count),
  }
}

// =============================================
// USER PROFILE
// =============================================
export type UserProfile = ProfileRow

export function useProfile() {
  const { user } = useAuth()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async () => {
    if (!user) { setProfile(null); setLoading(false); return }
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    setProfile(data as UserProfile | null)
    setLoading(false)
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al cambiar de usuario
  useEffect(() => { fetch() }, [fetch])

  const update = async (updates: Partial<Omit<ProfileRow, 'id'>>) => {
    if (!user) return
    const { data } = await supabase.from('profiles').update(updates).eq('id', user.id).select().single()
    if (data) setProfile(data as UserProfile)
    const nextName = typeof updates.display_name === 'string' ? updates.display_name.trim() : ''
    if (nextName) {
      await supabase.auth.updateUser({ data: { full_name: nextName } })
    }
  }

  return { profile, loading, update, refetch: fetch }
}

// =============================================
// BREAKBEAT PROFILE (DNA analysis)
// =============================================
export function useBreakbeatProfile() {
  const { user } = useAuth()
  const [profile, setProfile] = useState<BreakbeatProfileRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)

  const fetch = useCallback(async () => {
    if (!user) { setProfile(null); setLoading(false); return }
    const { data } = await supabase
      .from('breakbeat_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single()
    setProfile(data as BreakbeatProfileRow | null)
    setLoading(false)
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al cambiar de usuario
  useEffect(() => { fetch() }, [fetch])

  const save = async (row: {
    stats: BreakbeatProfileStats
    analysis_text_en: string
    analysis_text_es: string
    archetype_en: string
    archetype_es: string
    input_hash: string
    generated_by: 'rules' | 'openai' | 'manual'
  }) => {
    if (!user) return
    const payload = { user_id: user.id, ...row }
    const { data } = await supabase
      .from('breakbeat_profiles')
      .upsert(payload, { onConflict: 'user_id' })
      .select()
      .single()
    if (data) setProfile(data as BreakbeatProfileRow)
  }

  return { profile, loading, generating, setGenerating, save, refetch: fetch }
}

export type VerifiedArtistLite = {
  id: string
  name: string
  slug: string
  accepts_bookings: boolean
  image_url: string | null
}

/** Fichas verificadas del usuario + recuento de bookings en estado `new`. */
export function useArtistBookingInbox() {
  const { user } = useAuth()
  const [artists, setArtists] = useState<VerifiedArtistLite[]>([])
  const [newCount, setNewCount] = useState(0)
  const [loading, setLoading] = useState(true)

  const fetchInbox = useCallback(async () => {
    if (!user) {
      setArtists([])
      setNewCount(0)
      setLoading(false)
      return
    }
    try {
      const res = await fetch('/api/artist-bookings/settings')
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setArtists([])
        setNewCount(0)
        return
      }
      setArtists((json.data as VerifiedArtistLite[]) || [])
      setNewCount(Number(json.new_count) || 0)
    } catch {
      setArtists([])
      setNewCount(0)
    } finally {
      setLoading(false)
    }
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga al cambiar de usuario
  useEffect(() => { fetchInbox() }, [fetchInbox])

  return { artists, newCount, isArtist: artists.length > 0, loading, refetch: fetchInbox }
}
