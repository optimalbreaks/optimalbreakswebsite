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
    ? 'Clasificación mensual de usuarios activos de Optimal Breaks. Siete baremos, tu puesto, tus notas en privado y premios para los ganadores de cada mes.'
    : 'Optimal Breaks monthly standings of active users. Seven scores, your rank, your ratings in private and prizes for the winners of each month.'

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
