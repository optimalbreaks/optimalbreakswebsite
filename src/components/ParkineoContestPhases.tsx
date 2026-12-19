// ============================================
// OPTIMAL BREAKS — escalera de fases del concurso de Parkineo
// 20 → 10 → 5 → 2. Sin hooks: vale en servidor y en cliente.
// Cuando lleguen las eliminatorias, el cuadro se monta debajo de esto.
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
      className="m-0 p-0 list-none grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4"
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
              'relative border-[3px] border-[var(--ink)] p-3 sm:p-4 flex flex-col gap-2',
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
            <span className="flex items-baseline gap-2" style={{ ...DISPLAY, lineHeight: 1 }}>
              <span style={{ fontSize: 'clamp(22px, 3vw, 30px)' }}>{entrants ?? (es ? 'Libre' : 'Open')}</span>
              <span aria-hidden="true" style={{ fontSize: '16px' }}>→</span>
              <span style={{ fontSize: 'clamp(22px, 3vw, 30px)' }} className={live ? 'text-[var(--red)]' : undefined}>
                {row.cut}
              </span>
            </span>
            <span style={{ ...MONO, fontSize: '12px', lineHeight: 1.4 }}>
              {row.phase === 1
                ? es ? 'Entra quien quiera con un tema.' : 'Anyone can enter with one track.'
                : es ? 'Quien pasó manda un tema nuevo.' : 'Those who went through send a new track.'}
              {' '}
              {es ? row.nextEs : row.nextEn}.
            </span>
          </li>
        )
      })}
    </ol>
  )
}
