import type { Metadata } from 'next'
import Link from 'next/link'
import type { Locale } from '@/lib/i18n-config'
import { staticPageMetadata } from '@/lib/seo'
import { parkineoContestOgImage } from '@/lib/og-section-images'
import ParkineoContestStandings from '@/components/ParkineoContestStandings'
import ParkineoContestPhases from '@/components/ParkineoContestPhases'
import { ParkineoContestFeatured, ParkineoContestLabelsMini } from '@/components/ParkineoContestLabels'
import ShareButtons from '@/components/ShareButtons'
import { loadParkineoContestBoard, loadParkineoContestFeatured, loadParkineoContestLabels } from '@/lib/parkineo-contest-board'
import type { ParkineoContestTrack } from '@/lib/parkineo-tracks'
import {
  PARKINEO_CONTEST_PHASES,
  parkineoContestLabelsLine,
  parkineoContestPhaseLabel,
} from '@/lib/parkineo-tracks'

export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ lang: Locale }> }): Promise<Metadata> {
  const { lang } = await params
  const base = await staticPageMetadata(lang, '/parkineo/concurso', 'parkineo')
  const es = lang === 'es'
  const title = es ? 'Concurso de productores · Clasificación' : 'Producers contest · Standings'
  const description = es
    ? 'Clasificación en directo del concurso de productores de Optimal Breaks. Escucha los temas, vota con tu cuenta y mira quién pasa el corte.'
    : 'Live standings of the Optimal Breaks producers contest. Listen to the tracks, vote with your account and see who makes the cut.'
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
  const [board, contestLabels] = await Promise.all([loadParkineoContestBoard(), loadParkineoContestLabels()])
  const featured = await loadParkineoContestFeatured(board.tracks, board.past)
  const withFicha = (list: ParkineoContestTrack[]) =>
    list.map((track) => ({ ...track, artist_slug: featured.slugByName[track.artist_name] || null }))
  const { state } = board
  const phaseLabel = parkineoContestPhaseLabel(state.phase, es)
  const total = PARKINEO_CONTEST_PHASES.length
  const actions = (
    <div className="flex flex-col gap-4 lg:items-end">
      <div className="flex flex-wrap gap-2 lg:justify-end">
        <StatusPill on={state.voting_open} label={state.voting_open ? (es ? 'Votación abierta' : 'Voting open') : es ? 'Votación cerrada' : 'Voting closed'} />
        <StatusPill
          on={state.submissions_open}
          label={state.submissions_open ? (es ? 'Envíos abiertos' : 'Entries open') : es ? 'Envíos cerrados' : 'Entries closed'}
        />
      </div>
      <div className="flex w-full flex-col gap-3 lg:ml-auto lg:w-max">
        <a href="#temas" className={`${BTN} w-full whitespace-nowrap bg-[var(--red)] text-center text-white`} style={{ ...DISPLAY, fontSize: '13px' }}>
          {es ? 'Ver la tabla ↓' : 'See the table ↓'}
        </a>
        {state.submissions_open ? (
          <Link href={`/${lang}/parkineo#tema`} className={`${BTN} w-full whitespace-nowrap bg-[var(--yellow)] text-center text-[var(--ink)]`} style={{ ...DISPLAY, fontSize: '13px' }}>
            {es ? 'Mandar un tema' : 'Send a track'}
          </Link>
        ) : null}
        <Link href={`/${lang}/parkineo/detalles-concurso`} className={`${BTN} w-full whitespace-nowrap bg-[var(--paper)] text-center text-[var(--ink)]`} style={{ ...DISPLAY, fontSize: '13px' }}>
          {es ? 'Bases' : 'Rules'}
        </Link>
      </div>
    </div>
  )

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
                {es ? 'Concurso de' : 'Producers'}
                <br />
                <span className="hl">{es ? 'productores' : 'contest'}</span>
              </h1>
              <p className="mt-5 mb-0 max-w-[620px]" style={{ fontFamily: "'Special Elite', monospace", fontSize: 'clamp(16px, 2vw, 19px)', lineHeight: 1.6 }}>
                {es
                  ? `Productores de breakbeat. Un tema por fase. Pasan 20, luego 10, 5 y 3. En la final quedan tres ganadores, todos por igual: cada uno publica en ${parkineoContestLabelsLine(true)}, según el acuerdo entre los sellos.`
                  : `Breakbeat producers. One track per phase. 20 go through, then 10, 5 and 3. The final leaves three winners, all equal: each one is released on ${parkineoContestLabelsLine(false)}, as the labels agree.`}
              </p>
            </div>
            <div className="hidden lg:block">{actions}</div>
          </div>
          <div className="mt-8">
            <ParkineoContestLabelsMini lang={lang} labels={contestLabels} />
          </div>
          <div className="mt-6 lg:hidden">{actions}</div>
          {/* Como el resto de páginas: compartir, y el admin ve R, F y FÁBRICA. El reel lo graba la fábrica. */}
          <div className="mt-4">
            <ShareButtons
              url={`/${lang}/parkineo/concurso`}
              title="Concurso de productores | Optimal Breaks"
              lang={lang}
              factorySlug="concurso"
              pageReel={{
                kind: 'blog',
                factorySlug: 'concurso',
                title: es ? 'Concurso de productores' : 'Producers contest',
                date: null,
                tags: ['concurso'],
                artwork: parkineoContestOgImage(lang).url,
                tracks: [],
                artist: '',
                label: '',
                excerpt: es
                  ? 'Así va el concurso de productores de breakbeat.'
                  : 'How the breakbeat producers contest stands.',
              }}
            />
          </div>
          <div className="mt-8">
            <ParkineoContestPhases lang={lang} current={state.phase} />
          </div>
          <ParkineoContestFeatured lang={lang} artists={featured.cards} />
        </div>
      </section>
      <ParkineoContestStandings lang={lang} tracks={withFicha(board.tracks)} state={state} notes={board.notes} />
      {/* Las fases cerradas quedan debajo, de la más reciente a la más antigua, con la misma tabla. */}
      {board.past.map((past) => (
        <ParkineoContestStandings
          key={past.phase}
          lang={lang}
          tracks={withFicha(past.tracks)}
          state={state}
          notes={past.notes}
          closedPhase={past.phase}
        />
      ))}
    </div>
  )
}
