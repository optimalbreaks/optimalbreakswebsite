// ============================================
// OPTIMAL BREAKS — Top Users (liga de usuarios)
// ============================================

import type { Metadata } from 'next'
import type { Locale } from '@/lib/i18n-config'
import { SITE_URL, ogAlternateLocales } from '@/lib/seo'
import TopUsersLeague from '@/components/TopUsersLeague'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: Locale }>
}): Promise<Metadata> {
  const { lang } = await params
  const es = lang === 'es'
  const url = `${SITE_URL}/${lang}/topusers`
  const title = es ? 'Top Users — Liga de usuarios | Optimal Breaks' : 'Top Users — User League | Optimal Breaks'
  const description = es
    ? 'Clasificación de usuarios activos de Optimal Breaks en los últimos 30 días. Siete baremos, tu puesto y tus notas en privado.'
    : 'Optimal Breaks active users standings over the last 30 days. Seven scores, your rank and ratings in private.'

  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: {
        es: `${SITE_URL}/es/topusers`,
        en: `${SITE_URL}/en/topusers`,
      },
    },
    openGraph: {
      type: 'website',
      url,
      title,
      description,
      siteName: 'Optimal Breaks',
      locale: es ? 'es_ES' : 'en_US',
      alternateLocale: ogAlternateLocales(lang),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  }
}

export default async function TopUsersPage({
  params,
}: {
  params: Promise<{ lang: Locale }>
}) {
  const { lang } = await params
  return <TopUsersLeague lang={lang} />
}
