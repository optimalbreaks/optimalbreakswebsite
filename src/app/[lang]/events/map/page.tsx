// ============================================
// OPTIMAL BREAKS — Mapa de próximos eventos
// España por provincias, Estados Unidos, Reino Unido y Australia, y debajo
// los carteles de lo que viene. Tocar el mapa filtra esos carteles.
// Se llega desde el botón «Ver mapa de eventos» de /events.
// ============================================

import { createCachedSupabase } from '@/lib/supabase-server'
import { getDictionary } from '@/lib/dictionaries'
import type { Locale } from '@/lib/i18n-config'
import type { BreakEvent } from '@/types/database'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { imageCacheVersion, versionedImageUrl } from '@/lib/image-url'
import { sectionOgImageAlt, sectionOgImagePath } from '@/lib/og-section-images'
import { staticPageMetadata } from '@/lib/seo'
import { fetchAllPages } from '@/lib/supabase-paginate'
import { buildEventsMap } from '@/lib/events-map'
import EventsExplorer from '@/components/EventsExplorer'
import LoadingBreaks from '@/components/LoadingBreaks'

const COPY = {
  es: {
    title: 'Mapa de eventos de breakbeat',
    description:
      'Dónde suena el breakbeat en las próximas semanas: España por provincias, Reino Unido, Estados Unidos y Australia, con los carteles de cada sitio.',
    h1: 'Mapa de',
    h1Mark: 'EVENTOS',
    lead: 'Dónde suena el break en lo que viene: España provincia a provincia, y lo que se mueve en Estados Unidos, Reino Unido y Australia.',
    back: 'Todos los eventos',
    loading: 'Cargando el mapa',
    loadingSub: 'Colocando las fechas en su sitio',
    empty: 'Ahora mismo no hay próximos eventos que poner en el mapa.',
  },
  en: {
    title: 'Breakbeat events map',
    description:
      'Where breakbeat is playing over the coming weeks: Spain by province, the United Kingdom, the United States and Australia, with the posters for each place.',
    h1: 'Events',
    h1Mark: 'MAP',
    lead: 'Where breaks are playing next: Spain province by province, plus what is on in the United States, the United Kingdom and Australia.',
    back: 'All events',
    loading: 'Loading the map',
    loadingSub: 'Putting the dates in their place',
    empty: 'There are no upcoming events to put on the map right now.',
  },
} as const

const copyFor = (lang: Locale) => (lang === 'es' ? COPY.es : COPY.en)

/** Mismo recorte que el listado de /events: texto plano y corto para el modal del calendario. */
function plainExcerpt(html: string | null | undefined): string {
  if (!html) return ''
  const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return plain.length <= 300 ? plain : `${plain.slice(0, 300).trim()}…`
}

export async function generateMetadata({ params }: { params: Promise<{ lang: Locale }> }): Promise<Metadata> {
  const { lang } = await params
  const copy = copyFor(lang)
  const base = await staticPageMetadata(lang, '/events/map', 'events', {
    ogImagePath: sectionOgImagePath('events', lang),
    ogImageAlt: sectionOgImageAlt('events', lang),
  })
  return {
    ...base,
    title: copy.title,
    description: copy.description,
    openGraph: base.openGraph ? { ...base.openGraph, title: copy.title, description: copy.description } : undefined,
    twitter: base.twitter ? { ...base.twitter, title: copy.title, description: copy.description } : undefined,
  }
}

export default async function EventsMapPage({ params }: { params: Promise<{ lang: Locale }> }) {
  const { lang } = await params
  const dict = await getDictionary(lang)
  const copy = copyFor(lang)
  // Cabecera al instante; el mapa llega por streaming (mismo patrón que /events).
  return (
    <div className="lined min-h-screen">
      <section className="px-4 sm:px-6 pt-10 pb-10 sm:pt-16 sm:pb-12 border-b-[5px] border-[var(--ink)]">
        <div className="sec-tag">EVENTS</div>
        <h1 className="sec-title">{copy.h1}<br /><span className="hl">{copy.h1Mark}</span></h1>
        <p style={{ fontFamily: "'Special Elite', monospace", fontSize: '17px', lineHeight: 1.8, maxWidth: '700px', color: 'var(--dim)' }}>{copy.lead}</p>
        <Link
          href={`/${lang}/events`}
          className="mt-6 inline-flex items-center gap-2 border-[3px] border-[var(--ink)] bg-[var(--paper)] px-3.5 py-2 text-[var(--ink)] no-underline transition-colors hover:bg-[var(--yellow)]"
          style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '1px' }}
        >
          <span aria-hidden>←</span>
          {copy.back}
        </Link>
      </section>
      <section className="px-4 sm:px-6 py-10 sm:py-12">
        <Suspense fallback={<LoadingBreaks es={lang === 'es'} title={copy.loading} subtitle={copy.loadingSub} />}>
          <MapBody lang={lang} dict={dict} empty={copy.empty} />
        </Suspense>
      </section>
    </div>
  )
}

async function MapBody({ lang, dict, empty }: { lang: Locale; dict: Awaited<ReturnType<typeof getDictionary>>; empty: string }) {
  // Solo lo que sigue vigente, con dos días de margen: el corte exacto de
  // «hoy» lo hace el navegador (EventsMap), igual que el listado de /events.
  const cutoff = new Date()
  cutoff.setUTCDate(cutoff.getUTCDate() - 2)
  const from = cutoff.toISOString().slice(0, 10)

  const supabase = createCachedSupabase()
  const events = await fetchAllPages<BreakEvent>((start, end) =>
    supabase
      .from('events')
      .select('*')
      .or(`date_start.gte.${from},date_end.gte.${from}`)
      .order('date_start', { ascending: false, nullsFirst: false })
      .order('id', { ascending: true })
      .range(start, end),
  ).catch(() => [] as BreakEvent[])

  const list = events.map((e) => ({
    ...e,
    description_es: plainExcerpt(e.description_es),
    description_en: plainExcerpt(e.description_en),
    image_url: versionedImageUrl(e.image_url, imageCacheVersion(e.updated_at)),
  }) as BreakEvent)

  const map = list.length > 0 ? await buildEventsMap(list).catch(() => null) : null

  if (list.length === 0) {
    return (
      <p
        className="border-4 border-dashed border-[var(--ink)] px-4 py-12 text-center text-[var(--dim)]"
        style={{ fontFamily: "'Special Elite', monospace", fontSize: '16px' }}
      >
        {empty}
      </p>
    )
  }

  // Sin los filtros «Cuándo» / «País»: aquí todo es futuro y el mapa es el filtro.
  return <EventsExplorer events={list} dict={{ ...dict.events, date_filter: undefined }} lang={lang} map={map} soonestFirst />
}
