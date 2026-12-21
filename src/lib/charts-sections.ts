// ============================================
// OPTIMAL BREAKS — /charts por secciones
// La página solo recibe totales. Los temas de una semana o un año
// se piden al abrir el acordeón (la URL con 989 ediciones reventaba).
// ============================================

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ChartFeaturedTrack, ChartVinylTrack, Database } from '@/types/database'
import {
  CHARTS_EDITORIAL_START,
  featuredArchiveYearKey,
  isArchiveFeaturedTrack,
} from '@/lib/charts-archive'
import { madridCalendarDate, vinylRowDisplayScore, vinylTrackDedupKey } from '@/lib/share-track'
import { SUPABASE_PAGE_SIZE, fetchAllPagesByCursor } from '@/lib/supabase-paginate'
import { normalizeArtistKey, slugLookupKeys } from '@/lib/artist-slug-map'
import { waitUntil } from '@vercel/functions'
import { isoCountryCodeFromCode } from '@/lib/seo'
import { fallbackTrackCanonicalKey, normalizeTrackCanonicalUrl } from '@/lib/track-canonical-key'
import {
  VOTE_POOL_BATCH,
  voteEraOfYear,
  voteOrderKey,
  type VoteEra,
  type VoteFormat,
  type VoteScene,
} from '@/lib/saves-gate'

// 500 (antes 1000): cada página es una entrada de la Data Cache y Next no
// cachea respuestas de más de 2 MB. Con `select('*')` y 1000 filas las
// páginas iban camino de ese límite a medida que crece el catálogo.
const PAGE = SUPABASE_PAGE_SIZE
export const UNKNOWN_ARCHIVE_YEAR = '__unknown_year__'

export type ChartPickWeekSummary = {
  id: string
  weekDate: string
  count: number
  editionNumber: number
  isLatest: boolean
}

export type ArchiveYearSummary = {
  yearKey: string
  count: number
}

export type ArchiveSectionRow =
  | { kind: 'vinyl'; track: ChartVinylTrack; weekDate: string }
  | { kind: 'featured'; pick: ChartFeaturedTrack; weekDate: string }

export type ChartLocateTarget =
  | { kind: 'picks'; week: string }
  | { kind: 'archive'; year: string }

type Sb = SupabaseClient<Database>

type EditionEmbed = { week_date: string } | { week_date: string }[] | null

function editionWeek(embed: EditionEmbed): string {
  if (!embed) return ''
  return Array.isArray(embed) ? (embed[0]?.week_date ?? '') : (embed.week_date ?? '')
}

function goesToArchive(
  pick: { release_date?: string | null; release_year?: number | null },
  week: string,
): boolean {
  return isArchiveFeaturedTrack(pick) || (!!week && week < CHARTS_EDITORIAL_START)
}

async function fetchPages<T>(
  run: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await run(offset, offset + PAGE - 1)
    if (error) throw new Error(error.message)
    const rows = (data as T[] | null) ?? []
    out.push(...rows)
    if (rows.length < PAGE) break
  }
  return out
}

type SlimFeatured = {
  id: string
  link_url: string | null
  release_date: string | null
  release_year: number | null
  chart_edition_id: string
  chart_editions: EditionEmbed
}

/** Solo lo necesario para contar y deduplicar (antes traía carátulas, URLs…). */
type SlimVinyl = {
  id: string
  title: string | null
  mix_name: string | null
  artists: { name?: string }[] | null
  year: number | null
}

function vinylYearKey(year: number | null | undefined): string {
  return typeof year === 'number' && Number.isFinite(year) ? String(year) : UNKNOWN_ARCHIVE_YEAR
}

/** Totales de New Releases (por semana) y del archivo (por año). Sin las filas. */
export async function loadChartsOutline(supabase: Sb): Promise<{
  pickWeeks: ChartPickWeekSummary[]
  archiveYears: ArchiveYearSummary[]
}> {
  const [editionsRes, featured, vinyl] = await Promise.all([
    supabase
      .from('chart_editions')
      .select('id, week_date')
      .eq('is_published', true)
      .gte('week_date', CHARTS_EDITORIAL_START)
      .order('week_date', { ascending: false }),
    // Por cursor, no por `range()`: 45 páginas con OFFSET en paralelo
    // recorrían la tabla ~22 veces en cada carga (11 nov 2026).
    fetchAllPagesByCursor<SlimFeatured>((after, limit) => {
      let q = supabase
        .from('chart_featured_tracks')
        .select('id, link_url, release_date, release_year, chart_edition_id, chart_editions!inner(week_date)')
        .eq('chart_editions.is_published', true)
      if (after) q = q.gt('id', after)
      return q.order('id', { ascending: true }).limit(limit)
    }, PAGE),
    fetchAllPagesByCursor<SlimVinyl>((after, limit) => {
      let q = supabase
        .from('chart_vinyl_tracks')
        .select('id, title, mix_name, artists, year, chart_editions!inner(week_date)')
        .eq('chart_editions.is_published', true)
      if (after) q = q.gt('id', after)
      return q.order('id', { ascending: true }).limit(limit)
    }, PAGE),
  ])
  if (editionsRes.error) throw new Error(editionsRes.error.message)

  const nrCount = new Map<string, number>()
  const archiveFeatured = new Map<string, { urls: Set<string>; ids: Set<string>; n: number }>()
  for (const row of featured) {
    const week = editionWeek(row.chart_editions)
    const pick = { release_date: row.release_date, release_year: row.release_year }
    if (week >= CHARTS_EDITORIAL_START && !isArchiveFeaturedTrack(pick)) {
      nrCount.set(row.chart_edition_id, (nrCount.get(row.chart_edition_id) || 0) + 1)
      continue
    }
    if (!goesToArchive(pick, week)) continue
    const year = featuredArchiveYearKey(pick)
    const bucket = archiveFeatured.get(year) ?? { urls: new Set<string>(), ids: new Set<string>(), n: 0 }
    const url = (row.link_url || '').trim().toLowerCase()
    if (url && bucket.urls.has(url)) continue
    if (bucket.ids.has(row.id)) continue
    if (url) bucket.urls.add(url)
    bucket.ids.add(row.id)
    bucket.n += 1
    archiveFeatured.set(year, bucket)
  }

  const vinylKeys = new Map<string, Set<string>>()
  for (const row of vinyl) {
    const year = vinylYearKey(row.year)
    const keys = vinylKeys.get(year) ?? new Set<string>()
    keys.add(vinylTrackDedupKey(row.title, row.mix_name, row.artists))
    vinylKeys.set(year, keys)
  }

  const editions = (editionsRes.data ?? []) as { id: string; week_date: string }[]
  const pickWeeks: ChartPickWeekSummary[] = []
  // Las ediciones llegan de más nueva a más vieja. Con adelantos, la más nueva
  // puede ser una semana que aún no ha empezado: ACTUAL es la que contiene hoy.
  const today = madridCalendarDate()
  let currentMarked = false
  for (const edition of editions) {
    const count = nrCount.get(edition.id) || 0
    if (count <= 0) continue
    const isCurrent = !currentMarked && edition.week_date <= today
    if (isCurrent) currentMarked = true
    pickWeeks.push({
      id: edition.id,
      weekDate: edition.week_date,
      count,
      editionNumber: pickWeeks.length + 1,
      isLatest: isCurrent,
    })
  }

  const yearKeys = new Set<string>([...archiveFeatured.keys(), ...vinylKeys.keys()])
  const archiveYears: ArchiveYearSummary[] = [...yearKeys]
    .map((yearKey) => ({
      yearKey,
      count: (archiveFeatured.get(yearKey)?.n || 0) + (vinylKeys.get(yearKey)?.size || 0),
    }))
    .filter((y) => y.count > 0)
    .sort((a, b) => {
      if (a.yearKey === UNKNOWN_ARCHIVE_YEAR) return 1
      if (b.yearKey === UNKNOWN_ARCHIVE_YEAR) return -1
      return Number(b.yearKey) - Number(a.yearKey)
    })

  return { pickWeeks, archiveYears }
}

function stripEdition<T extends { chart_editions?: EditionEmbed }>(row: T): { rest: Omit<T, 'chart_editions'>; week: string } {
  const week = editionWeek(row.chart_editions ?? null)
  const rest = { ...row }
  delete rest.chart_editions
  return { rest: rest as Omit<T, 'chart_editions'>, week }
}

/** New Releases de un lunes: solo temas con release de 2026 en adelante. */
export async function loadPickWeek(supabase: Sb, week: string): Promise<ChartFeaturedTrack[]> {
  const { data: edition, error } = await supabase
    .from('chart_editions')
    .select('id, week_date')
    .eq('is_published', true)
    .eq('week_date', week)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!edition?.id) return []

  const rows = await fetchPages<ChartFeaturedTrack & { chart_editions?: EditionEmbed }>((from, to) =>
    supabase
      .from('chart_featured_tracks')
      .select('*')
      .eq('chart_edition_id', edition.id)
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  )
  return rows
    .map((row) => stripEdition(row).rest as ChartFeaturedTrack)
    .filter((pick) => !isArchiveFeaturedTrack(pick))
}

function dedupeArchive(rows: ArchiveSectionRow[]): ArchiveSectionRow[] {
  const featured: ArchiveSectionRow[] = []
  const urls = new Set<string>()
  const ids = new Set<string>()
  const vinylBest = new Map<string, { row: ArchiveSectionRow; score: number }>()
  for (const row of rows) {
    if (row.kind === 'featured') {
      const url = (row.pick.link_url || '').trim().toLowerCase()
      if (url && urls.has(url)) continue
      if (ids.has(row.pick.id)) continue
      if (url) urls.add(url)
      ids.add(row.pick.id)
      featured.push(row)
      continue
    }
    const key = vinylTrackDedupKey(row.track.title, row.track.mix_name, row.track.artists)
    const score = vinylRowDisplayScore(row.track)
    const prev = vinylBest.get(key)
    if (!prev || score > prev.score) vinylBest.set(key, { row, score })
  }
  return [...featured, ...[...vinylBest.values()].map((v) => v.row)]
}

/** Archivo de un año: vinilo + Beatport/Bandcamp anteriores a 2026. */
export async function loadArchiveYear(supabase: Sb, yearKey: string): Promise<ArchiveSectionRow[]> {
  const year = yearKey === UNKNOWN_ARCHIVE_YEAR ? null : Number(yearKey)
  if (yearKey !== UNKNOWN_ARCHIVE_YEAR && (!Number.isInteger(year) || (year as number) < 1900 || (year as number) > 2100)) {
    return []
  }

  const featuredQuery = (from: number, to: number) => {
    let q = supabase
      .from('chart_featured_tracks')
      .select('*, chart_editions!inner(week_date)')
      .eq('chart_editions.is_published', true)
      .order('id', { ascending: true })
    if (year == null) {
      q = q.is('release_date', null).is('release_year', null)
    } else {
      const next = year + 1
      q = q.or(
        `and(release_date.gte.${year}-01-01,release_date.lt.${next}-01-01),release_year.eq.${year}`,
      )
    }
    return q.range(from, to)
  }

  const vinylQuery = (from: number, to: number) => {
    let q = supabase
      .from('chart_vinyl_tracks')
      .select('*, chart_editions!inner(week_date)')
      .eq('chart_editions.is_published', true)
      .order('id', { ascending: true })
    q = year == null ? q.is('year', null) : q.eq('year', year)
    return q.range(from, to)
  }

  const [featuredRows, vinylRows] = await Promise.all([
    fetchPages<ChartFeaturedTrack & { chart_editions?: EditionEmbed }>(featuredQuery),
    fetchPages<ChartVinylTrack & { chart_editions?: EditionEmbed }>(vinylQuery),
  ])

  const rows: ArchiveSectionRow[] = []
  for (const row of featuredRows) {
    const { rest, week } = stripEdition(row)
    const pick = rest as ChartFeaturedTrack
    if (featuredArchiveYearKey(pick) !== yearKey) continue
    if (!goesToArchive(pick, week)) continue
    rows.push({ kind: 'featured', pick, weekDate: week })
  }
  for (const row of vinylRows) {
    const { rest, week } = stripEdition(row)
    const track = rest as ChartVinylTrack
    if (vinylYearKey(track.year) !== yearKey) continue
    rows.push({ kind: 'vinyl', track, weekDate: week })
  }
  return dedupeArchive(rows)
}

/** Dónde abrir un enlace compartido o del buscador, sin cargar el catálogo. */
export async function locateChartTrack(supabase: Sb, id: string): Promise<ChartLocateTarget | null> {
  const featured = await supabase
    .from('chart_featured_tracks')
    .select('release_date, release_year, chart_editions!inner(week_date, is_published)')
    .eq('id', id)
    .maybeSingle()
  if (featured.error) throw new Error(featured.error.message)
  const f = featured.data as {
    release_date: string | null
    release_year: number | null
    chart_editions: { week_date: string; is_published?: boolean } | { week_date: string; is_published?: boolean }[] | null
  } | null
  if (f) {
    const embed = f.chart_editions
    const edition = Array.isArray(embed) ? embed[0] : embed
    if (edition && edition.is_published !== false) {
      const week = edition.week_date || ''
      const pick = { release_date: f.release_date, release_year: f.release_year }
      if (goesToArchive(pick, week)) return { kind: 'archive', year: featuredArchiveYearKey(pick) }
      if (week) return { kind: 'picks', week }
    }
  }

  const vinyl = await supabase
    .from('chart_vinyl_tracks')
    .select('year, chart_editions!inner(is_published)')
    .eq('id', id)
    .maybeSingle()
  if (vinyl.error) throw new Error(vinyl.error.message)
  const v = vinyl.data as {
    year: number | null
    chart_editions: { is_published?: boolean } | { is_published?: boolean }[] | null
  } | null
  if (!v) return null
  const embed = v.chart_editions
  const edition = Array.isArray(embed) ? embed[0] : embed
  if (edition && edition.is_published === false) return null
  return { kind: 'archive', year: vinylYearKey(v.year) }
}

// ============================================
// Urna de /votatus20 (21 dic 2026): el catálogo entero por tandas
// ----------------------------------------------
// La cuenta bloqueada elegía entre las 300 más votadas y sus «+» caían siempre
// sobre las mismas canciones. Ahora elige entre todo lo publicado (tienda y
// YouTube), sin puestos ni recuentos. El índice fino se lee por cursor y se
// guarda 5 min en la lambda; cada petición filtra, baraja con la semilla de la
// cuenta y devuelve una tanda de fichas completas.
// ============================================

type CreditList = { name?: string }[] | null

type PoolFeatured = {
  id: string
  title: string | null
  mix_name: string | null
  artists: CreditList
  label: string | null
  link_url: string | null
  release_date: string | null
  release_year: number | null
}

type PoolVinyl = {
  id: string
  title: string | null
  mix_name: string | null
  artists: CreditList
  label: string | null
  year: number | null
  youtube_url: string | null
  artwork_url: string | null
  discogs_url: string | null
  format: string | null
}

type PoolProfile = {
  id: string
  name: string | null
  name_display?: string | null
  slug: string | null
  country: string | null
}

type VoteEntry = {
  id: string
  source: 'featured' | 'vinyl'
  /** null = sin año: solo sale con todas las épocas encendidas. */
  era: VoteEra | null
  scenes: VoteScene[]
  /** Créditos normalizados (remixers incluidos): con ellos no se repite artista en una tanda. */
  artists: string[]
  /** Título, versión, artistas y sello, normalizados, para el buscador. */
  hay: string
}

// `artists.country` mezcla códigos («UK», «ES», «UA») y nombres («Australia», «Ukraine»).
const ES_NAMES = new Set(['spain', 'espana'])
const UK_NAMES = new Set(['united kingdom', 'reino unido', 'england', 'scotland', 'wales', 'northern ireland', 'great britain'])
const US_NAMES = new Set(['united states', 'estados unidos', 'united states of america', 'eeuu', 'ee uu'])
const AU_NAMES = new Set(['australia', 'new zealand', 'nueva zelanda'])
const EAST_ISO = new Set([
  'ru', 'ua', 'by', 'pl', 'lv', 'lt', 'ee', 'cz', 'sk', 'hu', 'ro', 'bg',
  'rs', 'hr', 'si', 'md', 'kz', 'ge', 'ba', 'mk', 'me', 'am', 'az',
])
const EAST_NAMES = new Set([
  'russia', 'rusia', 'ukraine', 'ucrania', 'belarus', 'bielorrusia', 'poland', 'polonia',
  'latvia', 'letonia', 'lithuania', 'lituania', 'estonia', 'czech republic', 'czechia', 'chequia',
  'slovakia', 'eslovaquia', 'hungary', 'hungria', 'romania', 'rumania', 'bulgaria', 'serbia',
  'croatia', 'croacia', 'slovenia', 'eslovenia', 'moldova', 'moldavia', 'kazakhstan', 'kazajistan',
])

/** «Australia/UK» cuenta en las dos escenas. Un país que no es de ninguna va a `world`. */
function scenesFromCountry(country: string | null | undefined): VoteScene[] {
  const out = new Set<VoteScene>()
  for (const part of (country || '').split(/[/|,]/)) {
    const name = normalizeArtistKey(part)
    if (!name) continue
    const iso = (isoCountryCodeFromCode(part) || '').toLowerCase()
    if (iso === 'es' || ES_NAMES.has(name)) out.add('es')
    else if (iso === 'gb' || UK_NAMES.has(name)) out.add('uk')
    else if (iso === 'us' || US_NAMES.has(name)) out.add('us')
    else if (iso === 'au' || iso === 'nz' || AU_NAMES.has(name)) out.add('au')
    else if (EAST_ISO.has(iso) || EAST_NAMES.has(name)) out.add('east')
    else out.add('world')
  }
  return [...out]
}

/** Nombre de ficha (con las mismas variantes que los enlaces a fichas) → escenas de su país. */
function sceneIndex(rows: PoolProfile[], labelSuffixes: boolean): Map<string, VoteScene[]> {
  const opts = labelSuffixes ? { labelSuffixes: true } : undefined
  const map = new Map<string, VoteScene[]>()
  for (const row of rows) {
    const scenes = scenesFromCountry(row.country)
    if (!scenes.length) continue
    for (const raw of [row.name, row.name_display, row.slug]) {
      if (!raw) continue
      for (const key of slugLookupKeys(raw, opts)) {
        if (!map.has(key)) map.set(key, scenes)
      }
    }
  }
  return map
}

function creditNames(artists: CreditList): string[] {
  if (!Array.isArray(artists)) return []
  return artists.map((a) => (a?.name || '').trim()).filter(Boolean)
}

/**
 * Ocho tramos del id (uuid al azar: unas 3.600 filas cada uno). Cada tramo se lee por
 * cursor, en serie; los ocho van a la vez. No es `range()`: cada página entra por la
 * clave primaria en su sitio y no recorre las anteriores, así que el trabajo en la
 * base es el mismo que en una sola fila de 60 páginas, en un octavo del tiempo.
 */
const VOTE_ID_SLICES = ['0', '2', '4', '6', '8', 'a', 'c', 'e'].map((hex, i, all) => ({
  from: `${hex}0000000-0000-0000-0000-000000000000`,
  to: all[i + 1] ? `${all[i + 1]}0000000-0000-0000-0000-000000000000` : null,
}))

async function buildVotePool(supabase: Sb): Promise<VoteEntry[]> {
  // Todo por cursor (nunca `range()`): la primera lectura tras un despliegue tardaba
  // unos 10 s con las 60 páginas de tienda una detrás de otra.
  const [featuredSlices, vinyl, artistRows, labelRows] = await Promise.all([
    Promise.all(
      VOTE_ID_SLICES.map(({ from, to }) =>
        fetchAllPagesByCursor<PoolFeatured>((after, limit) => {
          let q = supabase
            .from('chart_featured_tracks')
            .select('id, title, mix_name, artists, label, link_url, release_date, release_year, chart_editions!inner(week_date)')
            .eq('chart_editions.is_published', true)
          q = after ? q.gt('id', after) : q.gte('id', from)
          if (to) q = q.lt('id', to)
          return q.order('id', { ascending: true }).limit(limit)
        }, PAGE),
      ),
    ),
    fetchAllPagesByCursor<PoolVinyl>((after, limit) => {
      let q = supabase
        .from('chart_vinyl_tracks')
        .select('id, title, mix_name, artists, label, year, youtube_url, artwork_url, discogs_url, format, chart_editions!inner(week_date)')
        .eq('chart_editions.is_published', true)
      if (after) q = q.gt('id', after)
      return q.order('id', { ascending: true }).limit(limit)
    }, PAGE),
    fetchAllPagesByCursor<PoolProfile>((after, limit) => {
      let q = supabase.from('artists').select('id, name, name_display, slug, country')
      if (after) q = q.gt('id', after)
      return q.order('id', { ascending: true }).limit(limit)
    }, PAGE),
    fetchAllPagesByCursor<PoolProfile>((after, limit) => {
      let q = supabase.from('labels').select('id, name, slug, country')
      if (after) q = q.gt('id', after)
      return q.order('id', { ascending: true }).limit(limit)
    }, PAGE),
  ])

  const featured = featuredSlices.flat()
  const artistScenes = sceneIndex(artistRows, false)
  const labelScenes = sceneIndex(labelRows, true)
  const artistCache = new Map<string, VoteScene[] | null>()
  const labelCache = new Map<string, VoteScene[] | null>()
  const lookup = (
    raw: string,
    index: Map<string, VoteScene[]>,
    cache: Map<string, VoteScene[] | null>,
    labelSuffixes: boolean,
  ): VoteScene[] | null => {
    const cached = cache.get(raw)
    if (cached !== undefined) return cached
    let found: VoteScene[] | null = null
    for (const key of slugLookupKeys(raw, labelSuffixes ? { labelSuffixes: true } : undefined)) {
      const hit = index.get(key)
      if (hit) {
        found = hit
        break
      }
    }
    cache.set(raw, found)
    return found
  }
  // Escena = país de cualquiera de los acreditados; si nadie tiene ficha, el del sello.
  const scenesOf = (names: string[], label: string | null): VoteScene[] => {
    const out = new Set<VoteScene>()
    for (const name of names) {
      for (const scene of lookup(name, artistScenes, artistCache, false) ?? []) out.add(scene)
    }
    if (!out.size && label?.trim()) {
      for (const scene of lookup(label.trim(), labelScenes, labelCache, true) ?? []) out.add(scene)
    }
    return out.size ? [...out] : ['none']
  }
  const entry = (
    id: string,
    source: VoteEntry['source'],
    year: number | null,
    row: { title: string | null; mix_name: string | null; artists: CreditList; label: string | null },
  ): VoteEntry => {
    const names = creditNames(row.artists)
    return {
      id,
      source,
      era: voteEraOfYear(year),
      scenes: scenesOf(names, row.label),
      artists: [...new Set(names.map(normalizeArtistKey).filter(Boolean))],
      hay: normalizeArtistKey([row.title, row.mix_name, names.join(' '), row.label].filter(Boolean).join(' ')),
    }
  }

  const pool: VoteEntry[] = []
  const seen = new Set<string>()
  for (const f of featured) {
    const key = normalizeTrackCanonicalUrl(f.link_url) || fallbackTrackCanonicalKey('featured', f.id)
    if (seen.has(key)) continue
    seen.add(key)
    const day = (f.release_date || '').slice(0, 4)
    pool.push(entry(f.id, 'featured', /^\d{4}$/.test(day) ? Number(day) : f.release_year, f))
  }
  // El mismo vinilo en dos ediciones: se queda la fila que mejor se ve, como en el archivo.
  const vinylBest = new Map<string, { row: PoolVinyl; score: number }>()
  for (const v of vinyl) {
    const key = vinylTrackDedupKey(v.title, v.mix_name, v.artists)
    const score = vinylRowDisplayScore(v)
    const prev = vinylBest.get(key)
    if (!prev || score > prev.score) vinylBest.set(key, { row: v, score })
  }
  for (const { row: v } of vinylBest.values()) {
    const key = normalizeTrackCanonicalUrl(v.youtube_url) || fallbackTrackCanonicalKey('vinyl', v.id)
    if (seen.has(key)) continue
    seen.add(key)
    pool.push(entry(v.id, 'vinyl', v.year, v))
  }
  return pool
}

const VOTE_POOL_TTL_MS = 5 * 60 * 1000
let votePool: { at: number; entries: VoteEntry[] } | null = null
let votePoolBuild: Promise<VoteEntry[]> | null = null

function refreshVotePool(supabase: Sb): Promise<VoteEntry[]> {
  if (!votePoolBuild) {
    // Una lectura fallida no se queda guardada: la siguiente petición lo reintenta.
    votePoolBuild = buildVotePool(supabase)
      .then((entries) => {
        votePool = { at: Date.now(), entries }
        return entries
      })
      .finally(() => {
        votePoolBuild = null
      })
  }
  return votePoolBuild
}

/**
 * Solo espera la primera petición de cada lambda. Después, un índice caducado se
 * sirve tal cual y se rehace por detrás (21 dic 2026: a los 5 min el siguiente
 * visitante volvía a esperar la lectura entera). Un tema nuevo tarda una petición
 * más en salir; una fila borrada se salta al pedir las fichas.
 */
async function getVotePool(supabase: Sb): Promise<VoteEntry[]> {
  const current = votePool
  if (!current) return refreshVotePool(supabase)
  if (Date.now() - current.at >= VOTE_POOL_TTL_MS) {
    waitUntil(refreshVotePool(supabase).catch(() => current.entries))
  }
  return current.entries
}

/**
 * Tanda `batchIndex` de la baraja sin repetir artista dentro de la tanda. Quien tiene
 * 1.400 temas en el catálogo no ocupa uno de cada veinte huecos; sus temas no se
 * pierden, salen en tandas posteriores. Si ya no quedan artistas distintos, la
 * tanda se completa con lo que haya, en orden.
 */
function batchWithoutRepeats(ordered: VoteEntry[], batchIndex: number, size: number): VoteEntry[] {
  let pending = ordered
  for (let b = 0; ; b++) {
    const taken: VoteEntry[] = []
    const used = new Set<string>()
    let rest: VoteEntry[] = []
    for (let i = 0; i < pending.length; i++) {
      if (taken.length >= size) {
        rest = rest.concat(pending.slice(i))
        break
      }
      const e = pending[i]
      if (e.artists.some((a) => used.has(a))) {
        rest.push(e)
        continue
      }
      for (const a of e.artists) used.add(a)
      taken.push(e)
    }
    if (taken.length < size && rest.length) taken.push(...rest.splice(0, size - taken.length))
    if (b === batchIndex) return taken
    if (!rest.length) return []
    pending = rest
  }
}

/** Misma forma que una fila del Top histórico, sin puesto ni recuentos (van a cero). */
export type VotePoolTrack = {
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
  bandcamp_url: string | null
  sample_url: string | null
  full_audio_url: string | null
  platform: string | null
  playback_kind: 'beatport' | 'bandcamp' | 'youtube'
  save_count: number
  unique_users: number
  first_saved_at: string | null
  last_saved_at: string | null
  sources: ('featured' | 'vinyl')[]
  primary: { source: 'featured' | 'vinyl'; id: string; week_date: string | null }
  beatport_share_origin: null
}

const VOTE_FEATURED_COLS =
  'id, title, mix_name, artists, label, release_year, release_date, bpm, music_key, artwork_url, link_url, platform, spotify_url, tidal_url, bandcamp_url, sample_url, full_audio_url, chart_editions!inner(week_date)'
const VOTE_VINYL_COLS = 'id, title, mix_name, artists, label, year, artwork_url, discogs_url, youtube_url'

type VoteFeaturedRow = Pick<
  ChartFeaturedTrack,
  | 'id' | 'title' | 'mix_name' | 'artists' | 'label' | 'release_year' | 'release_date' | 'bpm' | 'music_key'
  | 'artwork_url' | 'link_url' | 'platform' | 'spotify_url' | 'tidal_url' | 'bandcamp_url' | 'sample_url' | 'full_audio_url'
> & { chart_editions?: EditionEmbed }

type VoteVinylRow = Pick<
  ChartVinylTrack,
  'id' | 'title' | 'mix_name' | 'artists' | 'label' | 'year' | 'artwork_url' | 'discogs_url' | 'youtube_url'
>

const VOTE_BLANK = {
  rank: 0,
  save_count: 0,
  unique_users: 0,
  first_saved_at: null,
  last_saved_at: null,
  beatport_share_origin: null,
} as const

function featuredVoteTrack(f: VoteFeaturedRow): VotePoolTrack {
  const hosted = f.platform === 'hosted'
  return {
    ...VOTE_BLANK,
    canonical_key: normalizeTrackCanonicalUrl(f.link_url) || fallbackTrackCanonicalKey('featured', f.id),
    title: f.title,
    mix_name: f.mix_name || null,
    artists: creditNames(f.artists).join(', '),
    label: f.label || null,
    year: f.release_year,
    release_date: f.release_date,
    bpm: f.bpm,
    music_key: f.music_key || null,
    artwork_url: f.artwork_url,
    external_url: hosted ? null : f.link_url,
    youtube_url: null,
    spotify_url: f.spotify_url ?? null,
    tidal_url: f.tidal_url ?? null,
    bandcamp_url: f.bandcamp_url ?? null,
    sample_url: f.sample_url,
    full_audio_url: f.full_audio_url ?? null,
    platform: f.platform || null,
    playback_kind: f.platform === 'bandcamp' ? 'bandcamp' : 'beatport',
    sources: ['featured'],
    primary: { source: 'featured', id: f.id, week_date: editionWeek(f.chart_editions ?? null) || null },
  }
}

function vinylVoteTrack(v: VoteVinylRow): VotePoolTrack {
  const youtube = (v.youtube_url || '').trim() || null
  return {
    ...VOTE_BLANK,
    canonical_key: normalizeTrackCanonicalUrl(youtube) || fallbackTrackCanonicalKey('vinyl', v.id),
    title: v.title,
    mix_name: v.mix_name || null,
    artists: creditNames(v.artists).join(', '),
    label: v.label || null,
    year: v.year,
    release_date: null,
    bpm: null,
    music_key: null,
    artwork_url: v.artwork_url,
    external_url: v.discogs_url || youtube,
    youtube_url: youtube,
    spotify_url: null,
    tidal_url: null,
    bandcamp_url: null,
    sample_url: null,
    full_audio_url: null,
    platform: null,
    playback_kind: 'youtube',
    sources: ['vinyl'],
    primary: { source: 'vinyl', id: v.id, week_date: null },
  }
}

async function loadVoteRows(supabase: Sb, picked: VoteEntry[]): Promise<VotePoolTrack[]> {
  const featuredIds = picked.filter((e) => e.source === 'featured').map((e) => e.id)
  const vinylIds = picked.filter((e) => e.source === 'vinyl').map((e) => e.id)
  const [featuredRes, vinylRes] = await Promise.all([
    featuredIds.length
      ? supabase.from('chart_featured_tracks').select(VOTE_FEATURED_COLS).in('id', featuredIds)
      : null,
    vinylIds.length ? supabase.from('chart_vinyl_tracks').select(VOTE_VINYL_COLS).in('id', vinylIds) : null,
  ])
  if (featuredRes?.error) throw new Error(featuredRes.error.message)
  if (vinylRes?.error) throw new Error(vinylRes.error.message)

  const byId = new Map<string, VotePoolTrack>()
  for (const f of (featuredRes?.data ?? []) as unknown as VoteFeaturedRow[]) byId.set(f.id, featuredVoteTrack(f))
  for (const v of (vinylRes?.data ?? []) as unknown as VoteVinylRow[]) byId.set(v.id, vinylVoteTrack(v))
  // Una fila borrada entre el índice y esta lectura se salta, sin romper la tanda.
  return picked.map((e) => byId.get(e.id)).filter((t): t is VotePoolTrack => !!t)
}

export type VoteBatchQuery = {
  /** null = sin filtro (todo encendido). */
  eras: VoteEra[] | null
  scenes: VoteScene[] | null
  formats: VoteFormat[] | null
  /** Buscador: todas las palabras tienen que estar en título, versión, artistas o sello. */
  q: string
  /** Id de la cuenta: fija su baraja. */
  seed: string
  batch: number
}

export async function loadVoteBatch(
  supabase: Sb,
  query: VoteBatchQuery,
): Promise<{ tracks: VotePoolTrack[]; total: number; hasMore: boolean }> {
  const pool = await getVotePool(supabase)
  const tokens = normalizeArtistKey(query.q).split(' ').filter(Boolean)
  const eras = query.eras ? new Set<VoteEra>(query.eras) : null
  const scenes = query.scenes ? new Set<VoteScene>(query.scenes) : null
  const formats = query.formats ? new Set<VoteFormat>(query.formats) : null

  const keyed: { key: number; entry: VoteEntry }[] = []
  for (const entry of pool) {
    if (formats && !formats.has(entry.source === 'vinyl' ? 'youtube' : 'store')) continue
    if (eras && (!entry.era || !eras.has(entry.era))) continue
    if (scenes && !entry.scenes.some((s) => scenes.has(s))) continue
    if (tokens.some((token) => !entry.hay.includes(token))) continue
    keyed.push({ key: voteOrderKey(query.seed, entry.id), entry })
  }
  keyed.sort((a, b) => a.key - b.key || (a.entry.id < b.entry.id ? -1 : 1))
  const ordered = keyed.map((k) => k.entry)

  const total = ordered.length
  const start = query.batch * VOTE_POOL_BATCH
  if (start >= total) return { tracks: [], total, hasMore: false }
  // Quien busca un artista quiere ver sus temas seguidos: ahí no se reparte.
  const picked = tokens.length
    ? ordered.slice(start, start + VOTE_POOL_BATCH)
    : batchWithoutRepeats(ordered, query.batch, VOTE_POOL_BATCH)
  const tracks = await loadVoteRows(supabase, picked)
  return { tracks, total, hasMore: start + VOTE_POOL_BATCH < total }
}
