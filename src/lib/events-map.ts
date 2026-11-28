// ============================================
// OPTIMAL BREAKS — Mapa de próximos eventos (/events/map)
// ----------------------------------------------
// Un panel grande de España por provincias (Canarias en recuadro) y tres
// pequeños: Reino Unido, Estados Unidos y Australia. No es un mapamundi a
// escala: cada panel lleva su propia proyección.
//
// Solo servidor: la geometría (data/geo/*.json) se convierte aquí en trazos
// SVG y al cliente solo viajan esos trazos. El recuento por provincia y por
// ciudad lo hace el cliente (EventsMap), con el mismo «hoy» que el listado.
//
// Coordenadas de cada evento, por orden: data/geo/event-places.json (ciudad),
// `events.coords`, y si la ciudad es nueva, Nominatim desde el servidor (con
// caché de 30 días). `events.coords` no se escribe: es del enlace a Google
// Maps de la ficha.
// ============================================

import spainGeo from '../../data/geo/spain-provinces.json'
import panelsGeo from '../../data/geo/events-map-panels.json'
import placeSeed from '../../data/geo/event-places.json'
import { normalizeEventCountry } from '@/lib/event-country'
import { CANARY_PROVINCES, normalizePlace, provinceAt, provinceFromText } from '@/lib/spain-map'
import { eventNoticeKind } from '@/types/database'

type Pt = [number, number]
type Box = { w: number; e: number; s: number; n: number }
type Coords = { lat: number; lng: number }

export type MapPanelId = 'uk' | 'us' | 'au'

export type MapProvince = {
  name: string
  d: string
  /** Centro del número de fechas. */
  lx: number
  ly: number
  /** Canarias: va en el recuadro y solo enseña el número. */
  inset: boolean
}

export type MapPanel = {
  id: MapPanelId
  /** País canónico (inglés), igual que el filtro «País». */
  country: string
  width: number
  height: number
  land: string
  borders: string | null
  context: string
}

export type MapPlace = {
  key: string
  panel: 'es' | MapPanelId | 'other'
  city: string
  country: string
  province: string | null
  /** Posición en el SVG de su panel; null si no hay coordenadas. */
  x: number | null
  y: number | null
}

export type EventsMapData = {
  spain: {
    width: number
    height: number
    context: string
    provinces: MapProvince[]
    canaryBox: { x: number; y: number; width: number; height: number }
  }
  panels: MapPanel[]
  places: Record<string, MapPlace>
  /** id del evento → clave de `places`. Solo eventos con fecha vigente. */
  eventPlace: Record<string, string>
}

export type MapEventRow = {
  id: string
  date_start: string | null
  date_end: string | null
  city: string | null
  country: string | null
  location: string | null
  coords: unknown
  tags?: string[] | null
}

const SPAIN = spainGeo as unknown as { provinces: { name: string; rings: Pt[][] }[] }
const PANELS = panelsGeo as unknown as {
  views: Record<'es' | MapPanelId, Box>
  spainContext: Pt[][]
  uk: { land: Pt[][]; context: Pt[][] }
  au: { land: Pt[][]; context: Pt[][] }
  us: { land: Pt[][]; borders: Pt[][]; context: Pt[][] }
}
const SEED = placeSeed as Record<string, Coords>

const rad = (deg: number) => (deg * Math.PI) / 180
const r1 = (n: number) => Math.round(n * 10) / 10

// ---------- Trazos ----------

function ringAreaPx(ring: Pt[]): number {
  let a = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
  return Math.abs(a / 2)
}

function project(rings: Pt[][], px: (lng: number, lat: number) => Pt): Pt[][] {
  return rings.map((ring) => ring.map(([lng, lat]) => px(lng, lat)))
}

/** Douglas-Peucker sobre una línea abierta: quita lo que se desvía menos de `tol` píxeles. */
function thin(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3 || tol <= 0) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = 1
  keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [from, to] = stack.pop()!
    const [ax, ay] = pts[from]
    const dx = pts[to][0] - ax
    const dy = pts[to][1] - ay
    const len = Math.hypot(dx, dy)
    let worst = 0
    let at = -1
    for (let i = from + 1; i < to; i++) {
      const d = len ? Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / len : Math.hypot(pts[i][0] - ax, pts[i][1] - ay)
      if (d > worst) {
        worst = d
        at = i
      }
    }
    if (at > 0 && worst > tol) {
      keep[at] = 1
      stack.push([from, at], [at, to])
    }
  }
  return pts.filter((_, i) => keep[i])
}

/**
 * Anillos ya en píxeles → `d`. Cada punto se ajusta a una rejilla de `grid`
 * píxeles, se quitan los repetidos y lo que se desvía menos de `tol`, y el
 * trazo se escribe en relativo (`l` con saltos cortos): pesa bastante menos
 * que en absoluto. Salta islotes.
 */
function pathOf(
  rings: Pt[][],
  { closed = true, minArea = 3, grid = 0.5, tol = 0.3 }: { closed?: boolean; minArea?: number; grid?: number; tol?: number } = {},
): string {
  const snap = (v: number) => Math.round(v / grid) * grid
  let d = ''
  for (const ring of rings) {
    if (closed && ringAreaPx(ring) < minArea) continue
    let pts: Pt[] = []
    for (const [rx, ry] of ring) {
      const x = snap(rx)
      const y = snap(ry)
      const a = pts[pts.length - 1]
      if (a && a[0] === x && a[1] === y) continue
      pts.push([x, y])
    }
    if (closed && pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop()
    if (closed && pts.length > 4) {
      // Anillo cerrado: se parte por el punto más lejano al primero y se afina cada mitad.
      let far = 1
      for (let i = 2; i < pts.length; i++) {
        if (Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]) > Math.hypot(pts[far][0] - pts[0][0], pts[far][1] - pts[0][1])) far = i
      }
      pts = [...thin(pts.slice(0, far + 1), tol).slice(0, -1), ...thin([...pts.slice(far), pts[0]], tol).slice(0, -1)]
    } else if (!closed) {
      pts = thin(pts, tol)
    }
    if (pts.length < (closed ? 3 : 2)) continue
    let out = `M${r1(pts[0][0])},${r1(pts[0][1])}l`
    for (let i = 1; i < pts.length; i++) out += `${i > 1 ? ' ' : ''}${r1(pts[i][0] - pts[i - 1][0])},${r1(pts[i][1] - pts[i - 1][1])}`
    d += `${out}${closed ? 'z' : ''}`
  }
  return d
}

function inRing(x: number, y: number, ring: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function distToRing(x: number, y: number, ring: Pt[]): number {
  let best = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j]
    const [bx, by] = ring[i]
    const dx = bx - ax
    const dy = by - ay
    const len = dx * dx + dy * dy
    const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0
    const d = Math.hypot(x - (ax + dx * t), y - (ay + dy * t))
    if (d < best) best = d
  }
  return best
}

/**
 * Centro del número de una provincia: dentro del contorno, lejos del borde y
 * sin tapar ningún punto de ciudad. El nombre no se rotula: con los puntos,
 * en las provincias andaluzas no cabe; va en las fichas de debajo del mapa.
 */
function placeLabel(fullRing: Pt[], avoid: Pt[]): Pt {
  // Para colocar un rótulo sobra detalle: con uno de cada tres puntos basta.
  const ring = fullRing.length > 90 ? fullRing.filter((_, i) => i % 3 === 0) : fullRing
  let w = Infinity
  let e = -Infinity
  let top = Infinity
  let bottom = -Infinity
  for (const [x, y] of ring) {
    if (x < w) w = x
    if (x > e) e = x
    if (y < top) top = y
    if (y > bottom) bottom = y
  }
  const cx = (w + e) / 2
  const cy = (top + bottom) / 2
  const HALF = 12
  const N = 22
  let best: { x: number; y: number; score: number } | null = null
  for (let i = 1; i < N; i++) {
    for (let j = 1; j < N; j++) {
      const x = w + ((e - w) * i) / N
      const y = top + ((bottom - top) * j) / N
      if (!inRing(x, y, ring)) continue
      let outside = 0
      for (const [sx, sy] of [[x - HALF, y - HALF], [x + HALF, y - HALF], [x - HALF, y + HALF], [x + HALF, y + HALF]]) {
        if (!inRing(sx, sy, ring)) outside++
      }
      let covered = 0
      for (const [dx, dy] of avoid) {
        if (Math.abs(dx - x) < HALF + 6 && Math.abs(dy - y) < HALF + 6) covered++
      }
      const penalty = outside * 40 + covered * 45 + Math.hypot(x - cx, y - cy) * 0.12
      // Lo más que suma el borde son 30: si ni así gana, no hace falta medirlo.
      if (best && 30 - penalty <= best.score) continue
      const score = Math.min(distToRing(x, y, ring), 30) - penalty
      if (!best || score > best.score) best = { x, y, score }
    }
  }
  return best ? [best.x, best.y] : [cx, cy]
}

// ---------- España ----------

const ES_WIDTH = 760
const ES_VIEW = PANELS.views.es
const ES_KX = Math.cos(rad((ES_VIEW.s + ES_VIEW.n) / 2))
const ES_SCALE = ES_WIDTH / ((ES_VIEW.e - ES_VIEW.w) * ES_KX)
const ES_HEIGHT = Math.round((ES_VIEW.n - ES_VIEW.s) * ES_SCALE)
const esPx = (lng: number, lat: number): Pt => [(lng - ES_VIEW.w) * ES_KX * ES_SCALE, (ES_VIEW.n - lat) * ES_SCALE]

// Canarias: recuadro abajo a la izquierda, sobre el Atlántico.
const CAN_VIEW: Box = { w: -18.35, e: -13.25, s: 27.5, n: 29.5 }
const CAN_BOX = { x: 10, width: 168, height: 0, y: 0 }
const CAN_KX = Math.cos(rad(28.5))
const CAN_PAD = 8
const CAN_TITLE = 16
const CAN_SCALE = (CAN_BOX.width - CAN_PAD * 2) / ((CAN_VIEW.e - CAN_VIEW.w) * CAN_KX)
CAN_BOX.height = Math.round((CAN_VIEW.n - CAN_VIEW.s) * CAN_SCALE + CAN_PAD * 2 + CAN_TITLE)
CAN_BOX.y = ES_HEIGHT - CAN_BOX.height - 10
const canPx = (lng: number, lat: number): Pt => [
  CAN_BOX.x + CAN_PAD + (lng - CAN_VIEW.w) * CAN_KX * CAN_SCALE,
  CAN_BOX.y + CAN_TITLE + CAN_PAD + (CAN_VIEW.n - lat) * CAN_SCALE,
]

type ProvinceShape = { name: string; inset: boolean; rings: Pt[][]; main: Pt[]; d: string }

const ES_PROVINCES: ProvinceShape[] = SPAIN.provinces.map((p) => {
  const inset = CANARY_PROVINCES.has(p.name)
  const rings = project(p.rings, inset ? canPx : esPx)
  const main = rings.reduce((a, b) => (ringAreaPx(b) > ringAreaPx(a) ? b : a))
  return { name: p.name, inset, rings, main, d: pathOf(rings, { minArea: inset ? 1 : 3, grid: inset ? 0.5 : 1, tol: inset ? 0.3 : 0.55 }) }
})
const ES_CONTEXT = pathOf(project(PANELS.spainContext, esPx), { grid: 1, tol: 0.8 })

/**
 * España en pequeño para el anuncio de la cabecera de /events: mismos ejes
 * que el mapa grande, con mucho menos detalle porque se pinta a unos 200 px
 * de ancho.
 */
export type EventsMapMini = {
  width: number
  height: number
  context: string
  provinces: { name: string; d: string }[]
  canaryBox: { x: number; y: number; width: number; height: number }
}

export const EVENTS_MAP_MINI: EventsMapMini = {
  width: ES_WIDTH,
  height: ES_HEIGHT,
  context: pathOf(project(PANELS.spainContext, esPx), { grid: 3, tol: 4, minArea: 80 }),
  provinces: ES_PROVINCES.map((p) => ({ name: p.name, d: pathOf(p.rings, { grid: p.inset ? 2 : 3, tol: p.inset ? 1.5 : 3.2, minArea: p.inset ? 8 : 60 }) })).filter((p) => p.d),
  canaryBox: { x: CAN_BOX.x, y: CAN_BOX.y, width: CAN_BOX.width, height: CAN_BOX.height },
}

// ---------- Paneles ----------

type Projection = (lng: number, lat: number) => Pt

function equirect(view: Box, width: number): { px: Projection; height: number } {
  const kx = Math.cos(rad((view.s + view.n) / 2))
  const scale = width / ((view.e - view.w) * kx)
  return {
    px: (lng, lat) => [(lng - view.w) * kx * scale, (view.n - lat) * scale],
    height: Math.round((view.n - view.s) * scale),
  }
}

/** Albers cónica de áreas iguales (los 48 estados contiguos): la silueta de siempre. */
function albersUsa(land: Pt[][], width: number, pad: number): { px: Projection; height: number } {
  const p1 = rad(29.5)
  const p2 = rad(45.5)
  const n = (Math.sin(p1) + Math.sin(p2)) / 2
  const c = Math.cos(p1) ** 2 + 2 * n * Math.sin(p1)
  const rho0 = Math.sqrt(c - 2 * n * Math.sin(rad(37.5))) / n
  const raw = (lng: number, lat: number): Pt => {
    const rho = Math.sqrt(Math.max(0, c - 2 * n * Math.sin(rad(lat)))) / n
    const theta = n * rad(lng + 96)
    return [rho * Math.sin(theta), -(rho0 - rho * Math.cos(theta))]
  }
  let w = Infinity
  let e = -Infinity
  let top = Infinity
  let bottom = -Infinity
  for (const ring of land) {
    for (const [lng, lat] of ring) {
      const [x, y] = raw(lng, lat)
      if (x < w) w = x
      if (x > e) e = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  const scale = (width - pad * 2) / (e - w)
  return {
    px: (lng, lat) => {
      const [x, y] = raw(lng, lat)
      return [pad + (x - w) * scale, pad + (y - top) * scale]
    },
    height: Math.round((bottom - top) * scale + pad * 2),
  }
}

type PanelDef = MapPanel & { px: Projection }

function buildPanels(): PanelDef[] {
  const uk = equirect(PANELS.views.uk, 170)
  const au = equirect(PANELS.views.au, 270)
  const us = albersUsa(PANELS.us.land, 440, 14)
  return [
    {
      id: 'us',
      country: 'United States',
      width: 440,
      height: us.height,
      land: pathOf(project(PANELS.us.land, us.px)),
      borders: pathOf(project(PANELS.us.borders, us.px), { closed: false }),
      context: pathOf(project(PANELS.us.context, us.px)),
      px: us.px,
    },
    {
      id: 'uk',
      country: 'United Kingdom',
      width: 170,
      height: uk.height,
      land: pathOf(project(PANELS.uk.land, uk.px), { minArea: 1.5 }),
      borders: null,
      context: pathOf(project(PANELS.uk.context, uk.px)),
      px: uk.px,
    },
    {
      id: 'au',
      country: 'Australia',
      width: 270,
      height: au.height,
      land: pathOf(project(PANELS.au.land, au.px), { minArea: 1.5 }),
      borders: null,
      context: pathOf(project(PANELS.au.context, au.px)),
      px: au.px,
    },
  ]
}

const PANEL_DEFS = buildPanels()
const PANEL_BY_COUNTRY = new Map(PANEL_DEFS.map((p) => [p.country, p]))

// ---------- Lugares ----------

/** Clave de ciudad: la misma en data/geo/event-places.json (scripts/geo-event-places.mjs). */
export function eventPlaceKey(city: string | null | undefined, country: string | null | undefined): string {
  return `${normalizePlace(city)}|${normalizePlace(normalizeEventCountry(country))}`
}

function coordsOf(raw: unknown): Coords | null {
  const c = raw as { lat?: unknown; lng?: unknown } | null
  const lat = Number(c?.lat)
  const lng = Number(c?.lng)
  return c && Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? { lat, lng } : null
}

/** «Guadalcacín (Jerez de la Frontera), Cádiz» → «Guadalcacín». */
function shortCity(city: string): string {
  return city.split(/[,(]/)[0].trim() || city.trim()
}

const GEOCODE_REVALIDATE = 60 * 60 * 24 * 30
const GEOCODE_TIMEOUT_MS = 2500
/** Ciudades nuevas que se piden a Nominatim en un mismo pintado; el resto, al siguiente. */
const GEOCODE_MAX_PER_RENDER = 2
const GEOCODE_RETRY_MS = 30 * 60 * 1000
const geocodeMemo = new Map<string, Coords>()
const labelMemo = new Map<string, Pt>()
const geocodeFailedAt = new Map<string, number>()

/**
 * Ciudad que no está en el JSON: se pregunta a Nominatim una vez y la
 * respuesta queda en la Data Cache 30 días. Si falla o tarda, el evento se
 * queda sin punto (España: provincia por el texto) y se reintenta más tarde.
 */
async function geocodeCity(key: string, city: string, country: string): Promise<{ coords: Coords | null; slow: boolean }> {
  const started = Date.now()
  const q = [city, country].filter(Boolean).join(', ')
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'OptimalBreaks/1.0 (contacto@eskaladigital.com)', 'Accept-Language': 'es' },
      next: { revalidate: GEOCODE_REVALIDATE },
      signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
    } as RequestInit)
    const hit = res.ok ? ((await res.json()) as { lat?: string; lon?: string }[])[0] : null
    const lat = Number(hit?.lat)
    const lng = Number(hit?.lon)
    if (hit && Number.isFinite(lat) && Number.isFinite(lng)) {
      const coords = { lat: Math.round(lat * 1e4) / 1e4, lng: Math.round(lng * 1e4) / 1e4 }
      geocodeMemo.set(key, coords)
      return { coords, slow: Date.now() - started > 40 }
    }
  } catch {
    // sin red, tiempo agotado o respuesta rara: se trata como «no se sabe»
  }
  geocodeFailedAt.set(key, Date.now())
  return { coords: null, slow: Date.now() - started > 40 }
}

function ymdUtc(daysFromToday: number): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + daysFromToday)
  return d.toISOString().slice(0, 10)
}

/**
 * Datos del mapa para el listado. `events` es el listado completo: aquí solo
 * se colocan los que siguen vigentes (con dos días de margen; el corte exacto
 * de «hoy» lo hace el cliente) y no están cancelados.
 */
export async function buildEventsMap(events: MapEventRow[]): Promise<EventsMapData> {
  const cutoff = ymdUtc(-2)
  const places: Record<string, MapPlace> = {}
  const eventPlace: Record<string, string> = {}
  let lookups = 0

  for (const e of events) {
    const last = String(e.date_end || e.date_start || '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(last) || last < cutoff) continue
    if (eventNoticeKind(e) === 'cancelled') continue

    const city = String(e.city || '').trim()
    const country = normalizeEventCountry(e.country)
    const key = city ? eventPlaceKey(city, country) : `|${normalizePlace(country)}`
    eventPlace[e.id] = key
    if (places[key]) continue

    let coords: Coords | null = SEED[key] ?? geocodeMemo.get(key) ?? coordsOf(e.coords)
    if (!coords && city && lookups < GEOCODE_MAX_PER_RENDER) {
      const failed = geocodeFailedAt.get(key)
      if (!failed || Date.now() - failed > GEOCODE_RETRY_MS) {
        const found = await geocodeCity(key, city, country)
        coords = found.coords
        // Una respuesta que sale de la caché no gasta cupo.
        if (found.slow) lookups++
      }
    }

    const panelDef = PANEL_BY_COUNTRY.get(country) ?? null
    let panel: MapPlace['panel'] = 'other'
    let province: string | null = null
    let at: Pt | null = null

    if (country === 'Spain' || !country) {
      province = (coords ? provinceAt(coords.lat, coords.lng) : null) ?? provinceFromText(city, e.location)
      if (province) {
        panel = 'es'
        if (coords) at = (CANARY_PROVINCES.has(province) ? canPx : esPx)(coords.lng, coords.lat)
      }
    } else if (panelDef) {
      panel = panelDef.id
      if (coords) {
        const [x, y] = panelDef.px(coords.lng, coords.lat)
        // Alaska, Hawái o territorios de ultramar caen fuera del panel: cuentan, sin punto.
        if (x >= 4 && x <= panelDef.width - 4 && y >= 4 && y <= panelDef.height - 4) at = [x, y]
      }
    }

    places[key] = {
      key,
      panel,
      city: shortCity(city),
      country,
      province,
      x: at ? r1(at[0]) : null,
      y: at ? r1(at[1]) : null,
    }
  }

  const dotsByProvince = new Map<string, Pt[]>()
  for (const p of Object.values(places)) {
    if (p.panel !== 'es' || !p.province) continue
    const list = dotsByProvince.get(p.province) ?? []
    if (p.x != null && p.y != null) list.push([p.x, p.y])
    dotsByProvince.set(p.province, list)
  }

  const provinces: MapProvince[] = ES_PROVINCES.map((p) => {
    // La etiqueta solo se pinta en provincias con eventos: el resto no la calcula.
    const dots = dotsByProvince.get(p.name)
    let label: Pt = [0, 0]
    if (dots) {
      // Mismos puntos que en el pintado anterior (lo normal): se reutiliza.
      const memoKey = `${p.name}|${dots.map(([x, y]) => `${x},${y}`).sort().join(';')}`
      label = labelMemo.get(memoKey) ?? placeLabel(p.main, p.inset ? [] : dots)
      if (labelMemo.size > 500) labelMemo.clear()
      labelMemo.set(memoKey, label)
    }
    return { name: p.name, d: p.d, lx: r1(label[0]), ly: r1(label[1]), inset: p.inset }
  })

  return {
    spain: {
      width: ES_WIDTH,
      height: ES_HEIGHT,
      context: ES_CONTEXT,
      provinces,
      canaryBox: { x: CAN_BOX.x, y: CAN_BOX.y, width: CAN_BOX.width, height: CAN_BOX.height },
    },
    panels: PANEL_DEFS.map((p) => ({
      id: p.id,
      country: p.country,
      width: p.width,
      height: p.height,
      land: p.land,
      borders: p.borders,
      context: p.context,
    })),
    places,
    eventPlace,
  }
}

export type EventsMapSummary = {
  /** Fechas vigentes, sin cancelados. */
  total: number
  /** Provincia española → fechas. */
  byProvince: Record<string, number>
  /** País canónico → fechas, de más a menos. */
  countries: { country: string; count: number }[]
}

/**
 * Resumen para el anuncio del mapa en /events. Aquí «hoy» lo pone el servidor
 * (día de Madrid), no el navegador: es un titular, no el recuento del mapa.
 */
export async function summarizeEventsMap(events: MapEventRow[]): Promise<EventsMapSummary> {
  const data = await buildEventsMap(events)
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())
  const byProvince: Record<string, number> = {}
  const byCountry = new Map<string, number>()
  let total = 0
  for (const e of events) {
    const place = data.places[data.eventPlace[e.id] ?? '']
    if (!place) continue
    const last = String(e.date_end || e.date_start || '').slice(0, 10)
    if (last < today) continue
    total++
    const country = place.panel === 'es' ? 'Spain' : place.country
    byCountry.set(country, (byCountry.get(country) ?? 0) + 1)
    if (place.panel === 'es' && place.province) byProvince[place.province] = (byProvince[place.province] ?? 0) + 1
  }
  return {
    total,
    byProvince,
    countries: Array.from(byCountry, ([country, count]) => ({ country, count })).sort((a, b) => b.count - a.count || a.country.localeCompare(b.country)),
  }
}
