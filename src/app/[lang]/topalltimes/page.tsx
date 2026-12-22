// ============================================
// OPTIMAL BREAKS — Top histórico (página propia)
// ----------------------------------------------
// Ranking público de las canciones más añadidas a Mis Tracks desde el día uno.
// La URL es /topalltimes. /top100 redirige aquí (next.config.js).
// Es la misma página de pestañas que /topoptimal, abierta en «Histórico»:
// la URL está publicada (Instagram, mails) y debe seguir enseñando el histórico.
// ============================================

import type { Metadata } from 'next'
import { getDictionary } from '@/lib/dictionaries'
import type { Locale } from '@/lib/i18n-config'
import { staticPageMetadata } from '@/lib/seo'
import { sectionOgImageAlt, sectionOgImagePath } from '@/lib/og-section-images'
import CommunityMonthlyTop from '@/components/CommunityMonthlyTop'

const TOP100_KEYWORDS: Record<Locale, string[]> = {
  es: [
    'top histórico breakbeat',
    'ranking breakbeat comunidad',
    'tracks favoritos breakbeat',
    'optimal breaks comunidad',
  ],
  en: [
    'breakbeat all-time top',
    'community breakbeat ranking',
    'favorite breakbeat tracks',
    'optimal breaks community',
  ],
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: Locale }>
}): Promise<Metadata> {
  const { lang } = await params
  return staticPageMetadata(lang, '/topalltimes', 'top100', {
    ogImagePath: sectionOgImagePath('top100', lang),
    ogImageAlt: sectionOgImageAlt('top100', lang),
    extraKeywords: TOP100_KEYWORDS[lang],
  })
}

export default async function TopAllTimesPage({
  params,
}: {
  params: Promise<{ lang: Locale }>
}) {
  const { lang } = await params
  const dict = await getDictionary(lang)

  return (
    <main className="min-h-screen bg-[var(--paper)]">
      {/* Mismo ancho que /topoptimal: es la misma página. */}
      <div className="max-w-6xl mx-auto px-0 sm:px-4 py-6 sm:py-10">
        <CommunityMonthlyTop lang={lang} dict={dict} chart="all" />
      </div>
    </main>
  )
}
