// ============================================
// OPTIMAL BREAKS — los sellos del concurso de Parkineo
// Dirty Kitchen Rave, Frequency Fusion y Samay Records ponen el premio: cada uno publica a un
// ganador, por igual. Sin ellos no hay concurso (Narciso, 19 dic 2026): logo, ficha y
// enlaces a sus webs, en el hero de /parkineo. Sin hooks: componente de servidor.
// ============================================

import Link from 'next/link'
import CardThumbnail from '@/components/CardThumbnail'
import { parkineoContestLabelShortName, type ParkineoContestLabel } from '@/lib/parkineo-tracks'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, textTransform: 'uppercase' } as const
const CHIP =
  'inline-flex items-center gap-1 border-2 border-[var(--ink)] px-3 py-1.5 no-underline'

type LinkItem = { href: string; label: string; external: boolean }

function hostLabel(url: string, es: boolean): string {
  if (/bandcamp\.com/i.test(url)) return 'Bandcamp'
  if (/soundcloud\.com/i.test(url)) return 'SoundCloud'
  return es ? 'Web' : 'Website'
}

/** Ficha propia + web + Instagram + Beatport, sin repetir (la web de un sello puede ser su Instagram). */
function labelLinks(label: ParkineoContestLabel, lang: string): LinkItem[] {
  const es = lang === 'es'
  const out: LinkItem[] = [
    { href: `/${lang}/labels/${label.slug}`, label: es ? 'Ficha en Optimal Breaks' : 'Optimal Breaks profile', external: false },
  ]
  const seen = new Set<string>()
  const norm = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase()
  const add = (url: string | null | undefined, text: string) => {
    const u = url?.trim()
    if (!u || !/^https?:\/\//i.test(u) || seen.has(norm(u))) return
    seen.add(norm(u))
    out.push({ href: u, label: text, external: true })
  }
  const instagram = label.instagram
  if (label.website && (!instagram || norm(label.website) !== norm(instagram))) {
    add(label.website, hostLabel(label.website, es))
  }
  add(instagram, 'Instagram')
  add(label.beatport_url, 'Beatport')
  return out
}

export default function ParkineoContestLabels({
  lang,
  labels,
}: {
  lang: string
  labels: ParkineoContestLabel[]
}) {
  const es = lang === 'es'
  if (labels.length === 0) return null
  return (
    <section
      id="sellos"
      aria-labelledby="sellos-concurso"
      className="scroll-mt-24 mt-12 border-4 border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] p-5 sm:p-7 shadow-[8px_8px_0_var(--red)]"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <p className="m-0" style={{ ...MONO, fontSize: '12px', fontWeight: 700, letterSpacing: '2.5px', textTransform: 'uppercase' }}>
            {es ? 'Los sellos del concurso' : 'The contest labels'}
          </p>
          <h2 id="sellos-concurso" className="mt-2 mb-0 text-[var(--yellow)]" style={{ ...DISPLAY, fontSize: 'clamp(22px, 3vw, 34px)', lineHeight: 1.05, letterSpacing: '-0.5px' }}>
            {es ? 'Sin ellos no habría concurso' : 'Without them there would be no contest'}
          </h2>
        </div>
        <p className="m-0 max-w-[520px]" style={{ ...MONO, fontSize: '15px', lineHeight: 1.55, fontWeight: 700 }}>
          {es
            ? 'Ponen el premio: cada uno publica el tema de uno de los tres ganadores. Gracias por apostar por quien empieza.'
            : 'They put up the prize: each one releases the track of one of the three winners. Thanks for backing people who are starting out.'}
        </p>
      </div>
      <ul className="mt-6 mb-0 p-0 list-none grid gap-5 md:grid-cols-3">
        {labels.map((label) => (
          <li
            key={label.slug}
            className="grid grid-cols-[104px_minmax(0,1fr)] sm:grid-cols-[148px_minmax(0,1fr)] gap-4 sm:gap-5 items-center border-[3px] border-[var(--paper)] bg-[var(--paper)] text-[var(--ink)] p-3 sm:p-4"
          >
            <Link
              href={`/${lang}/labels/${label.slug}`}
              className="block"
              aria-label={es ? `Ficha de ${label.name}` : `${label.name} profile`}
            >
              <CardThumbnail
                src={label.image_url}
                alt={es ? `Logo de ${label.name}` : `${label.name} logo`}
                aspectClass="aspect-square w-full"
                frameClass="border-[3px] border-[var(--ink)]"
                fit="contain"
                sizes="148px"
              />
            </Link>
            <div className="min-w-0">
              <p className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(17px, 2vw, 22px)', lineHeight: 1.1 }}>
                {label.name}
              </p>
              <p className="mt-1 mb-0" style={{ ...MONO, fontSize: '13px', lineHeight: 1.4 }}>
                {es ? 'Publica a uno de los ganadores' : 'Releases one of the winners'}
              </p>
              <ul className="mt-3 mb-0 p-0 list-none flex flex-wrap gap-2">
                {labelLinks(label, lang).map((item) => (
                  <li key={item.href}>
                    {item.external ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${CHIP} bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--yellow)]`}
                        style={{ ...MONO, fontSize: '12px', fontWeight: 700 }}
                      >
                        {item.label} <span aria-hidden="true">↗</span>
                        <span className="sr-only">{es ? ' (abre en otra pestaña)' : ' (opens in a new tab)'}</span>
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        className={`${CHIP} bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--red)]`}
                        style={{ ...MONO, fontSize: '12px', fontWeight: 700 }}
                      >
                        {item.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Fila corta para arriba del hero: los logos, que se vean sin bajar. Lleva a la banda #sellos. */
export function ParkineoContestLabelsStrip({ lang, labels }: { lang: string; labels: ParkineoContestLabel[] }) {
  const es = lang === 'es'
  if (labels.length === 0) return null
  return (
    <div className="mt-6">
      <p className="m-0" style={{ ...MONO, fontSize: '12px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase' }}>
        {es ? 'Premio de' : 'Prize by'}
      </p>
      <ul className="mt-2 mb-0 p-0 list-none flex flex-wrap gap-2">
        {labels.map((label) => (
          <li key={label.slug}>
            <a
              href="#sellos"
              className="flex items-center gap-2 border-[3px] border-[var(--ink)] bg-[var(--paper)] pr-2.5 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--yellow)]"
            >
              <span className="block w-9 border-r-[3px] border-[var(--ink)]">
                <CardThumbnail
                  src={label.image_url}
                  alt=""
                  aspectClass="aspect-square w-full"
                  frameClass=""
                  fit="contain"
                  sizes="36px"
                />
              </span>
              <span style={{ ...DISPLAY, fontSize: '11px', lineHeight: 1.1 }}>{parkineoContestLabelShortName(label.slug, label.name)}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
