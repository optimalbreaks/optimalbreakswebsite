// ============================================
// OPTIMAL BREAKS — Top actual (últimos 90 días)
// ----------------------------------------------
// Mismo ranking que /topalltimes (saves de Mis Tracks), recortado a
// los últimos 90 días de Madrid. Cuelga de /topoptimal.
// ============================================

import type { Metadata } from 'next'
import { getDictionary } from '@/lib/dictionaries'
import type { Locale } from '@/lib/i18n-config'
import { staticPageMetadata } from '@/lib/seo'
import { sectionOgImageAlt, sectionOgImagePath } from '@/lib/og-section-images'
import CommunityMonthlyTop from '@/components/CommunityMonthlyTop'

const KEYWORDS: Record<Locale, string[]> = {
  es: [
    'top actual breakbeat',
    'ranking breakbeat 90 días',
    'tracks más guardados ahora',
    'optimal breaks comunidad',
  ],
  en: [
    'breakbeat current top',
    '90-day breakbeat ranking',
    'most saved breakbeat tracks now',
    'optimal breaks community',
  ],
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: Locale }>
}): Promise<Metadata> {
  const { lang } = await params
  return staticPageMetadata(lang, '/topactual', 'topactual', {
    ogImagePath: sectionOgImagePath('top100', lang),
    ogImageAlt: sectionOgImageAlt('top100', lang),
    extraKeywords: KEYWORDS[lang],
  })
}

export default async function TopActualPage({
  params,
}: {
  params: Promise<{ lang: Locale }>
}) {
  const { lang } = await params
  const dict = await getDictionary(lang)

  return (
    <main className="min-h-screen bg-[var(--paper)]">
      <div className="max-w-4xl mx-auto px-0 sm:px-4 py-6 sm:py-10">
        <CommunityMonthlyTop lang={lang} dict={dict} chart="actual" />
      </div>
    </main>
  )
}
