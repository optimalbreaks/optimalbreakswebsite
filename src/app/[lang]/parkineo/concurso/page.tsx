import type { Metadata } from 'next'
import Link from 'next/link'
import type { Locale } from '@/lib/i18n-config'
import { staticPageMetadata } from '@/lib/seo'
import ParkineoTracks from '@/components/ParkineoTracks'
import { loadParkineoContestBoard } from '@/lib/parkineo-contest-board'
import { parkineoContestPhaseLabel } from '@/lib/parkineo-tracks'

export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ lang: Locale }> }): Promise<Metadata> {
  const { lang } = await params
  const base = await staticPageMetadata(lang, '/parkineo/concurso', 'parkineo')
  const es = lang === 'es'
  return {
    ...base,
    title: es ? 'Concurso de productores amateurs' : 'Amateur producers contest',
    description: es
      ? 'Clasificación del concurso de productores amateurs. Se vota con la cuenta y se ven el orden y los votos.'
      : 'Standings of the amateur producers contest. Vote with your account; order and votes are shown.',
  }
}

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, letterSpacing: '1px', textTransform: 'uppercase' } as const

export default async function ParkineoContestPage({ params }: { params: Promise<{ lang: Locale }> }) {
  const { lang } = await params
  const es = lang === 'es'
  const board = await loadParkineoContestBoard()
  const phaseLabel = parkineoContestPhaseLabel(board.state.phase, es)

  return (
    <div className="lined min-h-screen">
      <section className="px-4 sm:px-6 pt-10 pb-8 border-b-[5px] border-[var(--ink)]">
        <div className="mx-auto max-w-[1280px]">
          <p className="m-0">
            <Link href={`/${lang}/parkineo`} className="text-[var(--red)] no-underline hover:underline" style={{ ...MONO, fontWeight: 700 }}>
              {es ? '← Parkineo' : '← Parkineo'}
            </Link>
          </p>
          <h1 className="mt-6 mb-0" style={{ ...DISPLAY, fontSize: 'clamp(28px, 5vw, 48px)', lineHeight: 0.95 }}>
            {es ? 'Concurso productores amateurs' : 'Amateur producers contest'}
          </h1>
          <p className="mt-4 mb-0 max-w-[680px]" style={{ ...MONO, fontSize: '16px', lineHeight: 1.6 }}>
            {es
              ? `Fase ${phaseLabel}. Aquí se escuchan los temas, se vota y se ve quién va delante.`
              : `Phase ${phaseLabel}. Listen to the tracks, vote, and see who is ahead.`}
          </p>
          <p className="mt-4 mb-0 flex flex-wrap gap-4" style={{ ...MONO, fontWeight: 700 }}>
            <Link href={`/${lang}/parkineo/detalles-concurso`} className="text-[var(--red)] no-underline hover:underline">
              {es ? 'Detalles bases concurso →' : 'Full contest rules →'}
            </Link>
            <Link href={`/${lang}/parkineo#tema`} className="text-[var(--red)] no-underline hover:underline">
              {es ? 'Mandar un tema →' : 'Send a track →'}
            </Link>
          </p>
        </div>
      </section>
      <ParkineoTracks lang={lang} tracks={board.tracks} state={board.state} variant="board" />
    </div>
  )
}
