// ============================================
// OPTIMAL BREAKS — escalera de fases del concurso de Parkineo
// 20 → 10 → 5 → 3 → final, tres ganadores por igual.
// Sin hooks: vale en servidor y en cliente.
// ============================================

import {
  PARKINEO_CONTEST_PHASES,
  type ParkineoContestPhase,
} from '@/lib/parkineo-tracks'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = { fontFamily: "'Unbounded', sans-serif", fontWeight: 900, textTransform: 'uppercase' } as const

/** Cuántos compiten en cada fase: la primera es abierta; el resto, el corte de la anterior. */
export function parkineoPhaseEntrants(phase: number): number | null {
  const index = PARKINEO_CONTEST_PHASES.findIndex((row) => row.phase === phase)
  if (index <= 0) return null
  return PARKINEO_CONTEST_PHASES[index - 1].cut
}

export default function ParkineoContestPhases({
  lang,
  current,
}: {
  lang: string
  current: ParkineoContestPhase
}) {
  const es = lang === 'es'
  return (
    <ol
      className="m-0 p-0 list-none grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4"
      aria-label={es ? 'Fases del concurso' : 'Contest phases'}
    >
      {PARKINEO_CONTEST_PHASES.map((row) => {
        const done = row.phase < current
        const live = row.phase === current
        const entrants = parkineoPhaseEntrants(row.phase)
        return (
          <li
            key={row.phase}
            aria-current={live ? 'step' : undefined}
            className={[
              'relative min-w-0 border-[3px] border-[var(--ink)] p-3 sm:p-4 flex flex-col gap-2',
              row.phase === 5 ? 'col-span-2 md:col-span-1' : '',
              live
                ? 'bg-[var(--yellow)] shadow-[6px_6px_0_var(--ink)]'
                : done
                  ? 'bg-[var(--ink)] text-[var(--paper)]'
                  : 'bg-[var(--paper)] border-dashed',
            ].join(' ')}
          >
            <div className="flex items-center justify-between gap-2">
              <span style={{ ...MONO, fontSize: '11px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase' }}>
                {es ? `Fase ${row.phase}` : `Phase ${row.phase}`}
              </span>
              {live ? (
                <span
                  className="bg-[var(--red)] text-white px-2 py-[2px]"
                  style={{ ...MONO, fontSize: '10px', fontWeight: 700, letterSpacing: '1.5px', textTransform: 'uppercase' }}
                >
                  {es ? 'Ahora' : 'Now'}
                </span>
              ) : done ? (
                <span aria-label={es ? 'Cerrada' : 'Closed'} style={{ ...MONO, fontWeight: 700 }}>✓</span>
              ) : null}
            </div>
            <span style={{ ...DISPLAY, fontSize: 'clamp(15px, 1.8vw, 19px)', lineHeight: 1.1 }}>
              {es ? row.es : row.en}
            </span>
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1" style={{ ...DISPLAY, lineHeight: 1 }}>
              <span style={{ fontSize: 'clamp(20px, 2.6vw, 30px)' }}>{entrants ?? (es ? 'Libre' : 'Open')}</span>
              <span aria-hidden="true" style={{ fontSize: '16px' }}>→</span>
              <span style={{ fontSize: 'clamp(18px, 2.2vw, 26px)' }} className={live ? 'text-[var(--red)]' : undefined}>
                {row.phase === 5 ? 3 : row.cut}
              </span>
            </span>
            <span style={{ ...MONO, fontSize: '12px', lineHeight: 1.4, fontWeight: 700 }}>
              {row.phase === 1
                ? es ? 'Un tema por productor.' : 'One track per producer.'
                : row.phase === 5
                  ? es ? 'Los tres mandan un tema nuevo.' : 'The three send a new track.'
                  : es ? 'Un tema nuevo cada uno.' : 'A new track each.'}
            </span>
            <span style={{ ...MONO, fontSize: '12px', lineHeight: 1.4 }}>
              {es ? row.nextEs : row.nextEn}.
            </span>
          </li>
        )
      })}
    </ol>
  )
}
