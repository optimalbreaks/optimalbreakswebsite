// ============================================
// OPTIMAL BREAKS — los sellos del concurso de Parkineo
// Dirty Kitchen Rave, Frequency Fusion y Samay Records ponen el premio: cada uno publica a un
// ganador, por igual. Sin ellos no hay concurso (Narciso, 19 dic 2026): logo, ficha y
// enlaces a sus webs, en el hero de /parkineo. Sin hooks: componente de servidor.
// ============================================

import Link from 'next/link'
import CardThumbnail from '@/components/CardThumbnail'
import { parkineoContestLabelShortName, type ParkineoContestLabel } from '@/lib/parkineo-tracks'
import type { ParkineoContestArtistCard } from '@/lib/parkineo-contest-board'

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
    { href: `/${lang}/labels/${label.slug}`, label: es ? 'Ficha' : 'Profile', external: false },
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
            className="grid grid-cols-[88px_minmax(0,1fr)] sm:grid-cols-[112px_minmax(0,1fr)] gap-3 sm:gap-4 items-center border-[3px] border-[var(--paper)] bg-[var(--paper)] text-[var(--ink)] p-3 sm:p-4"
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
              <p className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(15px, 1.6vw, 18px)', lineHeight: 1.15 }}>
                {parkineoContestLabelShortName(label.slug, label.name)}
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

/** Miniatura de la banda de sellos, para arriba de `/parkineo/concurso`. */
export function ParkineoContestLabelsMini({ lang, labels }: { lang: string; labels: ParkineoContestLabel[] }) {
  const es = lang === 'es'
  if (labels.length === 0) return null
  return (
    <section
      aria-labelledby="sellos-concurso-mini"
      className="border-4 border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] p-4 sm:p-5 shadow-[6px_6px_0_var(--red)]"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="m-0" style={{ ...MONO, fontSize: '11px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase' }}>
            {es ? 'Los sellos del concurso' : 'The contest labels'}
          </p>
          <h2 id="sellos-concurso-mini" className="mt-1 mb-0 text-[var(--yellow)]" style={{ ...DISPLAY, fontSize: 'clamp(16px, 2.4vw, 22px)', lineHeight: 1.1, letterSpacing: '-0.4px' }}>
            {es ? 'Sin ellos no habría concurso' : 'Without them there would be no contest'}
          </h2>
        </div>
        <p className="m-0 max-w-[420px]" style={{ ...MONO, fontSize: '13px', lineHeight: 1.45, fontWeight: 700 }}>
          {es
            ? 'Ponen el premio: cada uno publica a uno de los tres ganadores.'
            : 'They put up the prize: each one releases one of the three winners.'}
        </p>
      </div>
      <ul className="mt-4 mb-0 p-0 list-none grid grid-cols-3 gap-2 sm:gap-3">
        {labels.map((label) => (
          <li key={label.slug}>
            <Link
              href={`/${lang}/labels/${label.slug}`}
              className="flex h-full flex-col items-center gap-2 border-[3px] border-[var(--paper)] bg-[var(--paper)] p-2 text-center text-[var(--ink)] no-underline hover:bg-[var(--yellow)] lg:flex-row lg:items-center lg:gap-3 lg:p-3 lg:text-left"
              aria-label={es ? `Ficha de ${label.name}` : `${label.name} profile`}
            >
              <span className="block w-12 shrink-0 sm:w-14 lg:w-16">
                <CardThumbnail
                  src={label.image_url}
                  alt=""
                  aspectClass="aspect-square w-full"
                  frameClass="border-2 border-[var(--ink)]"
                  fit="contain"
                  sizes="64px"
                />
              </span>
              <span className="flex min-h-[2.4em] min-w-0 items-center lg:min-h-0" style={{ ...DISPLAY, fontSize: 'clamp(10px, 2.2vw, 13px)', lineHeight: 1.15 }}>
                {parkineoContestLabelShortName(label.slug, label.name)}
              </span>
            </Link>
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
    <div>
      <p className="m-0" style={{ ...MONO, fontSize: '12px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase' }}>
        {es ? 'Premio de' : 'Prize by'}
      </p>
      <ul className="mt-2 mb-0 p-0 list-none flex flex-wrap gap-3">
        {labels.map((label) => (
          <li key={label.slug}>
            <a
              href="#sellos"
              className="flex items-center gap-2 border-[3px] border-[var(--ink)] bg-[var(--paper)] pr-3 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--yellow)]"
            >
              <span className="block w-11 border-r-[3px] border-[var(--ink)]">
                <CardThumbnail
                  src={label.image_url}
                  alt=""
                  aspectClass="aspect-square w-full"
                  frameClass=""
                  fit="contain"
                  sizes="44px"
                />
              </span>
              <span style={{ ...DISPLAY, fontSize: '12px', lineHeight: 1.1 }}>{parkineoContestLabelShortName(label.slug, label.name)}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Productores de la fase que ya tienen ficha, en el orden del Top histórico de artistas. */
export function ParkineoContestFeatured({
  lang,
  artists,
}: {
  lang: string
  artists: ParkineoContestArtistCard[]
}) {
  const es = lang === 'es'
  if (artists.length === 0) return null
  return (
    <section aria-labelledby="participantes-destacados" className="mt-8">
      <h2 id="participantes-destacados" className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(18px, 2.6vw, 26px)', lineHeight: 1.1 }}>
        {es ? 'Participantes destacados' : 'Featured participants'}
      </h2>
      <p className="mt-3 mb-0 max-w-[720px]" style={{ fontFamily: "'Special Elite', monospace", fontSize: 'clamp(15px, 1.8vw, 17px)', lineHeight: 1.55 }}>
        {es
          ? 'Destacamos a estos participantes porque, previo a este concurso, ya tenían ficha en la web. Les agradecemos mucho el interés en el concurso y que se hayan decidido a participar.'
          : 'We highlight these participants because they already had a profile on the site before this contest. We thank them for their interest in the contest and for deciding to take part.'}
      </p>
      <ul className="mt-4 mb-0 p-0 list-none grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
        {artists.map((artist) => (
          <li key={artist.slug}>
            <Link
              href={`/${lang}/artists/${artist.slug}`}
              className="flex aspect-square h-full min-w-0 flex-col overflow-hidden border-[3px] border-[var(--ink)] bg-[var(--paper)] text-center text-[var(--ink)] no-underline shadow-[6px_6px_0_var(--ink)] hover:bg-[var(--yellow)]"
              aria-label={es ? `Ficha de ${artist.name}` : `${artist.name} profile`}
            >
              <span className="relative min-h-0 w-full flex-1">
                <CardThumbnail
                  src={artist.image_url}
                  alt=""
                  heightClass="h-full"
                  frameClass="border-b-[3px] border-[var(--ink)]"
                  fit="cover"
                  sizes="(min-width: 1280px) 220px, (min-width: 768px) 30vw, 45vw"
                />
              </span>
              <span className="flex min-h-[2.6em] w-full shrink-0 items-center justify-center px-2 py-2" style={{ ...DISPLAY, fontSize: 'clamp(12px, 1.4vw, 15px)', lineHeight: 1.15 }}>
                {artist.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
