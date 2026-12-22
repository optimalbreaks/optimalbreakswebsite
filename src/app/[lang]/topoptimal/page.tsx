// ============================================
// OPTIMAL BREAKS — Top Optimal
// ----------------------------------------------
// Una sola página con dos pestañas. Abre con «Actual» (últimos 90 días) ya
// cargado; «Histórico» cambia la vista ahí mismo, sin pasar por otra página.
// /topalltimes es la misma página abierta en «Histórico» (URL ya publicada).
// /topactual redirige aquí (next.config.js).
// ============================================

import type { Metadata } from 'next'
import { getDictionary } from '@/lib/dictionaries'
import type { Locale } from '@/lib/i18n-config'
import { staticPageMetadata } from '@/lib/seo'
import { sectionOgImageAlt, sectionOgImagePath } from '@/lib/og-section-images'
import CommunityMonthlyTop from '@/components/CommunityMonthlyTop'

const KEYWORDS: Record<Locale, string[]> = {
  es: [
    'top optimal breaks',
    'top breakbeat',
    'top actual breakbeat',
    'ranking breakbeat 90 días',
    'ranking breakbeat comunidad',
  ],
  en: [
    'optimal breaks top',
    'breakbeat top',
    'breakbeat current top',
    '90-day breakbeat ranking',
    'community breakbeat ranking',
  ],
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
  const dict = await getDictionary(lang)

  return (
    <main className="min-h-screen bg-[var(--paper)]">
      <div className="max-w-4xl mx-auto px-0 sm:px-4 py-6 sm:py-10">
        <CommunityMonthlyTop lang={lang} dict={dict} chart="actual" />
      </div>
    </main>
  )
}
