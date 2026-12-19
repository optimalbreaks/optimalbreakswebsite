import type { Metadata } from 'next'
import Link from 'next/link'
import type { Locale } from '@/lib/i18n-config'
import { staticPageMetadata } from '@/lib/seo'
import { parkineoContestOgImage } from '@/lib/og-section-images'
import ParkineoContestStandings from '@/components/ParkineoContestStandings'
import ParkineoContestPhases from '@/components/ParkineoContestPhases'
import { loadParkineoContestBoard } from '@/lib/parkineo-contest-board'
import {
  PARKINEO_CONTEST,
  PARKINEO_CONTEST_PHASES,
  parkineoContestPhaseLabel,
} from '@/lib/parkineo-tracks'

export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ lang: Locale }> }): Promise<Metadata> {
  const { lang } = await params
  const base = await staticPageMetadata(lang, '/parkineo/concurso', 'parkineo')
  const es = lang === 'es'
  const title = es ? 'Concurso de productores amateurs · Clasificación' : 'Amateur producers contest · Standings'
  const description = es
    ? 'Clasificación en directo del concurso de productores amateurs de Optimal Breaks. Escucha los temas, vota con tu cuenta y mira quién pasa el corte.'
    : 'Live standings of the Optimal Breaks amateur producers contest. Listen to the tracks, vote with your account and see who makes the cut.'
  const image = parkineoContestOgImage(lang)
  return {
    ...base,
    title,
    description,
    openGraph: { ...(base.openGraph ?? {}), title, description, images: [image] },
    twitter: { ...(base.twitter ?? {}), card: 'summary_large_image', title, description, images: [image.url] },
  }
}

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, letterSpacing: '1px', textTransform: 'uppercase' } as const
const BTN =
  'inline-block border-[3px] border-[var(--ink)] px-5 py-3 no-underline shadow-[4px_4px_0_var(--ink)] transition-transform hover:-translate-x-[2px] hover:-translate-y-[2px] hover:shadow-[6px_6px_0_var(--ink)]'

function StatusPill({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-2 border-[3px] border-[var(--ink)] px-3 py-1 ${on ? 'bg-[var(--acid)]' : 'bg-[var(--paper-dark)]'}`}
      style={{ ...MONO, fontSize: '12px', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}
    >
      <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${on ? 'bg-[var(--ink)]' : 'border-2 border-[var(--ink)]'}`} />
      {label}
    </span>
  )
}

export default async function ParkineoContestPage({ params }: { params: Promise<{ lang: Locale }> }) {
  const { lang } = await params
  const es = lang === 'es'
  const board = await loadParkineoContestBoard()
  const { state } = board
  const phaseLabel = parkineoContestPhaseLabel(state.phase, es)
  const total = PARKINEO_CONTEST_PHASES.length

  return (
    <div className="lined min-h-screen">
      <section className="px-4 sm:px-6 pt-10 pb-12 sm:pt-14 border-b-[5px] border-[var(--ink)]">
        <div className="mx-auto max-w-[1280px]">
          <p className="m-0">
            <Link href={`/${lang}/parkineo`} className="text-[var(--red)] no-underline hover:underline" style={{ ...MONO, fontWeight: 700 }}>
              ← Parkineo
            </Link>
          </p>
          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-end">
            <div>
              <div className="sec-tag bg-[var(--yellow)]">
                {es ? `Fase ${state.phase} de ${total} · ${phaseLabel}` : `Phase ${state.phase} of ${total} · ${phaseLabel}`}
              </div>
              <h1 className="sec-title sec-title--compact">
                {es ? 'Concurso' : 'Amateur'}
                <br />
                <span className="hl">{es ? 'productores amateurs' : 'producers contest'}</span>
              </h1>
              <p className="mt-5 mb-0 max-w-[620px]" style={{ fontFamily: "'Special Elite', monospace", fontSize: 'clamp(16px, 2vw, 19px)', lineHeight: 1.6 }}>
                {es
                  ? `Productores de breakbeat sin sello. Un tema por fase. Pasan 20, luego 10, 5 y 3: esos tres ya tienen sello. En la final hay primero, segundo y tercero, uno en ${PARKINEO_CONTEST.labels[0]}, otro en ${PARKINEO_CONTEST.labels[1]} y otro en ${PARKINEO_CONTEST.labels[2]}.`
                  : `Breakbeat producers with no label yet. One track per phase. 20 go through, then 10, 5 and 3: those three already have a label. The final has first, second and third, one on ${PARKINEO_CONTEST.labels[0]}, one on ${PARKINEO_CONTEST.labels[1]} and one on ${PARKINEO_CONTEST.labels[2]}.`}
              </p>
            </div>
            <div className="flex flex-col gap-4 lg:items-end">
              <div className="flex flex-wrap gap-2 lg:justify-end">
                <StatusPill on={state.voting_open} label={state.voting_open ? (es ? 'Votación abierta' : 'Voting open') : es ? 'Votación cerrada' : 'Voting closed'} />
                <StatusPill
                  on={state.submissions_open}
                  label={state.submissions_open ? (es ? 'Envíos abiertos' : 'Entries open') : es ? 'Envíos cerrados' : 'Entries closed'}
                />
              </div>
              <div className="flex flex-wrap gap-3 lg:justify-end">
                <a href="#temas" className={`${BTN} bg-[var(--red)] text-white`} style={{ ...DISPLAY, fontSize: '13px' }}>
                  {es ? 'Ver la tabla ↓' : 'See the table ↓'}
                </a>
                {state.submissions_open ? (
                  <Link href={`/${lang}/parkineo#tema`} className={`${BTN} bg-[var(--yellow)] text-[var(--ink)]`} style={{ ...DISPLAY, fontSize: '13px' }}>
                    {es ? 'Mandar un tema' : 'Send a track'}
                  </Link>
                ) : null}
                <Link href={`/${lang}/parkineo/detalles-concurso`} className={`${BTN} bg-[var(--paper)] text-[var(--ink)]`} style={{ ...DISPLAY, fontSize: '13px' }}>
                  {es ? 'Bases' : 'Rules'}
                </Link>
              </div>
            </div>
          </div>
          <div className="mt-10">
            <ParkineoContestPhases lang={lang} current={state.phase} />
          </div>
        </div>
      </section>
      <ParkineoContestStandings lang={lang} tracks={board.tracks} state={state} />
    </div>
  )
}
