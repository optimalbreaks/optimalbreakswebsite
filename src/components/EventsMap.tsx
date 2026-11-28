'use client'

// ============================================
// OPTIMAL BREAKS — Mapa de próximos eventos (/events/map)
// España por provincias en grande; Estados Unidos, Reino Unido y Australia
// en paneles. Los trazos vienen hechos del servidor (src/lib/events-map.ts);
// aquí se cuenta qué sigue vigente hoy y se pinta. Tocar una provincia, un
// punto o un país filtra el listado de EventsExplorer.
// ============================================

import { useMemo, useState, type KeyboardEvent } from 'react'
import type { EventsMapData, MapPanel, MapPlace } from '@/lib/events-map'
import { eventNoticeKind, type BreakEvent } from '@/types/database'

export type EventsMapSelection = { key: string; label: string; ids: string[] }

interface Props {
  data: EventsMapData
  events: BreakEvent[]
  lang: string
  selectedKey: string | null
  onSelect: (selection: EventsMapSelection | null) => void
}

const display = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900 } as const
const mono = { fontFamily: "'Courier Prime', monospace" } as const
const elite = { fontFamily: "'Special Elite', monospace" } as const

const SEA = '#c9dbd8'
const LAND_FAR = '#e3dccb'
const LAND = '#efe6d3'
const LINE = '#a89f8c'
const PALE = '#fbf3a0'

const SCALE: { min: number; label: string; fill: string }[] = [
  { min: 1, label: '1', fill: PALE },
  { min: 2, label: '2–3', fill: 'var(--yellow)' },
  { min: 4, label: '4–5', fill: 'var(--orange)' },
  { min: 6, label: '6+', fill: 'var(--red)' },
]
const fillFor = (count: number) => SCALE.reduce((fill, step) => (count >= step.min ? step.fill : fill), PALE)
const inkFor = (count: number) => (count >= 4 ? '#fff' : 'var(--ink)')

const COUNTRY_ES: Record<string, string> = {
  Spain: 'España', 'United Kingdom': 'Reino Unido', 'United States': 'Estados Unidos', Australia: 'Australia',
  Germany: 'Alemania', France: 'Francia', Italy: 'Italia', Netherlands: 'Países Bajos', Belgium: 'Bélgica',
  Ireland: 'Irlanda', Switzerland: 'Suiza', Poland: 'Polonia', Czechia: 'Chequia', Hungary: 'Hungría',
  Japan: 'Japón', Mexico: 'México', Brazil: 'Brasil', Canada: 'Canadá', 'New Zealand': 'Nueva Zelanda',
  'South Africa': 'Sudáfrica', Russia: 'Rusia',
}
const COUNTRY_EN: Record<string, string> = { Rusia: 'Russia' }
/** Cabecera del panel estrecho: «Reino Unido» / «United Kingdom» no caben. */
const SHORT: Record<string, string> = { 'United Kingdom': 'UK' }

function countryLabel(country: string, es: boolean): string {
  if (!country) return es ? 'Sin país' : 'No country'
  return es ? COUNTRY_ES[country] ?? country : COUNTRY_EN[country] ?? country
}

function dayStart(iso: string | null | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''))
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime()
}

function push(map: Map<string, string[]>, key: string, id: string) {
  const list = map.get(key)
  if (list) list.push(id)
  else map.set(key, [id])
}

/** Un `<path>` o `<g>` de SVG que se comporta como botón (ratón, tacto y teclado). */
function pressable(onPress: () => void, label: string, pressed: boolean) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': label,
    'aria-pressed': pressed,
    onClick: onPress,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      onPress()
    },
  }
}

const dates = (n: number, es: boolean) => (es ? `${n} ${n === 1 ? 'fecha' : 'fechas'}` : `${n} ${n === 1 ? 'date' : 'dates'}`)

export default function EventsMap({ data, events, lang, selectedKey, onSelect }: Props) {
  const es = lang === 'es'
  // Provincia bajo el cursor o el foco en las fichas: se remarca en el mapa.
  const [pointed, setPointed] = useState<string | null>(null)

  const agg = useMemo(() => {
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const byProvince = new Map<string, string[]>()
    const byPlace = new Map<string, string[]>()
    const byCountry = new Map<string, string[]>()
    let total = 0
    for (const e of events) {
      const place = data.places[data.eventPlace[e.id] ?? '']
      if (!place) continue
      // Vigente: su último día es hoy o posterior. Sin cancelados.
      const last = dayStart(e.date_end) ?? dayStart(e.date_start)
      if (last == null || last < today) continue
      if (eventNoticeKind(e) === 'cancelled') continue
      total++
      push(byPlace, place.key, e.id)
      push(byCountry, place.panel === 'es' ? 'Spain' : place.country, e.id)
      if (place.panel === 'es' && place.province) push(byProvince, place.province, e.id)
    }
    return { total, byProvince, byPlace, byCountry }
  }, [events, data])

  const count = (map: Map<string, string[]>, key: string) => map.get(key)?.length ?? 0

  const toggle = (key: string, label: string, ids: string[] | undefined) => {
    if (!ids?.length || selectedKey === key) onSelect(null)
    else onSelect({ key, label, ids })
  }
  const pickProvince = (name: string) => toggle(`province:${name}`, name, agg.byProvince.get(name))
  const pickCountry = (country: string) => toggle(`country:${country}`, countryLabel(country, es), agg.byCountry.get(country))
  const pickPlace = (place: MapPlace) =>
    toggle(`place:${place.key}`, [place.city, countryLabel(place.country, es)].filter(Boolean).join(', '), agg.byPlace.get(place.key))

  if (agg.total === 0) return null

  const { spain, panels } = data
  const placeList = Object.values(data.places).filter((p) => count(agg.byPlace, p.key) > 0)
  const hotProvinces = spain.provinces
    .filter((p) => count(agg.byProvince, p.name) > 0)
    .sort((a, b) => count(agg.byProvince, b.name) - count(agg.byProvince, a.name) || a.name.localeCompare(b.name, 'es'))
  const spainDots = placeList.filter((p) => p.panel === 'es' && p.x != null && p.y != null)
  const spainTotal = count(agg.byCountry, 'Spain')

  const panelCountries = new Set(['Spain', ...panels.map((p) => p.country)])
  const elsewhere = Array.from(agg.byCountry.keys())
    .filter((c) => !panelCountries.has(c))
    .sort((a, b) => a.localeCompare(b, lang))
    .map((country) => ({
      country,
      cities: Array.from(new Set(placeList.filter((p) => p.country === country && p.panel === 'other').map((p) => p.city).filter(Boolean))),
    }))

  const lead = es
    ? `${dates(agg.total, true)} por delante${hotProvinces.length ? ` en ${hotProvinces.length} ${hotProvinces.length === 1 ? 'provincia' : 'provincias'}` : ''} y ${agg.byCountry.size} ${agg.byCountry.size === 1 ? 'país' : 'países'}. Toca una provincia, un punto o un país para ver solo sus eventos.`
    : `${dates(agg.total, false)} ahead${hotProvinces.length ? ` across ${hotProvinces.length} Spanish ${hotProvinces.length === 1 ? 'province' : 'provinces'}` : ''} and ${agg.byCountry.size} ${agg.byCountry.size === 1 ? 'country' : 'countries'}. Tap a province, a dot or a country to see only its events.`

  const chip =
    'cursor-pointer border-[3px] border-[var(--ink)] px-2 py-[3px] text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-colors'
  const chipState = (on: boolean) => (on ? 'bg-[var(--ink)] text-[var(--paper)]' : 'bg-[var(--paper)] hover:bg-[var(--yellow)]')
  const head = 'flex w-full items-baseline justify-between gap-2 border-b-[3px] border-[var(--ink)] px-2.5 py-1.5 text-left'

  return (
    <section className="mb-8 sm:mb-10 max-w-[1240px]" aria-label={es ? 'Mapa de próximos eventos' : 'Map of upcoming events'}>
      <p className="mb-4 max-w-[760px] text-[var(--text-muted)]" style={{ ...elite, fontSize: '15px', lineHeight: 1.6 }}>
        {lead}
      </p>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* ---------- España ---------- */}
        <div className="border-[3px] border-[var(--ink)] bg-[var(--paper)]">
          <button
            type="button"
            className={`${head} cursor-pointer ${selectedKey === 'country:Spain' ? 'bg-[var(--ink)] text-[var(--paper)]' : 'hover:bg-[var(--yellow)]'}`}
            aria-pressed={selectedKey === 'country:Spain'}
            onClick={() => pickCountry('Spain')}
          >
            <span className="uppercase" style={{ ...display, fontSize: '13px' }}>{es ? 'España' : 'Spain'}</span>
            <span style={{ ...mono, fontWeight: 700, fontSize: '12px' }}>{dates(spainTotal, es)}</span>
          </button>
          <svg viewBox={`0 0 ${spain.width} ${spain.height}`} className="block h-auto w-full" role="group" aria-label={es ? 'España por provincias' : 'Spain by province'}>
            <rect width={spain.width} height={spain.height} fill={SEA} />
            <path d={spain.context} style={{ fill: LAND_FAR, stroke: LAND_FAR, strokeWidth: 3, strokeLinejoin: 'round' }} />
            <rect
              x={spain.canaryBox.x}
              y={spain.canaryBox.y}
              width={spain.canaryBox.width}
              height={spain.canaryBox.height}
              style={{ fill: SEA, stroke: 'var(--ink)', strokeWidth: 1.5, strokeDasharray: '5 4' }}
            />
            <text x={spain.canaryBox.x + 8} y={spain.canaryBox.y + 15} style={{ ...mono, fontWeight: 700, fontSize: 10, letterSpacing: 2, fill: '#6f6858' }}>
              {es ? 'CANARIAS' : 'CANARY ISLANDS'}
            </text>
            {spain.provinces
              .filter((p) => count(agg.byProvince, p.name) === 0)
              .map((p) => (
                <path key={p.name} d={p.d} style={{ fill: LAND, stroke: LINE, strokeWidth: 1, strokeLinejoin: 'round' }}>
                  <title>{p.name}</title>
                </path>
              ))}
            {hotProvinces.map((p) => {
              const n = count(agg.byProvince, p.name)
              const on = selectedKey === `province:${p.name}`
              return (
                <path
                  key={p.name}
                  d={p.d}
                  {...pressable(() => pickProvince(p.name), `${p.name}: ${dates(n, es)}`, on)}
                  className="cursor-pointer outline-none hover:[stroke-width:4.5] focus-visible:[stroke-width:5.5]"
                  style={{ fill: fillFor(n), stroke: 'var(--ink)', strokeWidth: on || pointed === p.name ? 5.5 : 2.2, strokeLinejoin: 'round' }}
                >
                  <title>{`${p.name} · ${dates(n, es)}`}</title>
                </path>
              )
            })}
            {spainDots.map((p) => (
              <circle
                key={p.key}
                cx={p.x ?? 0}
                cy={p.y ?? 0}
                r={3.2 + Math.min(count(agg.byPlace, p.key), 5) * 0.7}
                style={{ fill: 'var(--ink)', stroke: '#fff', strokeWidth: 1.5, pointerEvents: 'none' }}
              />
            ))}
            {hotProvinces.map((p) => {
              const n = count(agg.byProvince, p.name)
              const halo = { paintOrder: 'stroke', stroke: fillFor(n), strokeWidth: 4, strokeLinejoin: 'round' } as const
              return (
                <text
                  key={p.name}
                  x={p.lx}
                  y={p.ly + (p.inset ? 5 : 8)}
                  textAnchor="middle"
                  fill={inkFor(n)}
                  style={{ ...display, ...halo, fontSize: p.inset ? 14 : 22, pointerEvents: 'none' }}
                >
                  {n}
                </text>
              )
            })}
          </svg>
          <div className="flex flex-wrap items-center gap-1.5 border-t-[3px] border-[var(--ink)] p-2.5">
            {hotProvinces.map((p) => {
              const n = count(agg.byProvince, p.name)
              const on = selectedKey === `province:${p.name}`
              return (
                <button
                  key={p.name}
                  type="button"
                  style={mono}
                  className={`${chip} ${chipState(on)}`}
                  aria-pressed={on}
                  onClick={() => pickProvince(p.name)}
                  onMouseEnter={() => setPointed(p.name)}
                  onMouseLeave={() => setPointed(null)}
                  onFocus={() => setPointed(p.name)}
                  onBlur={() => setPointed(null)}
                >
                  <span
                    aria-hidden
                    className="mr-1.5 inline-block h-[9px] w-[9px] border border-[var(--ink)] align-[-1px]"
                    style={{ background: fillFor(n) }}
                  />
                  {p.name} {n}
                </button>
              )
            })}
            <span className="ml-auto flex items-center gap-2 text-[var(--text-muted)]" style={{ ...mono, fontSize: '10px', letterSpacing: '1px' }}>
              {es ? 'FECHAS' : 'DATES'}
              {SCALE.map((step) => (
                <span key={step.label} className="flex items-center gap-1">
                  <span aria-hidden className="inline-block h-[10px] w-[14px] border border-[var(--ink)]" style={{ background: step.fill }} />
                  {step.label}
                </span>
              ))}
            </span>
          </div>
        </div>

        {/* ---------- Resto del mundo ---------- */}
        <div className="grid gap-3">
          {panels.filter((p) => p.id === 'us').map((p) => (
            <Panel key={p.id} panel={p} es={es} places={placeList} agg={agg} selectedKey={selectedKey} head={head} onCountry={pickCountry} onPlace={pickPlace} />
          ))}
          <div className="flex items-start gap-3">
            {panels.filter((p) => p.id !== 'us').map((p) => (
              <div key={p.id} className="min-w-0" style={{ flex: `${p.width / p.height} 1 0` }}>
                <Panel panel={p} es={es} places={placeList} agg={agg} selectedKey={selectedKey} head={head} onCountry={pickCountry} onPlace={pickPlace} />
              </div>
            ))}
          </div>
          {elsewhere.length > 0 ? (
            <div className="border-[3px] border-dashed border-[var(--ink)] bg-[var(--paper)] p-2.5">
              <div className="mb-2 uppercase" style={{ ...display, fontSize: '12px' }}>{es ? 'Y además' : 'Also'}</div>
              <div className="flex flex-wrap gap-1.5">
                {elsewhere.map(({ country, cities }) => {
                  const on = selectedKey === `country:${country}`
                  return (
                    <button key={country} type="button" style={mono} className={`${chip} ${chipState(on)}`} aria-pressed={on} onClick={() => pickCountry(country)}>
                      {countryLabel(country, es)}
                      {cities.length ? ` · ${cities.join(', ')}` : ''} {count(agg.byCountry, country)}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}

function Panel({
  panel,
  es,
  places,
  agg,
  selectedKey,
  head,
  onCountry,
  onPlace,
}: {
  panel: MapPanel
  es: boolean
  places: MapPlace[]
  agg: { byPlace: Map<string, string[]>; byCountry: Map<string, string[]> }
  selectedKey: string | null
  head: string
  onCountry: (country: string) => void
  onPlace: (place: MapPlace) => void
}) {
  const total = agg.byCountry.get(panel.country)?.length ?? 0
  const on = selectedKey === `country:${panel.country}`
  const dots = places
    .filter((p) => p.panel === panel.id && p.x != null && p.y != null)
    .map((p) => ({ place: p, x: p.x ?? 0, y: p.y ?? 0, n: agg.byPlace.get(p.key)?.length ?? 0 }))
    .sort((a, b) => a.y - b.y)

  // Etiquetas: a la izquierda del punto si cae en el tercio derecho; si dos
  // se pisan, la segunda baja una línea.
  const placed: { x1: number; x2: number; y: number }[] = []
  const labels = dots.map((d) => {
    const text = `${d.place.city} ${d.n}`
    const width = text.length * 6.6 + 4
    const end = d.x > panel.width * 0.6
    const r = 5 + Math.min(d.n, 5)
    const x = end ? d.x - r - 4 : d.x + r + 4
    let y = d.y + 4
    const box = () => ({ x1: end ? x - width : x, x2: end ? x : x + width, y })
    while (placed.some((b) => Math.abs(b.y - y) < 13 && b.x1 < box().x2 && b.x2 > box().x1)) y += 13
    placed.push(box())
    return { ...d, text, end, r, lx: x, ly: Math.min(y, panel.height - 4) }
  })

  return (
    <div className={`border-[3px] border-[var(--ink)] bg-[var(--paper)] ${total === 0 ? 'opacity-70' : ''}`}>
      <button
        type="button"
        disabled={total === 0}
        className={`${head} ${total === 0 ? '' : 'cursor-pointer'} ${on ? 'bg-[var(--ink)] text-[var(--paper)]' : total === 0 ? '' : 'hover:bg-[var(--yellow)]'}`}
        aria-pressed={on}
        aria-label={`${countryLabel(panel.country, es)}: ${dates(total, es)}`}
        onClick={() => onCountry(panel.country)}
      >
        <span className="truncate uppercase" style={{ ...display, fontSize: '12px' }}>
          {SHORT[panel.country] ?? countryLabel(panel.country, es)}
        </span>
        <span className="shrink-0" style={{ ...mono, fontWeight: 700, fontSize: '12px' }}>{total === 0 ? '—' : total}</span>
      </button>
      <svg viewBox={`0 0 ${panel.width} ${panel.height}`} className="block h-auto w-full" role="group" aria-label={countryLabel(panel.country, es)}>
        <rect width={panel.width} height={panel.height} fill={SEA} />
        <path d={panel.context} style={{ fill: LAND_FAR, stroke: LAND_FAR, strokeWidth: 1.5, strokeLinejoin: 'round' }} />
        <path d={panel.land} style={{ fill: LAND, stroke: 'var(--ink)', strokeWidth: 1.4, strokeLinejoin: 'round' }} />
        {panel.borders ? <path d={panel.borders} style={{ fill: 'none', stroke: LINE, strokeWidth: 0.7, strokeLinejoin: 'round' }} /> : null}
        {labels.map((d) => {
          const picked = selectedKey === `place:${d.place.key}`
          return (
            <g
              key={d.place.key}
              {...pressable(() => onPlace(d.place), `${d.place.city}: ${dates(d.n, es)}`, picked)}
              className="cursor-pointer outline-none [&:focus-visible>circle]:[stroke-width:4] [&:hover>circle]:[stroke-width:3.5]"
            >
              <title>{`${d.place.city} · ${dates(d.n, es)}`}</title>
              <circle cx={d.x} cy={d.y} r={16} fill="transparent" />
              <circle cx={d.x} cy={d.y} r={d.r} style={{ fill: 'var(--red)', stroke: 'var(--ink)', strokeWidth: picked ? 4 : 2 }} />
              <text
                x={d.lx}
                y={d.ly}
                textAnchor={d.end ? 'end' : 'start'}
                style={{ ...mono, fontWeight: 700, fontSize: 12, fill: 'var(--ink)', paintOrder: 'stroke', stroke: '#fffbe8', strokeWidth: 3.5, strokeLinejoin: 'round' }}
              >
                {d.text}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
