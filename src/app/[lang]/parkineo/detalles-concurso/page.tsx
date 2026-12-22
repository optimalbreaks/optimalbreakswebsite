import type { Metadata } from 'next'
import Link from 'next/link'
import type { Locale } from '@/lib/i18n-config'
import { staticPageMetadata } from '@/lib/seo'
import { parkineoContestOgImage } from '@/lib/og-section-images'
import ParkineoContestPhases from '@/components/ParkineoContestPhases'
import {
  PARKINEO_CONTEST,
  PARKINEO_CONTEST_PHASES,
  parkineoContestJuryLine,
  parkineoContestLabelsLine,
  parkineoContestPhaseLabel,
} from '@/lib/parkineo-tracks'
import { loadParkineoContestState } from '@/lib/parkineo-contest-board'

export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ lang: Locale }> }): Promise<Metadata> {
  const { lang } = await params
  const base = await staticPageMetadata(lang, '/parkineo/detalles-concurso', 'parkineo')
  const es = lang === 'es'
  const title = es ? 'Bases del concurso de productores' : 'Rules of the producers contest'
  const description = es
    ? `Bases del concurso de productores de Optimal Breaks: un tema por fase, de 20 a 10, 5 y 3, y una final con tres ganadores, todos por igual, en ${PARKINEO_CONTEST.label}.`
    : `Rules of the Optimal Breaks producers contest: one track per phase, from 20 to 10, 5 and 3, then a final with three winners, all equal, on ${PARKINEO_CONTEST.label}.`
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

type RuleGroup = { id: string; title: string; rules: string[] }

export default async function ParkineoContestRulesPage({ params }: { params: Promise<{ lang: Locale }> }) {
  const { lang } = await params
  const es = lang === 'es'
  const state = await loadParkineoContestState()
  const phaseLabel = parkineoContestPhaseLabel(state.phase, es)
  const total = PARKINEO_CONTEST_PHASES.length

  const facts = es
    ? [
        { k: 'Premio', v: `Tres ganadores, todos por igual. Cada uno publica en uno de estos sellos: ${parkineoContestLabelsLine(true)}.` },
        { k: 'Quién', v: 'Productores de breakbeat que todavía no publican en un sello.' },
        { k: 'Qué', v: 'Un tema inédito por productor y fase. MP3, WAV o M4A de 1 a 15 minutos. El WAV se guarda tal cual.' },
        { k: 'Precio', v: 'Gratis. Solo hace falta una cuenta en Optimal Breaks.' },
      ]
    : [
        { k: 'Prize', v: `Three winners, all equal. Each one is released on one of these labels: ${parkineoContestLabelsLine(false)}.` },
        { k: 'Who', v: 'Breakbeat producers who are not on a label yet.' },
        { k: 'What', v: 'One unreleased track per producer and phase. MP3, WAV or M4A, 1 to 15 minutes. The WAV is stored as it is.' },
        { k: 'Cost', v: 'Free. You only need an Optimal Breaks account.' },
      ]

  const steps = es
    ? [
        { n: '01', t: 'Mandas el tema', d: 'Subes el MP3, el WAV o el M4A desde Parkineo con tu cuenta.' },
        { n: '02', t: 'Lo escuchamos', d: 'Antes de publicarlo. Si no entra, puedes mandar otro en la misma fase.' },
        { n: '03', t: 'Vota el público', d: 'De media a cinco estrellas. Cada juez pesa lo mismo que el público.' },
        { n: '04', t: 'Corte', d: 'Al cerrar la fase pasan los primeros. Cada uno manda un tema nuevo: uno por fase.' },
      ]
    : [
        { n: '01', t: 'You send the track', d: 'Upload the MP3, WAV or M4A from Parkineo with your account.' },
        { n: '02', t: 'We listen', d: 'Before it goes public. If it does not go in, you can send another in the same phase.' },
        { n: '03', t: 'The public votes', d: 'Half a star up to five. Each judge weighs the same as the public.' },
        { n: '04', t: 'The cut', d: 'When the phase closes, the top tracks go through. Each sends a new track: one per phase.' },
      ]

  const groups: RuleGroup[] = es
    ? [
        {
          id: 'quien',
          title: 'Quién puede entrar',
          rules: [
            'Quien produce breakbeat y todavía no publica en un sello. No hace falta ficha de artista.',
            'Se entra con una cuenta de Optimal Breaks. Es gratis.',
          ],
        },
        {
          id: 'tema',
          title: 'El tema',
          rules: [
            'Producido por ti, de breakbeat e inédito: no puede haber salido en ningún sello ni como lanzamiento.',
            'Sin voces ni samples de otros sin permiso. Un remix con vocales de un tema con copyright no entra en ninguna fase, tampoco en la primera: el tema suena aquí y un sello tiene que poder publicarlo. Vale tu voz, una voz que te hayan cedido, samples con licencia o un remix autorizado por el artista o por su sello.',
            'MP3, WAV o M4A de 1 a 15 minutos. El WAV se guarda tal cual, sin convertirlo. MP3 25 MB, M4A 50 MB, WAV 250 MB. El archivo se sube en Parkineo.',
            'Un tema por productor y fase. Si no entra, se puede mandar otro en esa misma fase. Quien pasa manda un tema nuevo.',
            'Lo escuchamos antes de publicarlo. Podemos no publicarlo o quitarlo.',
          ],
        },
        {
          id: 'voto',
          title: 'Votación y corte',
          rules: [
            'Vota el público con su cuenta: de media estrella a cinco, de mitad en mitad. Una nota por tema y cuenta. Para votar hacen falta 20 temas guardados en los últimos 30 días, y para puntuar un tema hay que haberlo escuchado en la web al menos 30 segundos. Quien tiene un tema en el concurso no vota.',
            `La columna de usuarios es la media de las notas del público. ${parkineoContestJuryLine(true)} ponen su nota, que pesa lo mismo que la del público. El total es la media, sobre 5, de las columnas que ya tienen nota en ese tema: quien aún no ha puntuado no cuenta. Esa media ordena la tabla y decide quién pasa.`,
            'Entran y pasan 20. De 20 quedan 10, de 10 quedan 5, de 5 quedan 3. Luego hay una final con tres ganadores, todos por igual.',
          ],
        },
        {
          id: 'premio',
          title: 'Premio',
          rules: [
            `Los tres de la final son ganadores, todos por igual: no hay primer, segundo ni tercer premio. Cada uno publica en uno de estos sellos: ${parkineoContestLabelsLine(true)}.`,
            'Qué ganador va a cada sello y las condiciones de la publicación se cierran con los sellos y con cada autor.',
          ],
        },
        {
          id: 'fechas',
          title: 'Fechas',
          rules: [
            'No hay un día de cierre fijo. Las fechas de cada fase se anuncian en Parkineo.',
            'El envío de temas y la votación se abren y se cierran por separado. En la página del concurso se ve cómo está cada uno.',
          ],
        },
      ]
    : [
        {
          id: 'quien',
          title: 'Who can enter',
          rules: [
            'Anyone who produces breakbeat and is not on a label yet. An artist profile is not required.',
            'You enter with an Optimal Breaks account. It is free.',
          ],
        },
        {
          id: 'tema',
          title: 'The track',
          rules: [
            'Produced by you, breakbeat and unreleased: it cannot have come out on any label or as a release.',
            'No vocals or samples from other people without permission. A remix with vocals from a copyrighted track does not go in at any phase, not even the first: the track plays here and a label has to be able to release it. Your own voice, a voice you have been given the rights to, licensed samples or a remix authorised by the artist or their label are fine.',
            'MP3, WAV or M4A from 1 to 15 minutes. The WAV is stored as it is, with no conversion. MP3 25 MB, M4A 50 MB, WAV 250 MB. The file is uploaded on Parkineo.',
            'One track per producer and phase. If it does not go in, another can be sent in that same phase. Whoever goes through sends a new track.',
            'We listen before it goes public. We may choose not to publish it, or take it down.',
          ],
        },
        {
          id: 'voto',
          title: 'Voting and the cut',
          rules: [
            'The public votes with their account: from half a star to five, in half-star steps. One rating per track and account. Voting needs 20 tracks saved in the last 30 days, and to rate a track you need to have listened to at least 30 seconds of it on the site. Contestants do not vote.',
            `The users column is the average of the public ratings. ${parkineoContestJuryLine(false)} give their rating, which weighs the same as the public. The total is the average, out of 5, of the columns that already rated that track: anyone who has not rated yet does not count. That average orders the table and decides who goes through.`,
            'Anyone can enter and 20 go through. From 20 remain 10, from 10 remain 5, from 5 remain 3. Then there is a final with three winners, all equal.',
          ],
        },
        {
          id: 'premio',
          title: 'Prize',
          rules: [
            `The three in the final are winners, all equal: there is no first, second or third prize. Each one is released on one of these labels: ${parkineoContestLabelsLine(false)}.`,
            'Which winner goes to which label, and the release terms, are agreed with the labels and each author.',
          ],
        },
        {
          id: 'fechas',
          title: 'Dates',
          rules: [
            'There is no fixed closing day. Dates for each phase are announced on Parkineo.',
            'Sending tracks and voting open and close separately. The contest page shows where each one stands.',
          ],
        },
      ]

  // Numeración seguida de todas las bases, aunque vayan por apartados.
  const numbered = groups.map((group, gi) => ({
    ...group,
    start: groups.slice(0, gi).reduce((sum, prev) => sum + prev.rules.length, 0),
  }))

  return (
    <div className="lined min-h-screen">
      <section className="px-4 sm:px-6 pt-10 pb-12 sm:pt-14 border-b-[5px] border-[var(--ink)]">
        <div className="mx-auto max-w-[1280px]">
          <p className="m-0">
            <Link href={`/${lang}/parkineo`} className="text-[var(--red)] no-underline hover:underline" style={{ ...MONO, fontWeight: 700 }}>
              ← Parkineo
            </Link>
          </p>
          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-start">
            <div>
              <div className="sec-tag bg-[var(--yellow)]">
                {es ? `Ahora: fase ${state.phase} de ${total} · ${phaseLabel}` : `Now: phase ${state.phase} of ${total} · ${phaseLabel}`}
              </div>
              <h1 className="sec-title sec-title--compact">
                {es ? 'Bases del' : 'Contest'}
                <br />
                <span className="hl">{es ? 'concurso' : 'rules'}</span>
              </h1>
              <p className="mt-5 mb-0 max-w-[560px]" style={{ fontFamily: "'Special Elite', monospace", fontSize: 'clamp(16px, 2vw, 19px)', lineHeight: 1.6 }}>
                {es
                  ? 'Concurso de productores de Optimal Breaks. Todo lo que hay que saber antes de mandar un tema.'
                  : 'The Optimal Breaks producers contest. Everything to know before sending a track.'}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={`/${lang}/parkineo#tema`} className={`${BTN} bg-[var(--red)] text-white`} style={{ ...DISPLAY, fontSize: '13px' }}>
                  {es ? 'Mandar un tema' : 'Send a track'}
                </Link>
                <Link href={`/${lang}/parkineo/concurso`} className={`${BTN} bg-[var(--paper)] text-[var(--ink)]`} style={{ ...DISPLAY, fontSize: '13px' }}>
                  {es ? 'Ver la clasificación' : 'See the standings'}
                </Link>
              </div>
            </div>
            <dl className="m-0 grid sm:grid-cols-2 border-4 border-[var(--ink)] bg-[var(--paper)] shadow-[8px_8px_0_var(--ink)]">
              {facts.map((fact, index) => (
                <div
                  key={fact.k}
                  className={[
                    'p-4 sm:p-5',
                    index > 0 ? 'border-t-[3px] border-[var(--ink)]' : '',
                    index === 1 ? 'sm:border-t-0 sm:border-l-[3px]' : '',
                    index === 3 ? 'sm:border-l-[3px]' : '',
                    index === 0 ? 'bg-[var(--yellow)]' : '',
                  ].join(' ')}
                >
                  <dt style={{ ...MONO, fontSize: '11px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase' }}>{fact.k}</dt>
                  <dd className="mt-2 mb-0" style={{ ...MONO, fontSize: '15px', lineHeight: 1.5, fontWeight: 700 }}>{fact.v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="px-4 sm:px-6 py-12 sm:py-16 border-b-[5px] border-[var(--ink)] bg-[var(--yellow)]">
        <div className="mx-auto max-w-[1280px]">
          <h2 className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(22px, 3vw, 32px)', lineHeight: 1 }}>
            {es ? 'Cómo funciona' : 'How it works'}
          </h2>
          <ol className="mt-8 mb-0 p-0 list-none grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <li key={step.n} className="border-[3px] border-[var(--ink)] bg-[var(--paper)] p-4 sm:p-5 shadow-[4px_4px_0_var(--ink)]">
                <span className="block text-[var(--red)]" style={{ ...DISPLAY, fontSize: '28px', lineHeight: 1 }}>{step.n}</span>
                <span className="mt-3 block" style={{ ...DISPLAY, fontSize: '16px', lineHeight: 1.15 }}>{step.t}</span>
                <span className="mt-2 block" style={{ ...MONO, fontSize: '14px', lineHeight: 1.5 }}>{step.d}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="px-4 sm:px-6 py-12 sm:py-16 border-b-[5px] border-[var(--ink)]">
        <div className="mx-auto max-w-[1280px]">
          <h2 className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(22px, 3vw, 32px)', lineHeight: 1 }}>
            {es ? 'Las fases' : 'The phases'}
          </h2>
          <p className="mt-3 mb-5 max-w-[640px]" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>
            {es
              ? 'Cada fase tiene su clasificación. Quien pasa el corte empieza de cero en la siguiente.'
              : 'Each phase has its own standings. Whoever makes the cut starts from zero in the next one.'}
          </p>
          <p className="mb-8 max-w-[720px] border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-4 py-3" style={{ ...MONO, fontSize: '16px', lineHeight: 1.5, fontWeight: 700 }}>
            {es
              ? 'Un tema por productor y fase. Quien pasa el corte manda un tema nuevo.'
              : 'One track per producer and phase. Whoever makes the cut sends a new track.'}
          </p>
          <ParkineoContestPhases lang={lang} current={state.phase} />
        </div>
      </section>

      <section className="px-4 sm:px-6 py-12 sm:py-16 border-b-[5px] border-[var(--ink)]">
        <div className="mx-auto max-w-[1280px] grid gap-10 lg:grid-cols-[240px_minmax(0,1fr)]">
          <nav aria-label={es ? 'Apartados de las bases' : 'Rules sections'} className="lg:sticky lg:top-24 lg:self-start">
            <h2 className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(22px, 3vw, 32px)', lineHeight: 1 }}>
              {es ? 'Bases' : 'Rules'}
            </h2>
            <ul className="mt-5 mb-0 p-0 list-none flex flex-wrap gap-2 lg:flex-col">
              {groups.map((group) => (
                <li key={group.id}>
                  <a
                    href={`#${group.id}`}
                    className="inline-block border-2 border-[var(--ink)] bg-[var(--paper)] px-3 py-1 text-[var(--ink)] no-underline hover:bg-[var(--yellow)]"
                    style={{ ...MONO, fontSize: '13px', fontWeight: 700 }}
                  >
                    {group.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="grid gap-6">
            {numbered.map((group) => (
              <article key={group.id} id={group.id} className="scroll-mt-24 border-[3px] border-[var(--ink)] bg-[var(--paper)]">
                <h3 className="m-0 border-b-[3px] border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] px-4 py-2" style={{ ...DISPLAY, fontSize: '15px', lineHeight: 1.2 }}>
                  {group.title}
                </h3>
                <ol className="m-0 p-0 list-none">
                  {group.rules.map((rule, ri) => (
                      <li key={rule} className="grid grid-cols-[48px_minmax(0,1fr)] border-t-2 border-[var(--ink)] first:border-t-0">
                        <span className="flex items-start justify-center border-r-2 border-[var(--ink)] py-3 text-[var(--red)]" style={{ ...DISPLAY, fontSize: '14px' }}>
                          {group.start + ri + 1}
                        </span>
                        <span className="px-4 py-3" style={{ ...MONO, fontSize: '15px', lineHeight: 1.6 }}>{rule}</span>
                      </li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 sm:px-6 py-12 sm:py-14 bg-[var(--ink)] text-[var(--paper)]">
        <div className="mx-auto max-w-[1280px] flex flex-wrap items-center justify-between gap-6">
          <p className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(20px, 3vw, 30px)', lineHeight: 1.1 }}>
            {es ? '¿Tienes el tema?' : 'Got the track?'}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href={`/${lang}/parkineo#tema`} className={`${BTN} bg-[var(--yellow)] text-[var(--ink)] border-[var(--paper)]`} style={{ ...DISPLAY, fontSize: '13px' }}>
              {es ? 'Mandar un tema' : 'Send a track'}
            </Link>
            <Link href={`/${lang}/parkineo/concurso`} className={`${BTN} bg-[var(--paper)] text-[var(--ink)]`} style={{ ...DISPLAY, fontSize: '13px' }}>
              {es ? 'Ver la clasificación' : 'See the standings'}
            </Link>
          </div>
          <p className="m-0 w-full" style={{ ...MONO, fontSize: '13px' }}>
            {PARKINEO_CONTEST.labels.join(' · ')}
          </p>
        </div>
      </section>
    </div>
  )
}
