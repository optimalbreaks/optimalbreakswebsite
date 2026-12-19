import type { Metadata } from 'next'
import Link from 'next/link'
import type { Locale } from '@/lib/i18n-config'
import { staticPageMetadata } from '@/lib/seo'
import {
  PARKINEO_CONTEST,
  PARKINEO_CONTEST_PHASES,
  parkineoContestLabelsLine,
} from '@/lib/parkineo-tracks'
import { loadParkineoContestState } from '@/lib/parkineo-contest-board'

export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ lang: Locale }> }): Promise<Metadata> {
  const { lang } = await params
  const base = await staticPageMetadata(lang, '/parkineo/detalles-concurso', 'parkineo')
  const es = lang === 'es'
  return {
    ...base,
    title: es ? 'Bases del concurso de productores amateurs' : 'Rules of the amateur producers contest',
    description: es
      ? 'Bases del concurso de productores amateurs de Optimal Breaks: un tema inédito, fases 20-10-5-2 y dos ganadores en Samay Records y Frequency Fusion.'
      : 'Rules of the Optimal Breaks amateur producers contest: one unreleased track, phases 20-10-5-2 and two winners on Samay Records and Frequency Fusion.',
  }
}

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, letterSpacing: '1px', textTransform: 'uppercase' } as const

export default async function ParkineoContestRulesPage({ params }: { params: Promise<{ lang: Locale }> }) {
  const { lang } = await params
  const es = lang === 'es'
  const state = await loadParkineoContestState()
  const labels = parkineoContestLabelsLine(es)

  const rules = es
    ? [
        'Puede entrar quien produce breakbeat y todavía no publica en un sello. No hace falta ficha de artista.',
        'Un tema inédito: no puede haber salido en otro sello ni estar publicado como lanzamiento.',
        'MP3 de 1 a 15 minutos, 25 MB como mucho. El archivo se sube aquí.',
        'Lo escuchamos antes de publicarlo. Podemos no publicarlo o quitarlo.',
        'Un tema por productor y fase. Si no entra, se puede mandar otro en esa misma fase.',
        'Vota el público con su cuenta: un voto por tema y cuenta. En el concurso se ven el orden y los votos.',
        'El sello, Optimal Breaks y el público opinan. Si hay empate, tira el voto del público.',
        `Quedan dos. Cada uno se publica en un sello: ${labels}. El reparto se cierra con los sellos y con cada autor.`,
        'Las fechas de cada fase se anuncian en Parkineo. No hay un día de cierre fijo.',
      ]
    : [
        'Anyone who produces breakbeat and is not yet on a label can enter. An artist profile is not required.',
        'One unreleased track: it must not have come out on another label or as a published release.',
        'MP3 from 1 to 15 minutes, 25 MB at most. The file is uploaded here.',
        'We listen before it goes public. We may choose not to publish it, or take it down.',
        'One track per producer and phase. If it does not go in, another can be sent in that same phase.',
        'The public votes with their account: one vote per track and account. The contest page shows order and votes.',
        'The label, Optimal Breaks and the public all have a say. If there is a tie, the public vote decides.',
        `Two remain. Each is released on one label: ${labels}. The split is agreed with the labels and each author.`,
        'Dates for each phase are announced on Parkineo. There is no fixed closing day.',
      ]

  return (
    <div className="lined min-h-screen">
      <section className="px-4 sm:px-6 pt-10 pb-12 sm:pt-16 sm:pb-16">
        <div className="mx-auto max-w-[860px]">
          <p className="m-0">
            <Link href={`/${lang}/parkineo`} className="text-[var(--red)] no-underline hover:underline" style={{ ...MONO, fontWeight: 700 }}>
              {es ? '← Parkineo' : '← Parkineo'}
            </Link>
          </p>
          <h1 className="mt-6 mb-0" style={{ ...DISPLAY, fontSize: 'clamp(28px, 5vw, 48px)', lineHeight: 0.95 }}>
            {es ? 'Detalles bases concurso' : 'Full contest rules'}
          </h1>
          <p className="mt-4 mb-0" style={{ ...MONO, fontSize: '16px', lineHeight: 1.6 }}>
            {es
              ? `Concurso de productores amateurs. Fase actual: ${PARKINEO_CONTEST_PHASES.find((p) => p.phase === state.phase)?.es}.`
              : `Amateur producers contest. Current phase: ${PARKINEO_CONTEST_PHASES.find((p) => p.phase === state.phase)?.en}.`}
          </p>
          <ol className="mt-8 mb-0 pl-5" style={{ ...MONO, fontSize: '15px', lineHeight: 1.7 }}>
            {rules.map((rule) => (
              <li key={rule} className="mb-3">{rule}</li>
            ))}
          </ol>
          <h2 className="mt-10 mb-0" style={{ ...DISPLAY, fontSize: '22px' }}>
            {es ? 'Las fases' : 'The phases'}
          </h2>
          <ul className="mt-4 mb-0 pl-5" style={{ ...MONO, fontSize: '15px', lineHeight: 1.7 }}>
            {PARKINEO_CONTEST_PHASES.map((phase) => (
              <li key={phase.phase} className="mb-2">
                {es
                  ? `${phase.phase}. ${phase.es}: ${phase.phase === 1 ? 'entra quien quiera, un tema' : 'quien pasó manda un tema nuevo'}. ${phase.nextEs}.`
                  : `${phase.phase}. ${phase.en}: ${phase.phase === 1 ? 'anyone can enter, one track' : 'whoever went through sends a new track'}. ${phase.nextEn}.`}
              </li>
            ))}
          </ul>
          <p className="mt-8 mb-0 flex flex-wrap gap-4" style={{ ...MONO, fontWeight: 700 }}>
            <Link href={`/${lang}/parkineo/concurso`} className="text-[var(--red)] no-underline hover:underline">
              {es ? 'Ir al concurso →' : 'Go to the contest →'}
            </Link>
            <Link href={`/${lang}/parkineo#tema`} className="text-[var(--red)] no-underline hover:underline">
              {es ? 'Mandar un tema →' : 'Send a track →'}
            </Link>
          </p>
          <p className="mt-6 mb-0" style={{ ...MONO, fontSize: '13px' }}>
            {PARKINEO_CONTEST.labels.join(' · ')}
          </p>
        </div>
      </section>
    </div>
  )
}
