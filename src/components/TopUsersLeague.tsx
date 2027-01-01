// ============================================
// OPTIMAL BREAKS — Top Users (liga de usuarios, 22 dic 2026)
// ----------------------------------------------
// Tabla estilo liga del concurso: Top 15 + fila propia abajo si está fuera.
// Las demás filas salen con el nombre de perfil si esa cuenta tiene la lista
// pública (`is_tracks_public`); si no, «Usuario anónimo #N». Las notas de los
// demás son «?». Una cuenta admin o colaboradora ve todos los nombres y las notas.
// Colaboradores y artistas con ficha reclamada no compiten ni salen en la lista.
// El botón «i» de cada columna dice qué mide, sin la fórmula exacta ni el tope.
// El Total sí enseña los pesos (27 dic 2026): Votos 25 %, Fidelidad 20 %,
// Tiempo 15 %, Compartir 15 %, Escucha 10 %, Al día 10 %, Criterio 5 %.
// La clasificación es del mes natural de Madrid: se cierra el último día y el
// día 1 empieza de cero. El bloque «Qué consigo con mis puntos» (`#premios`)
// cuenta el cierre mensual y el premio al ganador del mes.
// Arriba, el registro «Ganador del mes» por años: un marco por mes. Si ese mes
// tiene premio con foto, el cuadrado enseña el premio (1 ene 2027: la D de
// Deiv pasa a la carátula del CD). Si no hay foto de premio, la del ganador
// o su inicial. Debajo: el premio, el mes, la raya, y luego el nombre y el
// total (1 ene 2027, pedido de Narciso). Un ganador por mes (el primero).
// No sale solo al cerrar: se nombra a mano tras mirar la tabla
// (`scripts/top-users-winner.mjs`); hasta entonces el marco dice «Por anunciar».
// Al lado del registro, el premio del mes en juego (`LEAGUE_PRIZES`): solo se
// anuncia el mes que Narciso ha dicho. Diciembre de 2026: un CD de DJ Žaibas.
// Enero de 2027 (30 dic 2026): la camiseta Corazón Andalú, regalo de Ceceo.
// Debajo de `#premios`, «Próximos premios» (`LEAGUE_UPCOMING_PRIZES`): el
// saco de premios aún sin mes. Al cerrar se elige cuál se da.
// ============================================

'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/AuthProvider'
import ShareButtons from '@/components/ShareButtons'
import type { Locale } from '@/lib/i18n-config'
import type { LeagueHallMonth, LeagueRow, LeagueScores, LeagueView } from '@/lib/user-league'

const MONO = { fontFamily: "'Courier Prime', monospace" } as const
const DISPLAY = {
  fontFamily: "'Unbounded', sans-serif",
  fontWeight: 900,
  letterSpacing: '0.5px',
  textTransform: 'uppercase',
} as const
const HEAD = {
  ...MONO,
  fontWeight: 700,
  fontSize: '11px',
  letterSpacing: '1.2px',
  textTransform: 'uppercase',
} as const

type FacetKey = keyof LeagueScores

// `help*` dice qué mide la columna (botón «i»); `tip*`, cómo sumar en ella
// (bloque «Cómo ganar puntos»). Ninguno lleva la fórmula ni las cifras de los topes.
// `weight` es el porcentaje del Total; tiene que coincidir con `LEAGUE_WEIGHTS`.
const FACETS: Array<{
  key: FacetKey
  es: string
  en: string
  weight: number
  helpEs: string
  helpEn: string
  tipEs: string
  tipEn: string
}> = [
  {
    key: 'fidelity',
    es: 'Fidelidad',
    en: 'Loyalty',
    weight: 20,
    helpEs: 'Días distintos de este mes en los que has entrado o has tenido actividad. Cuantos más días, más puntos. Entrar muchas veces el mismo día no suma más.',
    helpEn: 'Distinct days this month on which you visited or did something. More days means more points. Visiting many times on the same day does not add more.',
    tipEs: 'Entra con tu sesión iniciada varios días a la semana, aunque sea un rato. Una visita corta cuenta lo mismo que pasar el día entero en la web.',
    tipEn: 'Drop by several days a week while signed in, even for a few minutes. A short visit counts the same as a whole day on the site.',
  },
  {
    key: 'votes',
    es: 'Votos',
    en: 'Votes',
    weight: 25,
    helpEs: 'Tus «+» de este mes. Cada día cuenta hasta un tope, así que guardar muchos temas de golpe no llena la columna.',
    helpEn: 'Your saves this month. Each day counts up to a cap, so saving a lot of tracks at once does not fill the column.',
    tipEs: 'Pulsa «+» en los temas que te gustan, unos pocos cada día. Repartir los votos a lo largo del mes sube más que guardar cien en una tarde.',
    tipEn: 'Hit "+" on the tracks you like, a few each day. Spreading your votes across the month lifts this more than saving a hundred in one afternoon.',
  },
  {
    key: 'listens',
    es: 'Escucha',
    en: 'Listening',
    weight: 10,
    helpEs: 'Temas distintos que has puesto a sonar este mes. Cada día cuenta hasta un tope: dejar la lista sonando toda la noche no llena la columna.',
    helpEn: 'Distinct tracks you have played this month. Each day counts up to a cap, so leaving a playlist running all night does not fill the column.',
    tipEs: 'Pon a sonar temas distintos cada día. Lo que cuenta es la variedad: repetir el mismo tema el mismo día no suma.',
    tipEn: 'Play different tracks every day. Variety is what counts: playing the same track again on the same day does not add.',
  },
  {
    key: 'time',
    es: 'Tiempo',
    en: 'Time',
    weight: 15,
    helpEs: 'Minutos que ha sonado la música en tu cuenta este mes. Cuenta el audio de la web. Los vídeos de YouTube y SoundCloud no suman. Cada día tiene un tope.',
    helpEn: 'Minutes of music played on your account this month. It counts audio hosted on the site. YouTube and SoundCloud videos do not. Each day has a cap.',
    tipEs: 'Deja sonar los temas y las sesiones en el reproductor de la web. Saltar de tema a los pocos segundos casi no suma: cuentan los minutos que suena de verdad.',
    tipEn: 'Let tracks and sets play in the site player. Skipping after a few seconds adds next to nothing: what counts is the minutes that actually play.',
  },
  {
    key: 'taste',
    es: 'Criterio',
    en: 'Taste',
    weight: 5,
    helpEs: 'Qué parte de tus «+» la habías escuchado antes de votar. Votar sin escuchar deja esta columna baja.',
    helpEn: 'How much of what you saved you had listened to first. Saving without listening keeps this column low.',
    tipEs: 'Escucha el tema antes de darle al «+». La columna llega arriba cuando llevas unos cuantos votos así; con uno o dos todavía no.',
    tipEn: 'Listen to the track before you hit "+". The column only gets to the top once you have a fair number of votes like that; one or two is not enough.',
  },
  {
    key: 'fresh',
    es: 'Al día',
    en: 'Up to date',
    weight: 10,
    helpEs: 'Novedades que has escuchado este mes: temas que llevaban menos de 30 días en la calle cuando los pusiste. Cada día cuenta hasta un tope.',
    helpEn: 'New releases you have played this month: tracks that had been out for less than 30 days when you played them. Each day counts up to a cap.',
    tipEs: 'Escucha lo que acaba de salir. Lo tienes en Tracks, en las últimas semanas de New Releases.',
    tipEn: 'Listen to what has just come out. You will find it in Tracks, in the latest New Releases weeks.',
  },
  {
    key: 'shares',
    es: 'Compartir',
    en: 'Sharing',
    weight: 15,
    helpEs: 'Veces que has pulsado compartir este mes. Cada día cuenta hasta un tope, y repetir el mismo enlace el mismo día no suma.',
    helpEn: 'Times you have tapped share this month. Each day counts up to a cap, and sharing the same link again on the same day does not add.',
    tipEs: 'Usa el botón de compartir de un tema, una sesión, un artista, un evento o un artículo. Cada enlace distinto suma una vez al día.',
    tipEn: 'Use the share button on a track, a set, an artist, an event or an article. Each different link adds once a day.',
  },
]

/**
 * Lo que vale para todas las columnas, debajo de las siete tarjetas.
 * `onlyMonth` = la nota solo sale mientras ese mes está en juego.
 */
const LEAGUE_NOTES: Array<{ es: string; en: string; onlyMonth?: string }> = [
  {
    es: 'Hace falta tener la sesión iniciada. Lo que escuchas, votas o compartes sin entrar en tu cuenta no suma.',
    en: 'You need to be signed in. What you play, vote or share while signed out does not add.',
  },
  {
    es: 'Todas las columnas tienen un tope diario. Gana la constancia: un día fuerte no compensa tres semanas sin entrar.',
    en: 'Every column has a daily cap. Consistency wins: one big day does not make up for three weeks away.',
  },
  {
    es: 'Cuenta solo el mes en curso. El día 1 todo el mundo empieza de cero y los puntos se van sumando hasta el último día.',
    en: 'Only the current month counts. On the 1st everyone starts from zero and points add up until the last day.',
  },
  {
    es: 'La tabla se recalcula cada pocos minutos. Si acabas de votar o de escuchar, espera un poco y recarga.',
    en: 'The table is recalculated every few minutes. If you have just voted or listened, wait a little and reload.',
  },
  {
    es: 'Tiempo y Compartir empezaron a contarse el 22 de diciembre de 2026. Por eso en diciembre salen bajas para todo el mundo.',
    en: 'Time and Sharing started being counted on 22 December 2026. That is why they are low for everyone in December.',
    onlyMonth: '2026-12',
  },
  {
    es: 'Si entras en el Top 15 sale tu nombre de perfil, nunca tus notas. Si prefieres salir como usuario anónimo, apaga «Lista pública» en Mi cuenta › Perfil › Privacidad.',
    en: 'If you make the Top 15 your profile name is shown, never your scores. To appear as an anonymous user instead, turn off "Public list" under My account › Profile › Privacy.',
  },
  {
    es: 'Si ganas el mes, tu nombre y tu foto de perfil salen arriba, en «Ganador del mes». Con la «Lista pública» apagada sales como ganador anónimo.',
    en: 'If you win the month, your profile name and photo go up top, under "Winner of the month". With "Public list" off you appear as an anonymous winner.',
  },
]

/**
 * Premio de cada mes (`YYYY-MM`). Solo entra aquí lo que Narciso ha dicho:
 * un mes sin línea no anuncia premio. `itemEs/En` es el premio en corto (sale
 * también en el marco del mes); `byEs/En`, quién lo regala; `line*`, las dos
 * cosas en minúscula para el bloque de premios; `blurb*`, una frase.
 * `cover` va por `/api/og/image-proxy` (carátula de Beatport).
 */
const LEAGUE_PRIZES: Record<string, {
  itemEs: string
  itemEn: string
  byEs: string
  byEn: string
  lineEs: string
  lineEn: string
  blurbEs: string
  blurbEn: string
  cover: string
  links: Array<{ es: string; en: string; path: string }>
}> = {
  '2026-12': {
    itemEs: 'Un CD',
    itemEn: 'A CD',
    byEs: 'Regalo de DJ Žaibas',
    byEn: 'A gift from DJ Žaibas',
    lineEs: 'un CD, regalo de DJ Žaibas',
    lineEn: 'a CD, a gift from DJ Žaibas',
    blurbEs: 'DJ Žaibas, que acaba de publicar el álbum Virtual Ascent, regala un CD a quien acabe diciembre en el primer puesto.',
    blurbEn: 'DJ Žaibas, who has just released the album Virtual Ascent, is giving a CD to whoever ends December in first place.',
    cover: 'https://geo-media.beatport.com/image_size/500x500/105cb7ad-553c-4948-91b0-6e472f9d8969.jpg',
    links: [
      { es: 'Leer el artículo →', en: 'Read the article →', path: '/blog/dj-zaibas-virtual-ascent' },
      { es: 'Ficha de DJ Žaibas →', en: 'DJ Žaibas profile →', path: '/artists/dj-zaibas' },
    ],
  },
  // Narciso, 30 dic 2026: «el premio del próximo mes va a ser la camiseta de Corazón Andalú».
  // `cover` es una imagen de la web (empieza por «/»): no pasa por el proxy.
  '2027-01': {
    itemEs: 'Camiseta Corazón Andalú',
    itemEn: 'Andalusian Heart T-shirt',
    byEs: 'Regalo de Ceceo',
    byEn: 'A gift from Ceceo',
    lineEs: 'una camiseta Corazón Andalú, regalo de Ceceo',
    lineEn: 'a Corazón Andalú (Andalusian Heart) T-shirt, a gift from Ceceo',
    blurbEs: 'Ceceo, marca de ropa con orígenes gaditanos, regala una camiseta Corazón Andalú a quien acabe enero en el primer puesto.',
    blurbEn: 'Ceceo, a clothing brand with roots in Cádiz, is giving a Corazón Andalú T-shirt to whoever ends January in first place.',
    cover: '/images/prizes/ceceo-camiseta-corazon-andalu-negra.webp',
    links: [],
  },
}

/**
 * Premios posibles de los meses que vienen (27 dic 2026).
 * El que ya tiene mes lo dice en la etiqueta; el resto se elige al cerrar.
 * No meter aquí un mes: eso va en `LEAGUE_PRIZES` cuando Narciso lo diga.
 */
const LEAGUE_UPCOMING_PRIZES: Array<{
  id: string
  image: string
  imageFit: 'cover' | 'contain'
  imageAltEs: string
  imageAltEn: string
  kickerEs: string
  kickerEn: string
  titleEs: string
  titleEn: string
  byEs: string
  byEn: string
  blurbEs: string
  blurbEn: string
  noteEs?: string
  noteEn?: string
  links: Array<{ es: string; en: string; href: string; external?: boolean }>
}> = [
  {
    id: 'karpin-ia',
    image: '/images/artists/dj_karpin.webp',
    imageFit: 'cover',
    imageAltEs: 'DJ Karpin',
    imageAltEn: 'DJ Karpin',
    kickerEs: 'Con su permiso',
    kickerEn: 'With his permission',
    titleEs: 'Una foto con DJ Karpin hecha con IA',
    titleEn: 'A photo with DJ Karpin made with AI',
    byEs: 'El artista de Sevilla',
    byEn: 'The artist from Seville',
    blurbEs: 'El artista de Sevilla nos da permiso para generar una foto con él y contigo. Con suerte, si algún día te lo encuentras, podrás hacerte una foto de verdad.',
    blurbEn: 'The artist from Seville gives us permission to generate a photo of him with you. With luck, if you ever run into him, you can take a real photo.',
    noteEs: 'ES COÑA: haremos lo posible, tanto nosotros como Karpin, porque esa foto sea real lo antes posible!',
    noteEn: "IT'S A JOKE: we'll do our best, and so will Karpin, to make that photo real as soon as possible!",
    links: [
      { es: 'Ficha de DJ Karpin →', en: 'DJ Karpin profile →', href: '/artists/dj-karpin' },
    ],
  },
  {
    id: 'ceceo-camiseta',
    image: '/images/prizes/ceceo-camiseta-corazon-andalu-negra.webp',
    imageFit: 'contain',
    imageAltEs: 'Camiseta Corazón Andalú Negra de Ceceo',
    imageAltEn: 'Ceceo black Andalusian Heart T-shirt',
    kickerEs: 'Premio de enero · regalo de Ceceo',
    kickerEn: 'January prize · a gift from Ceceo',
    titleEs: 'Camiseta Corazón Andalú',
    titleEn: 'Andalusian Heart T-shirt',
    byEs: 'Marca de ropa con orígenes gaditanos',
    byEn: 'A clothing brand with roots in Cádiz',
    blurbEs: 'Ceceo nos regala una camiseta Corazón Andalú.',
    blurbEn: 'Ceceo is giving us a Corazón Andalú (Andalusian Heart) T-shirt.',
    links: [
      {
        es: 'Saber más de Ceceo →',
        en: 'More about Ceceo →',
        href: 'https://www.ceceoco.com/',
        external: true,
      },
      {
        es: 'Ver la camiseta →',
        en: 'See the T-shirt →',
        href: 'https://www.ceceoco.com/tienda/camisetas/camiseta-corazon-andalu-negra/',
        external: true,
      },
    ],
  },
]

const TOTAL_HELP = {
  es: 'La media ponderada de las siete columnas. Votos 25 %, Fidelidad 20 %, Tiempo 15 %, Compartir 15 %, Escucha 10 %, Al día 10 %, Criterio 5 %.',
  en: 'The weighted average of the seven columns. Votes 25%, Loyalty 20%, Time 15%, Sharing 15%, Listening 10%, Up to date 10%, Taste 5%.',
}

/** «diciembre de 2026» / «December 2026» a partir de `YYYY-MM`. */
function monthLabel(month: string, es: boolean): string {
  const d = new Date(`${month}-01T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(es ? 'es-ES' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d)
}

/** «diciembre» / «December» a partir de `YYYY-MM`. */
function monthOnlyLabel(month: string, es: boolean): string {
  const d = new Date(`${month}-01T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return month
  return new Intl.DateTimeFormat(es ? 'es-ES' : 'en-GB', { month: 'long', timeZone: 'UTC' }).format(d)
}

/** «31 de diciembre» / «31 December» a partir de `YYYY-MM-DD`. */
function dayLabel(day: string, es: boolean): string {
  const d = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(es ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d)
}

function fmt1(n: number, es: boolean): string {
  const s = n.toFixed(1)
  return es ? s.replace('.', ',') : s
}

function fmt2(n: number, es: boolean): string {
  const s = n.toFixed(2)
  return es ? s.replace('.', ',') : s
}

export default function TopUsersLeague({ lang }: { lang: Locale }) {
  const es = lang === 'es'
  const { user, loading: authLoading } = useAuth()
  const [view, setView] = useState<LeagueView | null>(null)
  const [error, setError] = useState(false)
  const [help, setHelp] = useState<FacetKey | 'total' | null>(null)
  // Año elegido en el registro de ganadores. Null = el del mes en juego.
  const [hallYearPick, setHallYearPick] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/top-users', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`http ${r.status}`))))
      .then((data: LeagueView) => {
        if (!cancelled) {
          setError(false)
          setView(data)
        }
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
    return () => { cancelled = true }
  }, [user?.id])

  const loading = view === null && !error

  const me = view?.me ?? null
  const seesLeagueData = Boolean(view?.seesLeagueData)
  const topRows: LeagueRow[] = Array.isArray(view?.rows) ? view.rows : []
  const rowAt = (pos: number) => topRows.find((row) => row.rank === pos)
  const topSize = view?.topSize ?? 15
  const monthName = view?.month ? monthLabel(view.month, es) : ''
  const closeDay = view?.closesOn ? dayLabel(view.closesOn, es) : ''
  const daysLeft = view?.daysLeft ?? 0
  const notes = LEAGUE_NOTES.filter((note) => !note.onlyMonth || note.onlyMonth === view?.month)
  const hall: LeagueHallMonth[] = Array.isArray(view?.hall) ? view.hall : []
  const hallYears = Array.from(new Set(hall.map((item) => item.month.slice(0, 4))))
  const hallYear = hallYearPick && hallYears.includes(hallYearPick)
    ? hallYearPick
    : hallYears[hallYears.length - 1] ?? ''
  const hallMonths = hall.filter((item) => item.month.startsWith(`${hallYear}-`))
  // Premio del mes en juego, si Narciso ya lo ha dicho.
  const prize = view?.month ? LEAGUE_PRIZES[view.month] ?? null : null
  const prizeMonth = view?.month ? monthOnlyLabel(view.month, es) : ''
  const inTop = Boolean(me && me.rank !== null && me.rank <= topSize)
  const showOutsideRow = Boolean(me && !inTop)
  const rows = Array.from({ length: topSize }, (_, i) => i + 1)
  const openFacet = help && help !== 'total' ? FACETS.find((facet) => facet.key === help) ?? null : null
  const openHelpTitle = help === 'total' ? 'Total' : openFacet ? (es ? openFacet.es : openFacet.en) : ''
  const openHelpText = help === 'total'
    ? (es ? TOTAL_HELP.es : TOTAL_HELP.en)
    : openFacet
      ? `${es ? openFacet.helpEs : openFacet.helpEn} ${es ? `Pesa un ${openFacet.weight} % del Total.` : `It weighs ${openFacet.weight}% of the Total.`}`
      : ''

  const stats = [
    {
      label: es ? 'Tu puesto' : 'Your rank',
      value: view
        ? view.isAdmin
          ? 'ADMIN'
          : view.excluded
            ? '—'
            : me?.rank
              ? `#${me.rank}`
              : '—'
        : '…',
    },
    {
      label: es ? 'Tu media' : 'Your average',
      value: view && me ? fmt2(me.total, es) : '—',
    },
    {
      label: es ? 'En liga' : 'Active users',
      value: view ? String(view.totalUsers) : '…',
    },
  ]

  return (
    <div className="lined min-h-screen">
      {/* Cabecera */}
      <section className="px-4 sm:px-6 pt-10 pb-10 sm:pt-14 border-b-[5px] border-[var(--ink)]">
        <div className="mx-auto max-w-[1280px]">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_auto] lg:items-end">
            <div>
              <div className="sec-tag bg-[var(--yellow)]">
                {es
                  ? `Liga de usuarios · ${monthName || 'mes en curso'}`
                  : `User league · ${monthName || 'this month'}`}
              </div>
              <h1 className="sec-title sec-title--compact">
                Top
                <br />
                <span className="hl">Users</span>
              </h1>
              <p
                className="mt-4 mb-0 max-w-[650px]"
                style={{ fontFamily: "'Special Elite', monospace", fontSize: 'clamp(15px, 2vw, 18px)', lineHeight: 1.6 }}
              >
                {view?.seesLeagueData
                  ? es
                    ? view.isAdmin
                      ? 'Siete baremos de 0 a 10 sobre el mes en curso y una media ponderada. La clasificación se cierra cada mes y el día 1 empieza de cero. Como administrador ves el nombre y las notas del Top 15. El botón i de cada columna dice qué mide y cuánto pesa.'
                      : 'Siete baremos de 0 a 10 sobre el mes en curso y una media ponderada. La clasificación se cierra cada mes y el día 1 empieza de cero. Como colaborador ves el nombre y las notas del Top 15. El botón i de cada columna dice qué mide y cuánto pesa.'
                    : view.isAdmin
                      ? 'Seven scores from 0 to 10 over the current month and a weighted average. The league closes every month and starts from zero on the 1st. As an admin you see the name and scores of the Top 15. The i button on each column says what it measures and how much it weighs.'
                      : 'Seven scores from 0 to 10 over the current month and a weighted average. The league closes every month and starts from zero on the 1st. As a collaborator you see the name and scores of the Top 15. The i button on each column says what it measures and how much it weighs.'
                  : es
                    ? 'Siete baremos de 0 a 10 sobre el mes en curso y una media ponderada. La clasificación se cierra cada mes y quien acaba primero es el ganador del mes y se lleva premio. Tus notas solo las ves tú; de los demás se ve el nombre y nada más. El botón i de cada columna dice qué mide y cuánto pesa.'
                    : 'Seven scores from 0 to 10 over the current month and a weighted average. The league closes every month and whoever finishes first is the winner of the month and gets a prize. Only you see your scores; for everyone else you see the name and nothing more. The i button on each column says what it measures and how much it weighs.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href="#como-subir"
                  className="inline-block border-[3px] border-[var(--ink)] bg-[var(--paper)] px-4 py-2 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--paper)]"
                  style={{ ...DISPLAY, fontSize: '11px' }}
                >
                  {es ? 'Cómo ganar puntos ↓' : 'How to earn points ↓'}
                </a>
                <a
                  href="#premios"
                  className="inline-block border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-4 py-2 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--yellow)]"
                  style={{ ...DISPLAY, fontSize: '11px' }}
                >
                  {es ? 'Qué consigo con mis puntos ↓' : 'What do my points get me ↓'}
                </a>
              </div>
              {/* Solo admin (30 dic 2026): pedir a la fábrica el reel «así va Top Users» y bajar el vídeo y su portada. */}
              <div className="mt-3">
                <ShareButtons url={`/${lang}/topusers`} title="Top Users | Optimal Breaks" lang={lang} factorySlug="topusers" factoryOnly />
              </div>
            </div>

            <dl className="m-0 grid grid-cols-3 border-[3px] border-[var(--ink)] bg-[var(--paper)] shadow-[6px_6px_0_var(--ink)] self-start lg:self-end">
              {stats.map((stat, idx) => (
                <div
                  key={stat.label}
                  className={`px-3 sm:px-5 py-2.5 text-center ${idx > 0 ? 'border-l-[3px] border-[var(--ink)]' : ''}`}
                >
                  <dt style={HEAD}>{stat.label}</dt>
                  <dd className="m-0 mt-1" style={{ ...DISPLAY, fontSize: 'clamp(18px, 2.5vw, 24px)', lineHeight: 1.1 }}>
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Contenido */}
      <section className="px-3 sm:px-6 py-8 sm:py-12">
        <div className="mx-auto max-w-[1280px]">
          {/* Registro de ganadores: un marco por mes, por años */}
          {hallMonths.length > 0 && (
            <div className="mb-8 border-4 border-[var(--ink)] bg-[var(--paper)] shadow-[6px_6px_0_var(--ink)]">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--ink)] px-4 py-2.5 text-[var(--paper)]">
                <h2 className="m-0" style={{ ...HEAD, color: 'var(--yellow)' }}>
                  {es ? 'Ganador del mes' : 'Winner of the month'}
                </h2>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={es ? 'Año' : 'Year'}>
                  {hallYears.map((year) => (
                    <button
                      key={year}
                      type="button"
                      onClick={() => setHallYearPick(year)}
                      aria-pressed={year === hallYear}
                      className={`border-2 border-[var(--paper)] px-2.5 py-0.5 ${
                        year === hallYear ? 'bg-[var(--yellow)] text-[var(--ink)]' : 'bg-transparent text-[var(--paper)]'
                      }`}
                      style={{ ...MONO, fontWeight: 700, fontSize: '12px', letterSpacing: '1px' }}
                    >
                      {year}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col lg:flex-row">
              <ul className="m-0 flex min-w-0 flex-1 list-none items-start gap-4 overflow-x-auto p-4">
                {hallMonths.map((item) => {
                  const label = monthOnlyLabel(item.month, es)
                  const monthPrize = LEAGUE_PRIZES[item.month]
                  const caption = item.status === 'named'
                    ? item.name || (es ? 'Ganador anónimo' : 'Anonymous winner')
                    : item.status === 'pending'
                      ? (es ? 'Por anunciar' : 'To be announced')
                      : (es ? 'En juego' : 'In play')
                  return (
                    <li
                      key={item.month}
                      className="w-[132px] shrink-0 border-[3px] border-[var(--ink)] bg-white p-2 pb-2.5 text-center shadow-[4px_4px_0_var(--ink)]"
                    >
                      <WinnerPhoto
                        item={item}
                        prizeCover={monthPrize?.cover}
                        prizeAlt={monthPrize ? (es ? monthPrize.itemEs : monthPrize.itemEn) : ''}
                      />
                      {monthPrize && (
                        <div
                          className="mt-2"
                          style={{ ...MONO, fontWeight: 700, fontSize: '11px', lineHeight: 1.25 }}
                        >
                          {es ? `Premio: ${monthPrize.itemEs}` : `Prize: ${monthPrize.itemEn}`}
                        </div>
                      )}
                      <div className={`${monthPrize ? 'mt-0.5' : 'mt-2'} opacity-75`} style={{ ...HEAD, fontSize: '10px' }}>
                        {label}
                      </div>
                      <div className="mt-1.5 border-t-2 border-dashed border-[var(--ink)] pt-1.5">
                        <div
                          className={`break-words ${item.status === 'named' ? '' : 'opacity-70'}`}
                          style={item.status === 'named'
                            ? { ...DISPLAY, fontSize: '12px', lineHeight: 1.2 }
                            : { ...MONO, fontWeight: 700, fontSize: '12px', lineHeight: 1.2 }}
                        >
                          {caption}
                        </div>
                        {item.status === 'named' && typeof item.total === 'number' && (
                          <div
                            className="mt-1"
                            style={{ ...DISPLAY, fontSize: '14px', lineHeight: 1.1 }}
                          >
                            {fmt2(item.total, es)}
                          </div>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>

              {/* Premio del mes en juego */}
              {prize && (
                <div className="flex shrink-0 gap-3 border-t-[3px] border-[var(--ink)] bg-[var(--yellow)] p-4 lg:w-[460px] lg:border-l-[3px] lg:border-t-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={prize.cover.startsWith('/') ? prize.cover : `/api/og/image-proxy?src=${encodeURIComponent(prize.cover)}`}
                    alt=""
                    loading="lazy"
                    className={`h-24 w-24 shrink-0 border-[3px] border-[var(--ink)] shadow-[4px_4px_0_var(--ink)] sm:h-28 sm:w-28 ${
                      prize.cover.startsWith('/') ? 'bg-white object-contain p-1' : 'bg-[var(--paper-dark)] object-cover'
                    }`}
                  />
                  <div className="min-w-0">
                    <div style={{ ...HEAD, fontSize: '10px', color: 'var(--red)' }}>
                      {es ? `Premio de ${prizeMonth}` : `${prizeMonth} prize`}
                    </div>
                    <h3 className="m-0 mt-1" style={{ ...DISPLAY, fontSize: 'clamp(17px, 2.4vw, 22px)', lineHeight: 1.1 }}>
                      {es ? prize.itemEs : prize.itemEn}
                    </h3>
                    <div className="mt-1" style={{ ...MONO, fontWeight: 700, fontSize: '13px', lineHeight: 1.3 }}>
                      {es ? prize.byEs : prize.byEn}
                    </div>
                    <p className="m-0 mt-2" style={{ ...MONO, fontSize: '13px', lineHeight: 1.45 }}>
                      {es ? prize.blurbEs : prize.blurbEn}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                      {prize.links.map((link) => (
                        <Link
                          key={link.path}
                          href={`/${lang}${link.path}`}
                          className="text-[var(--ink)] underline underline-offset-2 hover:text-[var(--red)]"
                          style={{ ...MONO, fontWeight: 700, fontSize: '12px' }}
                        >
                          {es ? link.es : link.en}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              </div>
            </div>
          )}

          {/* Sin sesión */}
          {!authLoading && !user && (
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-4 border-[var(--ink)] bg-[var(--yellow)] p-4 sm:p-5 shadow-[6px_6px_0_var(--ink)]">
              <div>
                <p className="m-0" style={{ ...DISPLAY, fontSize: '15px', lineHeight: 1.2 }}>
                  {es ? '¿En qué puesto vas tú?' : 'Where do you stand?'}
                </p>
                <p className="mt-1 mb-0" style={{ ...MONO, fontSize: '13px', lineHeight: 1.5 }}>
                  {es
                    ? 'Inicia sesión con tu cuenta para desbloquear tu fila y ver tus siete puntuaciones.'
                    : 'Sign in to unlock your row and see your seven scores.'}
                </p>
              </div>
              <Link
                href={`/${lang}/login?next=${encodeURIComponent(`/${lang}/topusers`)}`}
                className="inline-block shrink-0 border-[3px] border-[var(--ink)] bg-[var(--red)] px-5 py-2.5 text-white no-underline text-center shadow-[4px_4px_0_var(--ink)] hover:bg-[var(--ink)]"
                style={{ ...DISPLAY, fontSize: '12px' }}
              >
                {es ? 'Entrar / Registrarme →' : 'Sign in / Sign up →'}
              </Link>
            </div>
          )}

          {/* Aviso admin */}
          {view?.isAdmin && (
            <div className="mb-6 border-[3px] border-[var(--ink)] bg-[var(--paper-dark)] px-4 py-3" style={{ ...MONO, fontSize: '13px' }}>
              {es
                ? 'Tu cuenta es de administración (Optimal Breaks) y no entra en la clasificación. Ves el nombre y las notas del Top 15. El resto de cuentas ve los nombres y, en las notas, interrogantes. Una fila con la etiqueta «oculto» sale como usuario anónimo para los demás.'
                : 'Your account is an admin account (Optimal Breaks) and does not compete in the league. You see the name and scores of the Top 15. Everyone else sees the names and question marks for the scores. A row tagged "hidden" shows as an anonymous user to everyone else.'}
            </div>
          )}

          {view?.seesLeagueData && !view.isAdmin && (
            <div className="mb-6 border-[3px] border-[var(--ink)] bg-[var(--paper-dark)] px-4 py-3" style={{ ...MONO, fontSize: '13px' }}>
              {es
                ? 'Tu cuenta es de colaborador y no entra en la clasificación. Ves el nombre y las notas del Top 15, igual que la administración. El resto de cuentas ve los nombres y, en las notas, interrogantes. Una fila con la etiqueta «oculto» sale como usuario anónimo para los demás.'
                : 'Your account is a collaborator account and does not compete in the league. You see the name and scores of the Top 15, the same as the admin. Everyone else sees the names and question marks for the scores. A row tagged "hidden" shows as an anonymous user to everyone else.'}
            </div>
          )}

          {view?.excluded && !view.seesLeagueData && (
            <div className="mb-6 border-[3px] border-[var(--ink)] bg-[var(--paper-dark)] px-4 py-3" style={{ ...MONO, fontSize: '13px' }}>
              {es
                ? 'Tu cuenta no entra en esta clasificación. Puedes ver la tabla; las notas de los demás siguen ocultas.'
                : 'Your account does not compete in this league. You can still see the table; everyone else’s scores stay hidden.'}
            </div>
          )}

          {/* Tarjeta resumen de tus 7 notas (muy cómoda en móvil) */}
          {me && (
            <div className="mb-6 border-4 border-[var(--ink)] bg-[var(--paper)] shadow-[6px_6px_0_var(--ink)]">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--ink)] text-[var(--paper)] px-4 py-2.5">
                <span style={{ ...HEAD, color: 'var(--yellow)' }}>
                  {es
                    ? `Tu ficha · ${monthName || 'este mes'}`
                    : `Your scorecard · ${monthName || 'this month'}`}
                </span>
                <span style={{ ...HEAD }}>
                  {me.rank
                    ? es
                      ? `Puesto #${me.rank} de ${view?.totalUsers ?? '—'}`
                      : `Rank #${me.rank} of ${view?.totalUsers ?? '—'}`
                    : es
                      ? 'Sin actividad este mes'
                      : 'No activity this month'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8">
                {FACETS.map((f) => (
                  <div
                    key={f.key}
                    className="border-t-[2px] border-r-[2px] border-[var(--ink)] px-3 py-2.5 text-center bg-white"
                  >
                    <div className="opacity-75" style={{ ...HEAD, fontSize: '10px' }}>
                      {es ? f.es : f.en}
                    </div>
                    <div className="opacity-60" style={{ ...MONO, fontSize: '10px' }}>
                      {f.weight} %
                    </div>
                    <div className="mt-1" style={{ ...DISPLAY, fontSize: '18px', lineHeight: 1.1 }}>
                      {fmt1(me.scores[f.key], es)}
                    </div>
                  </div>
                ))}
                <div className="border-t-[2px] border-[var(--ink)] px-3 py-2.5 text-center bg-[var(--acid)]">
                  <div style={{ ...HEAD, fontSize: '10px' }}>Total</div>
                  <div className="mt-1" style={{ ...DISPLAY, fontSize: '20px', lineHeight: 1.1 }}>
                    {fmt2(me.total, es)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="mb-6 border-[3px] border-[var(--ink)] bg-[var(--red)] p-3 text-white" style={{ ...MONO, fontSize: '13px' }}>
              {es ? 'No se pudo cargar la clasificación ahora mismo. Prueba en unos segundos.' : 'Could not load the standings right now. Try again in a moment.'}
            </p>
          )}

          {openHelpText && (
            <p
              role="note"
              className="mb-4 border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-4 py-3"
              style={{ ...MONO, fontSize: '14px', lineHeight: 1.5 }}
            >
              <span style={{ fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}>
                {openHelpTitle}
                {' · '}
              </span>
              {openHelpText}
            </p>
          )}

          {/* Tabla estilo concurso */}
          <div className="overflow-x-auto border-4 border-[var(--ink)] bg-[var(--paper)] shadow-[8px_8px_0_var(--ink)]">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="bg-[var(--ink)] text-[var(--paper)]">
                  <th className="py-3 pl-3 pr-2 w-14 text-center" style={HEAD}>
                    {es ? 'Pos' : 'Pos'}
                  </th>
                  <th className="py-3 px-3 min-w-[180px]" style={HEAD}>
                    {es ? 'Usuario' : 'User'}
                  </th>
                  {FACETS.map((f) => (
                    <th key={f.key} className="py-3 px-2 text-center whitespace-nowrap" style={HEAD}>
                      <span className="inline-flex flex-col items-center justify-center gap-0.5">
                        <span className="inline-flex items-center justify-center gap-1">
                          {es ? f.es : f.en}
                          <ColumnInfo
                            open={help === f.key}
                            label={es ? `Qué mide ${f.es}` : `What ${f.en} measures`}
                            onClick={() => setHelp((current) => (current === f.key ? null : f.key))}
                          />
                        </span>
                        <span className="opacity-70" style={{ ...MONO, fontSize: '9px', letterSpacing: '0.4px' }}>
                          {f.weight} %
                        </span>
                      </span>
                    </th>
                  ))}
                  <th
                    className="py-3 px-3 text-center border-l-[3px] border-[var(--paper)] bg-[var(--ink)] text-[var(--yellow)] whitespace-nowrap"
                    style={HEAD}
                  >
                    <span className="inline-flex items-center justify-center gap-1">
                      Total
                      <ColumnInfo
                        open={help === 'total'}
                        label={es ? 'Qué es el total' : 'What the total is'}
                        onClick={() => setHelp((current) => (current === 'total' ? null : 'total'))}
                      />
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading && !view ? (
                  Array.from({ length: 8 }, (_, idx) => (
                    <tr key={idx} className="border-t-[2px] border-[var(--ink)] bg-white">
                      <td colSpan={10} className="py-3.5 px-4 opacity-50" style={{ ...MONO, fontSize: '12px' }}>
                        {es ? 'Cargando clasificación…' : 'Loading standings…'}
                      </td>
                    </tr>
                  ))
                ) : rows.length === 0 ? (
                  <tr className="border-t-[2px] border-[var(--ink)] bg-white">
                    <td colSpan={10} className="py-6 px-4 text-center" style={{ ...MONO, fontSize: '13px' }}>
                      {es ? 'Todavía no hay usuarios activos este mes. La clasificación acaba de empezar.' : 'No active users this month yet. The league has just started.'}
                    </td>
                  </tr>
                ) : (
                  <>
                    {rows.map((pos) => {
                      const row = rowAt(pos)
                      const isMe = Boolean(me && me.rank === pos)
                      const isLeader = pos === 1
                      const rowBg = isMe
                        ? 'bg-[var(--yellow)]'
                        : isLeader
                          ? 'bg-[#fffbe0]'
                          : pos % 2 === 0
                            ? 'bg-[var(--paper)]'
                            : 'bg-white'

                      return (
                        <tr key={pos} className={`border-t-[2px] border-[var(--ink)] ${rowBg}`}>
                          <td className="py-3 pl-3 pr-2 text-center">
                            <span
                              className={`inline-flex h-8 w-8 items-center justify-center border-[3px] border-[var(--ink)] text-[14px] ${
                                isMe
                                  ? 'bg-[var(--ink)] text-[var(--yellow)]'
                                  : isLeader
                                    ? 'bg-[var(--yellow)] text-[var(--ink)]'
                                    : 'bg-white text-[var(--ink)]'
                              }`}
                              style={DISPLAY}
                              aria-label={es ? `Posición ${pos}` : `Position ${pos}`}
                            >
                              {pos}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            {seesLeagueData ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <span style={{ ...DISPLAY, fontSize: '13px' }}>
                                  {row?.name || (es ? 'Sin nombre' : 'No name')}
                                </span>
                                {row?.hidden && (
                                  <span
                                    className="inline-block border-2 border-[var(--ink)] px-1.5 py-0.5 opacity-70"
                                    style={{ ...MONO, fontWeight: 700, fontSize: '10px', letterSpacing: '1px', textTransform: 'uppercase' }}
                                  >
                                    {es ? 'oculto' : 'hidden'}
                                  </span>
                                )}
                              </div>
                            ) : isMe ? (
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-block border-2 border-[var(--ink)] bg-[var(--ink)] px-2 py-0.5 text-[var(--yellow)]"
                                  style={{ ...MONO, fontWeight: 700, fontSize: '11px', letterSpacing: '1.5px' }}
                                >
                                  {es ? 'TÚ' : 'YOU'}
                                </span>
                                <span style={{ ...DISPLAY, fontSize: '13px' }}>
                                  {es ? 'Tu cuenta' : 'Your account'}
                                </span>
                              </div>
                            ) : row?.name ? (
                              <span style={{ ...DISPLAY, fontSize: '13px' }}>{row.name}</span>
                            ) : (
                              <span className="opacity-70" style={{ ...MONO, fontWeight: 700, fontSize: '13px' }}>
                                {es ? `Usuario anónimo #${pos}` : `Anonymous user #${pos}`}
                              </span>
                            )}
                          </td>
                          {FACETS.map((f) => {
                            const shown = seesLeagueData && row?.scores
                              ? fmt1(row.scores[f.key], es)
                              : isMe && me
                                ? fmt1(me.scores[f.key], es)
                                : null
                            return (
                              <td
                                key={f.key}
                                className="py-3 px-2 text-center"
                                style={{ ...DISPLAY, fontSize: shown ? '15px' : '14px' }}
                              >
                                {shown ?? <span className="opacity-45" aria-label={es ? 'Oculto' : 'Hidden'}>?</span>}
                              </td>
                            )
                          })}
                          <td
                            className={`py-3 px-3 text-center border-l-[3px] border-[var(--ink)] ${
                              isMe ? 'bg-[var(--acid)] text-[var(--ink)]' : ''
                            }`}
                            style={{ ...DISPLAY, fontSize: isMe || seesLeagueData ? '17px' : '15px' }}
                          >
                            {seesLeagueData
                              ? fmt2(row?.total ?? 0, es)
                              : isMe && me
                                ? fmt2(me.total, es)
                                : <span className="opacity-45" aria-label={es ? 'Oculto' : 'Hidden'}>?</span>}
                          </td>
                        </tr>
                      )
                    })}

                    {showOutsideRow && me && (
                      <>
                        <tr className="border-t-[3px] border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]">
                          <td colSpan={10} className="py-1.5 px-4 text-center" style={{ ...HEAD, fontSize: '10px', color: 'var(--yellow)' }}>
                            {me.rank
                              ? es
                                ? `• • •   Tu posición actual fuera del Top ${topSize}   • • •`
                                : `• • •   Your current rank outside the Top ${topSize}   • • •`
                              : es
                                ? '• • •   Aún sin actividad este mes   • • •'
                                : '• • •   No activity this month yet   • • •'}
                          </td>
                        </tr>
                        <tr className="border-t-[2px] border-[var(--ink)] bg-[var(--yellow)]">
                          <td className="py-3.5 pl-3 pr-2 text-center">
                            <span
                              className={`inline-flex h-8 min-w-8 px-1 items-center justify-center border-[3px] border-[var(--ink)] bg-[var(--ink)] text-[var(--yellow)] ${
                                (me.rank ?? 0) >= 100 ? 'text-[11px]' : 'text-[14px]'
                              }`}
                              style={DISPLAY}
                            >
                              {me.rank ?? '—'}
                            </span>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-block border-2 border-[var(--ink)] bg-[var(--ink)] px-2 py-0.5 text-[var(--yellow)]"
                                style={{ ...MONO, fontWeight: 700, fontSize: '11px', letterSpacing: '1.5px' }}
                              >
                                {es ? 'TÚ' : 'YOU'}
                              </span>
                              <span style={{ ...DISPLAY, fontSize: '13px' }}>
                                {es ? 'Tu cuenta' : 'Your account'}
                              </span>
                            </div>
                          </td>
                          {FACETS.map((f) => (
                            <td key={f.key} className="py-3.5 px-2 text-center" style={{ ...DISPLAY, fontSize: '15px' }}>
                              {fmt1(me.scores[f.key], es)}
                            </td>
                          ))}
                          <td
                            className="py-3.5 px-3 text-center border-l-[3px] border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]"
                            style={{ ...DISPLAY, fontSize: '17px' }}
                          >
                            {fmt2(me.total, es)}
                          </td>
                        </tr>
                      </>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>

          {/* Nota al pie de la tabla */}
          <p className="mt-6 mb-0 max-w-[680px] opacity-75" style={{ ...MONO, fontSize: '12px', lineHeight: 1.55 }}>
            {es
              ? view?.seesLeagueData
                ? view.isAdmin
                  ? 'Vista de administración: ves el nombre y las notas del Top 15. El resto de cuentas ve los nombres y, en las notas, interrogantes. El botón i de cada columna dice qué mide y cuánto pesa, sin la fórmula exacta.'
                  : 'Vista de colaborador: ves el nombre y las notas del Top 15. El resto de cuentas ve los nombres y, en las notas, interrogantes. El botón i de cada columna dice qué mide y cuánto pesa, sin la fórmula exacta.'
                : 'La tabla cuenta la actividad del mes en curso. De los demás se ve el nombre de perfil, si tienen la lista pública activada, y nunca sus notas. El botón i de cada columna dice qué mide y cuánto pesa, sin la fórmula exacta.'
              : view?.seesLeagueData
                ? view.isAdmin
                  ? 'Admin view: you see the name and scores of the Top 15. Everyone else sees the names and question marks for the scores. The i button on each column says what it measures and how much it weighs, without the exact formula.'
                  : 'Collaborator view: you see the name and scores of the Top 15. Everyone else sees the names and question marks for the scores. The i button on each column says what it measures and how much it weighs, without the exact formula.'
                : 'The table counts activity in the current month. For other users you see the profile name, if their public list is on, and never their scores. The i button on each column says what it measures and how much it weighs, without the exact formula.'}
          </p>

          {/* Qué consigo con mis puntos: cierre mensual y premios */}
          <div id="premios" className="mt-12 sm:mt-16 scroll-mt-28">
            <div className="sec-tag bg-[var(--yellow)]">
              {es ? 'Premios' : 'Prizes'}
            </div>
            <h2 className="m-0 mt-3" style={{ ...DISPLAY, fontSize: 'clamp(22px, 4vw, 36px)', lineHeight: 1.1 }}>
              {es ? '¿Qué consigo con mis puntos?' : 'What do my points get me?'}
            </h2>
            <p
              className="mt-4 mb-0 max-w-[760px]"
              style={{ fontFamily: "'Special Elite', monospace", fontSize: 'clamp(15px, 2vw, 17px)', lineHeight: 1.6 }}
            >
              {es
                ? 'Esta clasificación se cierra cada mes. Quien acaba el mes en el primer puesto es el ganador del mes y se lleva un premio.'
                : 'This league closes every month. Whoever ends the month in first place is the winner of the month and gets a prize.'}
            </p>

            <ol className="m-0 mt-6 grid list-none gap-4 p-0 md:grid-cols-3">
              <li className="flex flex-col border-[3px] border-[var(--ink)] bg-white shadow-[5px_5px_0_var(--ink)]">
                <h3 className="m-0 border-b-[3px] border-[var(--ink)] bg-[var(--ink)] px-3 py-2 text-[var(--paper)]" style={{ ...DISPLAY, fontSize: '14px', lineHeight: 1.2 }}>
                  {es ? 'Se cierra cada mes' : 'It closes every month'}
                </h3>
                <p className="m-0 px-3 py-3" style={{ ...MONO, fontSize: '13px', lineHeight: 1.5 }}>
                  {monthName && closeDay
                    ? es
                      ? `La clasificación de ${monthName} se cierra el ${closeDay} a medianoche, hora de Madrid. ${daysLeft === 1 ? 'Hoy es el último día.' : `Quedan ${daysLeft} días.`} La tabla se guarda tal como queda esa noche.`
                      : `The ${monthName} league closes on ${closeDay} at midnight, Madrid time. ${daysLeft === 1 ? 'Today is the last day.' : `${daysLeft} days left.`} The table is saved as it stands that night.`
                    : es
                      ? 'La clasificación se cierra el último día de cada mes a medianoche, hora de Madrid. La tabla se guarda tal como queda esa noche.'
                      : 'The league closes on the last day of each month at midnight, Madrid time. The table is saved as it stands that night.'}
                </p>
              </li>
              <li className="flex flex-col border-[3px] border-[var(--ink)] bg-[var(--yellow)] shadow-[5px_5px_0_var(--ink)]">
                <h3 className="m-0 border-b-[3px] border-[var(--ink)] bg-[var(--ink)] px-3 py-2 text-[var(--yellow)]" style={{ ...DISPLAY, fontSize: '14px', lineHeight: 1.2 }}>
                  {es ? 'Un ganador cada mes' : 'One winner every month'}
                </h3>
                <p className="m-0 px-3 py-3" style={{ ...MONO, fontWeight: 700, fontSize: '13px', lineHeight: 1.5 }}>
                  {es
                    ? 'Gana el primer puesto. El premio puede ser entradas, camisetas, un CD, un vinilo o una foto. Antes de anunciarlo revisamos la tabla cerrada; después su nombre y su foto salen arriba, en «Ganador del mes».'
                    : 'First place wins. The prize can be tickets, T-shirts, a CD, a vinyl record or a photo. We review the closed table before announcing it; then the name and photo go up top, under "Winner of the month".'}
                  {prize && (
                    <>
                      {' '}
                      {es
                        ? `Premio de ${prizeMonth}: ${prize.lineEs}.`
                        : `${prizeMonth} prize: ${prize.lineEn}.`}
                    </>
                  )}
                </p>
              </li>
              <li className="flex flex-col border-[3px] border-[var(--ink)] bg-white shadow-[5px_5px_0_var(--ink)]">
                <h3 className="m-0 border-b-[3px] border-[var(--ink)] bg-[var(--ink)] px-3 py-2 text-[var(--paper)]" style={{ ...DISPLAY, fontSize: '14px', lineHeight: 1.2 }}>
                  {es ? 'El día 1, de cero' : 'From zero on the 1st'}
                </h3>
                <p className="m-0 px-3 py-3" style={{ ...MONO, fontSize: '13px', lineHeight: 1.5 }}>
                  {es
                    ? 'Al cerrar, los puntos se ponen a cero y empieza la clasificación del mes siguiente. Hay un ganador los doce meses del año. Empezamos en diciembre de 2026.'
                    : 'When it closes, points go back to zero and the next month’s league begins. There is a winner all twelve months of the year. We start in December 2026.'}
                </p>
              </li>
            </ol>

            {LEAGUE_UPCOMING_PRIZES.length > 0 && (
              <div id="proximos-premios" className="mt-10 scroll-mt-28">
                <h3 className="m-0" style={{ ...DISPLAY, fontSize: 'clamp(18px, 3vw, 26px)', lineHeight: 1.15 }}>
                  {es ? 'Próximos premios' : 'Upcoming prizes'}
                </h3>
                <p
                  className="mt-3 mb-0 max-w-[760px]"
                  style={{ fontFamily: "'Special Elite', monospace", fontSize: 'clamp(15px, 2vw, 17px)', lineHeight: 1.6 }}
                >
                  {es
                    ? 'Los premios que vienen. El que ya tiene mes lo dice en su etiqueta; el resto se elige al cerrar la clasificación.'
                    : 'The prizes to come. The one that already has a month says so on its label; the rest are picked when the league closes.'}
                </p>
                <ul className="m-0 mt-6 grid list-none gap-4 p-0 md:grid-cols-2">
                  {LEAGUE_UPCOMING_PRIZES.filter((item) => item.image !== prize?.cover).map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col border-[3px] border-[var(--ink)] bg-white shadow-[5px_5px_0_var(--ink)] sm:flex-row"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.image}
                        alt={es ? item.imageAltEs : item.imageAltEn}
                        loading="lazy"
                        className={`h-48 w-full shrink-0 border-b-[3px] border-[var(--ink)] sm:h-auto sm:w-[180px] sm:border-b-0 sm:border-r-[3px] ${
                          item.imageFit === 'contain' ? 'bg-white object-contain p-3' : 'bg-[var(--paper-dark)] object-cover'
                        }`}
                      />
                      <div className="flex min-w-0 flex-1 flex-col px-3 py-3 sm:px-4">
                        <div style={{ ...HEAD, fontSize: '10px', color: 'var(--red)' }}>
                          {es ? item.kickerEs : item.kickerEn}
                        </div>
                        <h4 className="m-0 mt-1" style={{ ...DISPLAY, fontSize: 'clamp(16px, 2.2vw, 20px)', lineHeight: 1.15 }}>
                          {es ? item.titleEs : item.titleEn}
                        </h4>
                        <div className="mt-1" style={{ ...MONO, fontWeight: 700, fontSize: '13px', lineHeight: 1.3 }}>
                          {es ? item.byEs : item.byEn}
                        </div>
                        <p className="m-0 mt-2" style={{ ...MONO, fontSize: '13px', lineHeight: 1.45 }}>
                          {es ? item.blurbEs : item.blurbEn}
                        </p>
                        {(es ? item.noteEs : item.noteEn) && (
                          <p className="m-0 mt-2" style={{ ...MONO, fontWeight: 700, fontSize: '13px', lineHeight: 1.45 }}>
                            {es ? item.noteEs : item.noteEn}
                          </p>
                        )}
                        <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-3">
                          {item.links.map((link) =>
                            link.external ? (
                              <a
                                key={link.href}
                                href={link.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[var(--ink)] underline underline-offset-2 hover:text-[var(--red)]"
                                style={{ ...MONO, fontWeight: 700, fontSize: '12px' }}
                              >
                                {es ? link.es : link.en}
                              </a>
                            ) : (
                              <Link
                                key={link.href}
                                href={`/${lang}${link.href}`}
                                className="text-[var(--ink)] underline underline-offset-2 hover:text-[var(--red)]"
                                style={{ ...MONO, fontWeight: 700, fontSize: '12px' }}
                              >
                                {es ? link.es : link.en}
                              </Link>
                            ),
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Cómo ganar puntos: qué mide cada columna y cómo sumar en ella */}
          <div id="como-subir" className="mt-12 sm:mt-16 scroll-mt-28">
            <div className="sec-tag bg-[var(--yellow)]">
              {es ? 'Cómo ganar puntos' : 'How to earn points'}
            </div>
            <h2 className="m-0 mt-3" style={{ ...DISPLAY, fontSize: 'clamp(22px, 4vw, 36px)', lineHeight: 1.1 }}>
              {es ? '¿No estás en la lista o quieres subir puestos?' : 'Not on the list, or want to climb?'}
            </h2>
            <p
              className="mt-4 mb-0 max-w-[760px]"
              style={{ fontFamily: "'Special Elite', monospace", fontSize: 'clamp(15px, 2vw, 17px)', lineHeight: 1.6 }}
            >
              {es
                ? 'La liga puntúa siete cosas de 0 a 10 y tu nota final es la media ponderada. Aquí tienes qué mide cada columna, cuánto pesa y qué hacer para sumar en ella.'
                : 'The league scores seven things from 0 to 10 and your final score is the weighted average. Here is what each column measures, how much it weighs and what to do to score in it.'}
            </p>

            <ol className="m-0 mt-6 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
              {FACETS.map((f, idx) => (
                <li
                  key={f.key}
                  className="flex flex-col border-[3px] border-[var(--ink)] bg-white shadow-[5px_5px_0_var(--ink)]"
                >
                  <div className="flex items-center gap-3 border-b-[3px] border-[var(--ink)] bg-[var(--ink)] px-3 py-2 text-[var(--paper)]">
                    <span
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center bg-[var(--yellow)] text-[var(--ink)]"
                      style={{ ...DISPLAY, fontSize: '13px' }}
                      aria-hidden
                    >
                      {idx + 1}
                    </span>
                    <h3 className="m-0 flex-1" style={{ ...DISPLAY, fontSize: '14px', lineHeight: 1.2 }}>
                      {es ? f.es : f.en}
                    </h3>
                    <span className="shrink-0 bg-[var(--yellow)] px-1.5 py-0.5 text-[var(--ink)]" style={{ ...HEAD, fontSize: '10px' }}>
                      {f.weight} %
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col gap-3 px-3 py-3">
                    <div>
                      <div className="opacity-70" style={{ ...HEAD, fontSize: '10px' }}>
                        {es ? 'Qué mide' : 'What it measures'}
                      </div>
                      <p className="m-0 mt-1" style={{ ...MONO, fontSize: '13px', lineHeight: 1.5 }}>
                        {es ? f.helpEs : f.helpEn}
                      </p>
                    </div>
                    <div className="mt-auto border-t-[2px] border-dashed border-[var(--ink)] pt-3">
                      <div style={{ ...HEAD, fontSize: '10px', color: 'var(--red)' }}>
                        {es ? 'Cómo sumar' : 'How to score'}
                      </div>
                      <p className="m-0 mt-1" style={{ ...MONO, fontWeight: 700, fontSize: '13px', lineHeight: 1.5 }}>
                        {es ? f.tipEs : f.tipEn}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
              <li className="flex flex-col border-[3px] border-[var(--ink)] bg-[var(--acid)] shadow-[5px_5px_0_var(--ink)]">
                <div className="flex items-center gap-3 border-b-[3px] border-[var(--ink)] bg-[var(--ink)] px-3 py-2 text-[var(--yellow)]">
                  <span
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center bg-[var(--yellow)] text-[var(--ink)]"
                    style={{ ...DISPLAY, fontSize: '13px' }}
                    aria-hidden
                  >
                    =
                  </span>
                  <h3 className="m-0" style={{ ...DISPLAY, fontSize: '14px', lineHeight: 1.2 }}>
                    Total
                  </h3>
                </div>
                <div className="flex flex-1 flex-col gap-3 px-3 py-3">
                  <div>
                    <div className="opacity-70" style={{ ...HEAD, fontSize: '10px' }}>
                      {es ? 'Qué es' : 'What it is'}
                    </div>
                    <p className="m-0 mt-1" style={{ ...MONO, fontSize: '13px', lineHeight: 1.5 }}>
                      {es ? TOTAL_HELP.es : TOTAL_HELP.en}
                    </p>
                  </div>
                  <div className="mt-auto border-t-[2px] border-dashed border-[var(--ink)] pt-3">
                    <div style={{ ...HEAD, fontSize: '10px' }}>
                      {es ? 'Cómo subirlo' : 'How to raise it'}
                    </div>
                    <p className="m-0 mt-1" style={{ ...MONO, fontWeight: 700, fontSize: '13px', lineHeight: 1.5 }}>
                      {es
                        ? 'Sube sobre todo Votos y Fidelidad: son las que más pesan. Tiempo y Compartir también cuentan. Haz un poco de todo.'
                        : 'Raise Votes and Loyalty first: they weigh the most. Time and Sharing also count. Do a bit of everything.'}
                    </p>
                  </div>
                </div>
              </li>
            </ol>

            <div className="mt-6 border-[3px] border-[var(--ink)] bg-[var(--paper)] px-4 py-4 sm:px-5 shadow-[5px_5px_0_var(--ink)]">
              <h3 className="m-0" style={{ ...DISPLAY, fontSize: '14px', lineHeight: 1.2 }}>
                {es ? 'Ten en cuenta' : 'Keep in mind'}
              </h3>
              <ul className="m-0 mt-3 grid list-none gap-2 p-0 md:grid-cols-2">
                {notes.map((note) => (
                  <li key={note.en} className="flex gap-2" style={{ ...MONO, fontSize: '13px', lineHeight: 1.5 }}>
                    <span aria-hidden style={{ fontWeight: 700 }}>→</span>
                    <span>{es ? note.es : note.en}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              <Link
                href={`/${lang}/charts`}
                className="inline-block border-[3px] border-[var(--ink)] bg-[var(--yellow)] px-4 py-2 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--yellow)]"
                style={{ ...DISPLAY, fontSize: '11px' }}
              >
                {es ? 'Escuchar novedades →' : 'Listen to releases →'}
              </Link>
              <Link
                href={`/${lang}/votatus20`}
                className="inline-block border-[3px] border-[var(--ink)] bg-[var(--paper)] px-4 py-2 text-[var(--ink)] no-underline shadow-[3px_3px_0_var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--paper)]"
                style={{ ...DISPLAY, fontSize: '11px' }}
              >
                {es ? 'Votar temas →' : 'Vote tracks →'}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

function prizeCoverSrc(cover: string): string {
  return cover.startsWith('/') ? cover : `/api/og/image-proxy?src=${encodeURIComponent(cover)}`
}

/** El cuadrado del marco: la foto del premio si ese mes la tiene; si no, el avatar, la inicial o «?». */
function WinnerPhoto({
  item,
  prizeCover,
  prizeAlt,
}: {
  item: LeagueHallMonth
  prizeCover?: string
  prizeAlt: string
}) {
  const [failed, setFailed] = useState(false)
  const named = item.status === 'named'
  const initial = (item.name || '').trim().charAt(0).toUpperCase()
  const showPrize = Boolean(prizeCover) && !failed
  const showAvatar = named && Boolean(item.avatarUrl) && !failed && !showPrize
  const localPrize = Boolean(prizeCover?.startsWith('/'))
  return (
    <div
      className={`flex aspect-square w-full items-center justify-center overflow-hidden border-[3px] border-[var(--ink)] ${
        showPrize ? (localPrize ? 'bg-white' : 'bg-[var(--paper-dark)]') : named ? 'bg-[var(--yellow)] text-[var(--ink)]' : 'bg-[var(--paper-dark)] text-[var(--ink)]'
      }`}
      style={{ ...DISPLAY, fontSize: '40px', lineHeight: 1 }}
    >
      {showPrize && prizeCover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={prizeCoverSrc(prizeCover)}
          alt={prizeAlt}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`h-full w-full ${localPrize ? 'object-contain p-1' : 'object-cover'}`}
        />
      ) : showAvatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.avatarUrl}
          alt={item.name || ''}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden className={named ? '' : 'opacity-40'}>
          {named ? initial || '★' : '?'}
        </span>
      )}
    </div>
  )
}

function ColumnInfo({ open, label, onClick }: { open: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={label}
      title={label}
      className={`inline-flex h-4 w-4 items-center justify-center border border-current text-[10px] leading-none ${
        open ? 'bg-[var(--yellow)] text-[var(--ink)]' : 'bg-transparent'
      }`}
      style={{ fontFamily: "'Courier Prime', monospace", fontWeight: 700 }}
    >
      i
    </button>
  )
}
