// ============================================
// OPTIMAL BREAKS — Vota tus 20 (página propia)
// ----------------------------------------------
// La página donde una cuenta con menos de 20 temas en Mis Tracks elige los que
// le faltan (bloqueo: src/lib/saves-gate.ts, barra y avisos: SavesGate).
// Es la urna: todo el catálogo publicado (tienda y YouTube) en orden aleatorio,
// por tandas, con filtros de época, escena y formato y un buscador. Sin puestos,
// sin recuentos y sin los temas que esa cuenta ya tiene. No sale del Top: elegir
// entre las más votadas amontonaba los votos en las mismas. /topalltimes no cambia.
// ============================================

import type { Metadata } from 'next'
import { getDictionary } from '@/lib/dictionaries'
import type { Locale } from '@/lib/i18n-config'
import CommunityMonthlyTop from '@/components/CommunityMonthlyTop'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: Locale }>
}): Promise<Metadata> {
  const { lang } = await params
  return {
    title: lang === 'es' ? 'Vota tus 20 canciones' : 'Vote your 20 tracks',
    robots: { index: false, follow: true },
  }
}

export default async function VoteYourTwentyPage({
  params,
}: {
  params: Promise<{ lang: Locale }>
}) {
  const { lang } = await params
  const dict = await getDictionary(lang)

  return (
    <main className="min-h-screen bg-[var(--paper)]">
      <div className="max-w-4xl mx-auto px-0 sm:px-4 py-6 sm:py-10">
        <CommunityMonthlyTop lang={lang} dict={dict} pickMode />
      </div>
    </main>
  )
}
