// ============================================
// OPTIMAL BREAKS — Anuncio del mapa de eventos (cabecera de /events)
// Tarjeta lateral que lleva a /events/map: una España en pequeño con las
// provincias que tienen fecha coloreadas, cuántas fechas hay por delante y dónde.
// Componente de servidor, sin JS en el navegador. Mientras llegan los datos
// (o si fallan) se pinta la misma tarjeta sin cifras: la cabecera no espera.
// ============================================

import Link from 'next/link'
import { Suspense } from 'react'
import { EVENTS_MAP_MINI, summarizeEventsMap, type EventsMapSummary } from '@/lib/events-map'
import { MAP_LAND, MAP_LAND_FAR, MAP_LINE, MAP_SEA, mapCountryLabel, mapFillFor } from '@/lib/events-map-style'
import { loadUpcomingEvents } from '@/lib/events-upcoming'

const display = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900 } as const
const mono = { fontFamily: "'Courier Prime', monospace" } as const
const elite = { fontFamily: "'Special Elite', monospace" } as const

/** En la línea de países no cabe el nombre largo. */
const SHORT_ES: Record<string, string> = { 'United States': 'EEUU', 'United Kingdom': 'UK' }
const SHORT_EN: Record<string, string> = { 'United States': 'USA', 'United Kingdom': 'UK' }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export default function EventsMapTeaser({ lang }: { lang: string }) {
  return (
    <Suspense fallback={<TeaserCard lang={lang} summary={null} />}>
      <TeaserLive lang={lang} />
    </Suspense>
  )
}

async function TeaserLive({ lang }: { lang: string }) {
  const summary = await loadUpcomingEvents()
    .then((events) => summarizeEventsMap(events))
    .catch(() => null)
  return <TeaserCard lang={lang} summary={summary && summary.total > 0 ? summary : null} />
}

export function TeaserCard({ lang, summary }: { lang: string; summary: EventsMapSummary | null }) {
  const es = lang === 'es'
  const mini = EVENTS_MAP_MINI
  const provinces = summary ? Object.keys(summary.byProvince).length : 0
  const countries = summary?.countries.length ?? 0

  const where = summary
    ? es
      ? `por delante${provinces ? ` en ${plural(provinces, 'provincia', 'provincias')}` : ''}${countries > 1 ? ` y ${countries} países` : ''}`
      : `ahead${provinces ? ` across ${plural(provinces, 'Spanish province', 'Spanish provinces')}` : ''}${countries > 1 ? ` and ${countries} countries` : ''}`
    : es
      ? 'España por provincias, Reino Unido, Estados Unidos y Australia.'
      : 'Spain by province, the United Kingdom, the United States and Australia.'
  const label = es
    ? `Ver mapa de eventos${summary ? `: ${plural(summary.total, 'fecha', 'fechas')} ${where}` : ''}`
    : `See the events map${summary ? `: ${plural(summary.total, 'date', 'dates')} ${where}` : ''}`

  return (
    <Link
      href={`/${lang}/events/map`}
      aria-label={label}
      className="group relative flex items-stretch border-[3px] border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] no-underline shadow-[5px_5px_0_var(--ink)] transition-all duration-150 hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[3px_3px_0_var(--ink)] xl:rotate-[1deg] xl:hover:rotate-0"
    >
      <span aria-hidden className="absolute -top-[10px] left-[38%] z-[1] h-[18px] w-[64px] rotate-[-3deg]" style={{ background: 'var(--tape)' }} />

      <span className="flex w-[43%] shrink-0 items-center border-r-[3px] border-[var(--ink)]" style={{ background: MAP_SEA }}>
        <svg viewBox={`0 0 ${mini.width} ${mini.height}`} className="block h-auto w-full" aria-hidden>
          <path d={mini.context} style={{ fill: MAP_LAND_FAR, stroke: MAP_LAND_FAR, strokeWidth: 5, strokeLinejoin: 'round' }} />
          <rect
            x={mini.canaryBox.x}
            y={mini.canaryBox.y}
            width={mini.canaryBox.width}
            height={mini.canaryBox.height}
            style={{ fill: 'none', stroke: 'var(--ink)', strokeWidth: 3, strokeDasharray: '10 8' }}
          />
          {mini.provinces
            .filter((p) => !summary?.byProvince[p.name])
            .map((p) => (
              <path key={p.name} d={p.d} style={{ fill: MAP_LAND, stroke: MAP_LINE, strokeWidth: 2, strokeLinejoin: 'round' }} />
            ))}
          {mini.provinces
            .filter((p) => summary?.byProvince[p.name])
            .map((p) => (
              <path
                key={p.name}
                d={p.d}
                style={{ fill: mapFillFor(summary?.byProvince[p.name] ?? 0), stroke: 'var(--ink)', strokeWidth: 5, strokeLinejoin: 'round' }}
              />
            ))}
        </svg>
      </span>

      <span className="flex min-w-0 flex-1 flex-col items-start gap-1.5 p-3 sm:p-3.5">
        <span className="bg-[var(--ink)] px-1.5 py-[2px] uppercase text-[var(--yellow)]" style={{ ...mono, fontWeight: 700, fontSize: '10px', letterSpacing: '2px' }}>
          {es ? 'Mapa de eventos' : 'Events map'}
        </span>
        {summary ? (
          <span className="mt-0.5 flex items-baseline gap-2 leading-none">
            <span style={{ ...display, fontSize: 'clamp(30px, 8vw, 40px)', letterSpacing: '-1.5px' }}>{summary.total}</span>
            <span className="uppercase" style={{ ...display, fontSize: 'clamp(12px, 3.4vw, 15px)' }}>
              {es ? (summary.total === 1 ? 'fecha' : 'fechas') : summary.total === 1 ? 'date' : 'dates'}
            </span>
          </span>
        ) : (
          <span className="mt-0.5 uppercase leading-[1.05]" style={{ ...display, fontSize: 'clamp(15px, 4.4vw, 19px)', letterSpacing: '-0.5px' }}>
            {es ? 'Dónde suena el break' : 'Where breaks are on'}
          </span>
        )}
        <span className="text-[var(--text-muted)]" style={{ ...elite, fontSize: '13px', lineHeight: 1.45 }}>{where}</span>
        {summary ? (
          <span className="hidden uppercase text-[var(--text-muted)] sm:block" style={{ ...mono, fontWeight: 700, fontSize: '10px', letterSpacing: '0.8px', lineHeight: 1.5 }}>
            {summary.countries
              .slice(0, 5)
              .map((c) => `${(es ? SHORT_ES : SHORT_EN)[c.country] ?? mapCountryLabel(c.country, es)} ${c.count}`)
              .join(' · ')}
            {summary.countries.length > 5 ? ` · +${summary.countries.length - 5}` : ''}
          </span>
        ) : null}
        <span
          className="mt-auto inline-flex items-center gap-2 border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-2.5 py-1.5 uppercase transition-colors group-hover:bg-[var(--ink)] group-hover:text-[var(--yellow)]"
          style={{ ...display, fontSize: '11px', letterSpacing: '-0.2px' }}
        >
          {es ? 'Ver el mapa' : 'See the map'}
          <span aria-hidden>→</span>
        </span>
      </span>
    </Link>
  )
}
