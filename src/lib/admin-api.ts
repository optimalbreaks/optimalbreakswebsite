const BASE = '/api/admin'

/** Coincide con el tope en `api/admin/[table]/route.ts` (Math.min(100, …)). */
export const ADMIN_LIST_PAGE_MAX = 100

export interface ListResponse<T = Record<string, unknown>> {
  data: T[]
  count: number
  page: number
  limit: number
}

export function normalizeAdminRouteParam(
  param: string | string[] | undefined,
): string {
  if (param == null) return ''
  return Array.isArray(param) ? (param[0] ?? '') : param
}

export async function adminList<T = Record<string, unknown>>(
  table: string,
  opts: { page?: number; limit?: number; search?: string; order?: string; dir?: string } = {},
): Promise<ListResponse<T>> {
  const params = new URLSearchParams()
  if (opts.page) params.set('page', String(opts.page))
  if (opts.limit) params.set('limit', String(opts.limit))
  if (opts.search) params.set('search', opts.search)
  if (opts.order) params.set('order', opts.order)
  if (opts.dir) params.set('dir', opts.dir)
  const res = await fetch(`${BASE}/${table}?${params}`)
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
  return res.json()
}

/**
 * Varias peticiones con límite ≤ ADMIN_LIST_PAGE_MAX hasta encontrar la fila por `id`.
 */
export async function adminGetRowById<T extends { id: string }>(
  table: string,
  rowId: string,
  opts: { search?: string; order?: string; dir?: string } = {},
): Promise<T | null> {
  if (!rowId) return null
  const limit = ADMIN_LIST_PAGE_MAX
  let page = 1
  for (;;) {
    const res = await adminList<T>(table, { ...opts, page, limit })
    const found = res.data.find((row) => row.id === rowId)
    if (found) return found
    if (res.data.length === 0) return null
    const fetched = (page - 1) * limit + res.data.length
    if (fetched >= res.count) return null
    if (res.data.length < limit) return null
    page += 1
  }
}

/**
 * Todas las filas de la tabla, paginando con el límite del servidor.
 */
export async function adminListAll<T = Record<string, unknown>>(
  table: string,
  opts: { search?: string; order?: string; dir?: string } = {},
): Promise<T[]> {
  const limit = ADMIN_LIST_PAGE_MAX
  const all: T[] = []
  let page = 1
  let total = 0
  for (;;) {
    const res = await adminList<T>(table, { ...opts, page, limit })
    if (page === 1) total = res.count
    all.push(...res.data)
    if (res.data.length === 0) break
    if (all.length >= total) break
    page += 1
  }
  return all
}

export async function adminCreate<T = Record<string, unknown>>(
  table: string,
  body: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(`${BASE}/${table}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
  return res.json()
}

export async function adminUpdate<T = Record<string, unknown>>(
  table: string,
  body: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(`${BASE}/${table}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
  return res.json()
}

export async function adminDelete(table: string, id: string): Promise<void> {
  const res = await fetch(`${BASE}/${table}?id=${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
}

/** Traduce name_es/description_es → EN (OpenAI, inglés neutro) y persiste en `scenes`. */
export async function adminTranslateScene(opts: {
  id?: string
  slug?: string
  force?: boolean
}): Promise<{ ok: boolean; row: Record<string, unknown> }> {
  const res = await fetch(`${BASE}/translate-scene`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(opts),
  })
  let data: { error?: string; ok?: boolean; row?: Record<string, unknown> } = {}
  try {
    data = await res.json()
  } catch {
    /* empty */
  }
  if (!res.ok) throw new Error(data.error || res.statusText)
  return { ok: Boolean(data.ok), row: data.row ?? {} }
}

// --- Usuarios (Auth + profiles; no usa /api/admin/[table]) ---

export type AdminUserRow = {
  id: string
  email: string
  display_name: string | null
  username: string | null
  role: 'user' | 'admin' | 'collaborator'
  created_at: string
  last_sign_in_at: string | null
  /** Máximo entre último login, perfil y engagement (favoritos, saves, valoraciones…). */
  last_activity_at: string | null
  favorites_count: number
  mixes_count: number
  /** Canciones únicas en My Tracks (misma pista desde varias listas = 1). */
  tracks_count: number
  /** «+» de los últimos 30 días (bloqueo de saves-gate). */
  recent_saves_count: number
  /** user = normal · marked = fichaje editorial · claimed = reclamó ficha */
  artist_level?: AdminArtistLevel
  /** Fichaje editorial de sello (no acredita el roster de ese sello en el Top de artistas). */
  label_marked?: boolean
  /** Familiar de un artista fichado o reclamado: sus «+» no acreditan ese nombre. */
  family_marked?: boolean
  /** Nombres de crédito del fichaje editorial (columna Artista = Marcado). */
  artist_mark_names?: string[]
  /** Fichas reclamadas (columna Artista = Reclamado). */
  claimed_artist_names?: string[]
  /** Sellos fichados en esta cuenta. */
  label_mark_names?: string[]
  /** Artistas de los que esta cuenta es familiar. */
  family_mark_names?: string[]
}

export async function adminListUsers(opts: {
  page?: number
  limit?: number
  search?: string
  order?: string
  dir?: 'asc' | 'desc'
} = {}): Promise<ListResponse<AdminUserRow>> {
  const params = new URLSearchParams()
  if (opts.page) params.set('page', String(opts.page))
  if (opts.limit) params.set('limit', String(opts.limit))
  if (opts.search) params.set('search', opts.search)
  if (opts.order) params.set('order', opts.order)
  if (opts.dir) params.set('dir', opts.dir)
  const res = await fetch(`${BASE}/users?${params}`)
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
  return res.json()
}

export type AdminArtistLevel = 'user' | 'marked' | 'claimed'

export type AdminEditorialMark = {
  id: string
  artist_key: string
  artist_name: string
  artist_id: string | null
}

export type AdminEditorialLabelMark = {
  id: string
  label_key: string
  label_name: string
  label_id: string | null
}

export type AdminEditorialFamilyMark = {
  id: string
  artist_key: string
  artist_name: string
  artist_id: string | null
}

export type AdminClaimedArtist = {
  id: string
  name: string
  slug: string
  accepts_bookings: boolean
}

export async function adminGetUserDetail(id: string): Promise<{
  id: string
  email: string
  last_sign_in_at: string | null
  last_activity_at: string | null
  created_at: string
  profile: Record<string, unknown> | null
  artist_level?: AdminArtistLevel
  editorial_marks?: AdminEditorialMark[]
  editorial_label_marks?: AdminEditorialLabelMark[]
  editorial_family_marks?: AdminEditorialFamilyMark[]
  claimed_artists?: AdminClaimedArtist[]
}> {
  const res = await fetch(`${BASE}/users/${id}`)
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
  return res.json()
}

export async function adminUpdateUserRole(
  id: string,
  role: 'user' | 'admin' | 'collaborator',
): Promise<Record<string, unknown>> {
  const res = await fetch(`${BASE}/users/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
  })
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
  return res.json()
}

export async function adminMarkEditorialArtist(
  id: string,
  body:
    | { editorial_artist_name: string }
    | { editorial_artist_name: null }
    | { remove_editorial_artist_key: string },
): Promise<{
  ok: boolean
  artist_level: AdminArtistLevel
  editorial_marks: AdminEditorialMark[]
  editorial_label_marks: AdminEditorialLabelMark[]
  editorial_family_marks: AdminEditorialFamilyMark[]
  claimed_artists: AdminClaimedArtist[]
}> {
  const res = await fetch(`${BASE}/users/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
  return res.json()
}

export async function adminMarkEditorialFamily(
  id: string,
  body:
    | { editorial_family_name: string }
    | { editorial_family_name: null }
    | { remove_editorial_family_key: string },
): Promise<{
  ok: boolean
  artist_level: AdminArtistLevel
  editorial_marks: AdminEditorialMark[]
  editorial_label_marks: AdminEditorialLabelMark[]
  editorial_family_marks: AdminEditorialFamilyMark[]
  claimed_artists: AdminClaimedArtist[]
}> {
  const res = await fetch(`${BASE}/users/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
  return res.json()
}

export async function adminMarkEditorialLabel(
  id: string,
  body:
    | { editorial_label_name: string }
    | { editorial_label_name: null }
    | { remove_editorial_label_key: string },
): Promise<{
  ok: boolean
  artist_level: AdminArtistLevel
  editorial_marks: AdminEditorialMark[]
  editorial_label_marks: AdminEditorialLabelMark[]
  editorial_family_marks: AdminEditorialFamilyMark[]
  claimed_artists: AdminClaimedArtist[]
}> {
  const res = await fetch(`${BASE}/users/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
  return res.json()
}

// --- Detalle de engagement (qué hay detrás de los números de la tabla) ---

export type AdminFavoriteArtist = {
  id: string
  slug: string
  name: string
  name_display: string | null
  country: string | null
  image_url: string | null
  styles: string[] | null
  era: string | null
  saved_at: string | null
}

export type AdminFavoriteLabel = {
  id: string
  slug: string
  name: string
  country: string | null
  founded_year: number | null
  image_url: string | null
  is_active: boolean | null
  saved_at: string | null
}

export type AdminFavoriteEvent = {
  id: string
  slug: string
  name: string
  date_start: string | null
  city: string | null
  country: string | null
  venue: string | null
  event_type: string | null
  image_url: string | null
  saved_at: string | null
}

export type AdminSavedMix = {
  id: string
  slug: string | null
  title: string
  artist_name: string | null
  mix_type: string | null
  image_url: string | null
  video_url: string | null
  embed_url: string | null
  platform: string | null
  published_at: string | null
  year: number | null
  duration_minutes: number | null
  saved_at: string | null
}

export type AdminSavedTrack = {
  track_source: 'chart' | 'featured' | 'vinyl' | 'beatport_top'
  track_id: string
  saved_at: string | null
  is_live: boolean
  title: string
  mix_name: string | null
  artists: string
  label: string | null
  year: number | null
  artwork_url: string | null
  canonical_url: string | null
  /** Solo para `chart` y `featured`: lunes ISO de la edición; permite construir `/charts?week=…&play=…`. */
  week_date: string | null
  /** Ficha de origen (Top 10 Beatport de artista/sello). */
  origin: { kind: 'artist' | 'label'; slug: string } | null
  /** URL Beatport del snapshot (`beatport_top`); para extraer el id del `?play=`. */
  beatport_url: string | null
}

export type AdminUserEngagement =
  | {
      type: 'favorites'
      counts: { artists: number; labels: number; events: number; total: number }
      artists: AdminFavoriteArtist[]
      labels: AdminFavoriteLabel[]
      events: AdminFavoriteEvent[]
    }
  | {
      type: 'mixes'
      counts: { total: number }
      mixes: AdminSavedMix[]
    }
  | {
      type: 'tracks'
      counts: { total: number; chart: number; featured: number; vinyl: number; beatport_top: number }
      tracks: AdminSavedTrack[]
    }

export async function adminGetUserEngagement(
  userId: string,
  type: 'favorites' | 'mixes' | 'tracks',
): Promise<AdminUserEngagement> {
  const res = await fetch(`${BASE}/users/${userId}/engagement?type=${type}`)
  if (!res.ok) throw new Error((await res.json()).error || res.statusText)
  return res.json()
}
