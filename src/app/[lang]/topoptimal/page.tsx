// ============================================
// OPTIMAL BREAKS — Top Optimal (casa de los dos tops)
// ----------------------------------------------
// /topoptimal enlaza a /topactual (90 días) y /topalltimes (histórico).
// ============================================

import Link from 'next/link'
import type { Metadata } from 'next'
import type { Locale } from '@/lib/i18n-config'
import { staticPageMetadata } from '@/lib/seo'
import { sectionOgImageAlt, sectionOgImagePath } from '@/lib/og-section-images'

const KEYWORDS: Record<Locale, string[]> = {
  es: ['top optimal breaks', 'top breakbeat', 'ranking breakbeat comunidad'],
  en: ['optimal breaks top', 'breakbeat top', 'community breakbeat ranking'],
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: Locale }>
}): Promise<Metadata> {
  const { lang } = await params
  return staticPageMetadata(lang, '/topoptimal', 'topoptimal', {
    ogImagePath: sectionOgImagePath('top100', lang),
    ogImageAlt: sectionOgImageAlt('top100', lang),
    extraKeywords: KEYWORDS[lang],
  })
}

export default async function TopOptimalPage({
  params,
}: {
  params: Promise<{ lang: Locale }>
}) {
  const { lang } = await params
  const es = lang === 'es'
  const cards = [
    {
      href: `/${lang}/topalltimes`,
      kicker: es ? 'CARA A · DESDE EL DÍA UNO' : 'SIDE A · SINCE DAY ONE',
      title: es ? 'Top histórico' : 'All-time top',
      body: es
        ? 'Todo lo que la comunidad ha guardado en Mis Tracks desde que existe la web. Un save de hoy seguirá contando dentro de años.'
        : 'Everything the community has saved to My Tracks since the site began. A save from today still counts years from now.',
      tone: 'bg-[var(--yellow)] text-[var(--ink)]',
    },
    {
      href: `/${lang}/topactual`,
      kicker: es ? 'CARA B · 90 DÍAS' : 'SIDE B · 90 DAYS',
      title: es ? 'Top actual' : 'Current top',
      body: es
        ? 'Los artistas y las canciones más guardados en los últimos 90 días. El mismo ranking que el histórico, recortado a lo reciente.'
        : 'The most-saved artists and tracks over the last 90 days. The same ranking as the all-time top, cut to what is recent.',
      tone: 'bg-[var(--orange)] text-white',
    },
  ]

  return (
    <main className="min-h-screen bg-[var(--paper)]">
      <div className="max-w-4xl mx-auto px-4 py-6 sm:py-10">
        <header className="mb-8 sm:mb-10">
          <span
            className="inline-block px-2 py-1 text-[10px] font-black tracking-[4px] bg-[var(--acid)] text-[var(--ink)] border-2 border-[var(--ink)] mb-3"
            style={{ fontFamily: "'Courier Prime', monospace" }}
          >
            TOP OPTIMAL
          </span>
          <h1
            className="text-3xl sm:text-5xl lg:text-6xl font-black leading-[0.95] mb-3"
            style={{ fontFamily: "'Unbounded', sans-serif", color: 'var(--ink)' }}
          >
            {es ? 'Top Optimal' : 'Top Optimal'}
          </h1>
          <p
            className="text-sm sm:text-base text-[var(--ink)]/60 max-w-2xl"
            style={{ fontFamily: "'Courier Prime', monospace" }}
          >
            {es
              ? 'Dos caras del mismo ranking: lo más guardado ahora, y lo más guardado desde el día uno. Sin votos ni encuestas: solo saves reales.'
              : 'Two sides of the same ranking: the most saved right now, and the most saved since day one. No polls, no votes: just real saves.'}
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
          {cards.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className={`block border-[3px] border-[var(--ink)] p-5 sm:p-6 no-underline shadow-[4px_4px_0_var(--ink)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[3px_3px_0_var(--ink)] ${card.tone}`}
            >
              <span
                className="inline-block text-[10px] font-black tracking-[3px] mb-3"
                style={{ fontFamily: "'Courier Prime', monospace" }}
              >
                {card.kicker}
              </span>
              <h2
                className="text-2xl sm:text-3xl font-black leading-[0.95] mb-3"
                style={{ fontFamily: "'Unbounded', sans-serif" }}
              >
                {card.title}
              </h2>
              <p className="text-sm leading-relaxed m-0" style={{ fontFamily: "'Courier Prime', monospace" }}>
                {card.body}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  )
}
