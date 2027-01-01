// ============================================
// OPTIMAL BREAKS — Liga de usuarios: recogida de datos y clasificación (22 dic 2026)
// ----------------------------------------------
// Tres datos que no existían y que la liga necesita (docs/VOTOS_GAMIFICACION.md):
// qué días entra la cuenta, cuánto tiempo escucha y qué comparte. Migración 123.
// Más abajo, el cálculo de Top Users y su cierre mensual (migración 124).
// Solo servidor (service role). Ninguna función lanza: si falla, se pierde el
// apunte y la petición que la llamó sigue igual.
// ============================================

import { selectByIds, type createServiceSupabase } from '@/lib/supabase-admin'
import { fetchAllPages, fetchAllPagesByCursor } from '@/lib/supabase-paginate'
import { fallbackTrackCanonicalKey, normalizeTrackCanonicalUrl } from '@/lib/track-canonical-key'
import type { ChartTrackSource } from '@/types/database'

type Svc = ReturnType<typeof createServiceSupabase>

const madridDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' })
/** Día de Madrid, `YYYY-MM-DD`. */
export const madridDayKey = (at: string | number | Date = Date.now()) => madridDay.format(new Date(at))

/** Segundos que acepta un envío del navegador (manda cada ~60 s). */
export const LISTEN_SECONDS_PER_PING = 120
export const SHARE_KINDS = ['link', 'social', 'story', 'reel', 'facebook'] as const
export type ShareKind = (typeof SHARE_KINDS)[number]

/** Cuentas ya apuntadas hoy por esta lambda: evita un upsert por cada carga. */
const seenToday = new Set<string>()

/** Apunta que la cuenta ha entrado hoy (una fila por cuenta y día). */
export async function markUserActiveDay(svc: Svc, userId: string): Promise<void> {
  try {
    const day = madridDayKey()
    const k = `${userId}|${day}`
    if (seenToday.has(k)) return
    const { error } = await svc
      .from('user_active_days')
      .upsert({ user_id: userId, day }, { onConflict: 'user_id,day', ignoreDuplicates: true })
    if (error) return
    if (seenToday.size > 5000) seenToday.clear()
    seenToday.add(k)
  } catch { /* no-op */ }
}

/** Suma segundos escuchados al día de hoy. Los topes los pone la función de la BD. */
export async function addUserListenSeconds(svc: Svc, userId: string, seconds: number): Promise<void> {
  try {
    const s = Math.floor(seconds)
    if (!Number.isFinite(s) || s < 1) return
    await svc.rpc('add_user_listen_seconds', {
      p_user: userId,
      p_day: madridDayKey(),
      p_seconds: Math.min(s, LISTEN_SECONDS_PER_PING),
    })
  } catch { /* no-op */ }
}

/** Apunta un compartir. Repetir el mismo destino el mismo día no añade fila. */
export async function logUserShare(svc: Svc, userId: string, kind: ShareKind, target: string): Promise<void> {
  try {
    const t = target.trim().slice(0, 300)
    if (!t) return
    await svc
      .from('share_events')
      .upsert({ user_id: userId, day: madridDayKey(), kind, target: t }, { onConflict: 'user_id,day,kind,target', ignoreDuplicates: true })
  } catch { /* no-op */ }
}

// ─── Cálculo de la clasificación Top Users (22 dic 2026) ────────────────────
// 7 columnas de 0 a 10 sobre el mes natural de Madrid. El Total es la media
// ponderada (27 dic 2026): Votos 25 %, Fidelidad 20 %, Tiempo 15 %,
// Compartir 15 %, Escucha 10 %, Al día 10 %, Criterio 5 %.
// Todas llevan tope diario para que un volcado o una cola dejada toda la noche
// no gane. Las cuentas admin (Optimal Breaks) no entran.
// Cierre mensual (22 dic 2026): el día 1 todo el mundo vuelve a cero, porque el
// mes nuevo solo lee sus días. La tabla final del mes que acaba se guarda en
// `user_league_results` (migración 124) la primera vez que alguien pide la
// clasificación tras el cambio de mes. Es lo que vale para los premios del mes.
// Fuera de la liga: admin, colaboradores (`profiles.role`) y artistas con
// ficha reclamada (`artists.claimed_by`). El fichaje editorial sí compite.
// Al cliente van su fila y los nombres del Top 15 de quien tiene la lista
// pública en su perfil (`profiles.is_tracks_public`); quien la tiene apagada
// sale sin nombre. Las notas de los demás las reciben la cuenta admin y
// los colaboradores (siguen sin competir). Nunca el id ni el correo.

export const LEAGUE_TOP_SIZE = 15
/** Primer mes con clasificación. Los anteriores no se cierran. */
export const LEAGUE_FIRST_MONTH = '2026-12'
const LEAGUE_CACHE_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
/** Una novedad cuenta en «Al día» si salió como mucho estos días antes de escucharla. */
const FRESH_DAYS = 30
/** Criterio mira si el tema se escuchó antes de votarlo hasta estos días antes del mes. */
const TASTE_LOOKBACK_DAYS = 30

/** Un mes de Madrid: `key` = `YYYY-MM`, días en `YYYY-MM-DD`. */
interface LeaguePeriod {
  key: string
  startDay: string
  endDay: string
  days: number
}

function monthPeriod(key: string): LeaguePeriod {
  const [y, m] = key.split('-').map(Number)
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { key, startDay: `${key}-01`, endDay: `${key}-${String(days).padStart(2, '0')}`, days }
}

function previousMonthKey(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

function nextMonthKey(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

/** Suma (o resta) días a un `YYYY-MM-DD`. */
function shiftDay(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10)
}

// Los topes totales están pensados para un mes de 30 días; se ajustan a los
// días del mes (28 a 31) para que llegar a 10 cueste lo mismo todos los meses.
const CAPS = {
  votesPerDay: 5,
  votesMax: 100,
  listensPerDay: 15,
  listensMax: 150,
  listenSecPerDay: 3600,
  listenMinMax: 600,
  tasteMinVotes: 10,
  freshPerDay: 10,
  freshMax: 60,
  sharesPerDay: 2,
  sharesMax: 15,
} as const

export interface LeagueScores {
  fidelity: number
  votes: number
  listens: number
  time: number
  taste: number
  fresh: number
  shares: number
}

/**
 * Una fila del Top 15. `name` va vacío si la cuenta tiene la lista pública
 * apagada (o no tiene nombre). `scores`, `total` y `hidden` solo viajan si
 * quien pide es admin o colaborador.
 */
export interface LeagueRow {
  rank: number
  name: string
  scores?: LeagueScores
  total?: number
  /** Solo admin y colaborador: el resto de cuentas ve esta fila sin nombre. */
  hidden?: boolean
}

/**
 * Un mes en el registro de ganadores. `open` = en juego; `pending` = acabado,
 * ganador por anunciar; `named` = ganador nombrado (`name` vacío = anónimo).
 */
export interface LeagueHallMonth {
  month: string
  status: 'open' | 'pending' | 'named'
  name?: string
  avatarUrl?: string
  /** Total final del mes. Solo si el ganador ya está nombrado. */
  total?: number
}

export interface LeagueView {
  /** Registro de ganadores: del primer mes con liga al mes en juego. */
  hall: LeagueHallMonth[]
  topSize: number
  totalUsers: number
  /** Mes en juego, `YYYY-MM` de Madrid. */
  month: string
  /** Último día que cuenta, `YYYY-MM-DD`. Se cierra esa medianoche de Madrid. */
  closesOn: string
  /** Días que quedan, contando hoy. */
  daysLeft: number
  isAdmin: boolean
  /** Admin o colaborador: ve nombres y notas del Top 15. El colaborador no compite. */
  seesLeagueData: boolean
  /** Admin, colaborador o artista con ficha reclamada: no compite. */
  excluded: boolean
  me: {
    rank: number | null
    scores: LeagueScores
    total: number
  } | null
  /** El Top 15, en orden. Notas solo para admin y colaborador. */
  rows: LeagueRow[]
}

const ZERO_SCORES: LeagueScores = {
  fidelity: 0,
  votes: 0,
  listens: 0,
  time: 0,
  taste: 0,
  fresh: 0,
  shares: 0,
}

type RankedUser = {
  userId: string
  rank: number
  scores: LeagueScores
  total: number
}

type ScoredUser = { userId: string; scores: LeagueScores; total: number }

let cachedBoard: {
  at: number
  period: LeaguePeriod
  adminIds: Set<string>
  collaboratorIds: Set<string>
  excludedIds: Set<string>
  byUser: Map<string, RankedUser>
  /** El Top 15 con su nombre de perfil y si la cuenta lo deja ver. */
  top: Array<RankedUser & { name: string; isPublic: boolean }>
  hall: LeagueHallMonth[]
  totalUsers: number
} | null = null

const clamp10 = (v: number) => Math.max(0, Math.min(10, v))
const round1 = (v: number) => Math.round(clamp10(v) * 10) / 10
const round2 = (v: number) => Math.round(clamp10(v) * 100) / 100

/** Pesos del Total. Suman 1. La página `/topusers` los enseña. */
const LEAGUE_WEIGHTS = {
  votes: 0.25,
  fidelity: 0.2,
  time: 0.15,
  shares: 0.15,
  listens: 0.1,
  fresh: 0.1,
  taste: 0.05,
} as const

function sumCapped(perDay: Map<string, number>, cap: number): number {
  let n = 0
  for (const v of perDay.values()) n += Math.min(v, cap)
  return n
}

function sumSetCapped(perDay: Map<string, Set<string>>, cap: number): number {
  let n = 0
  for (const s of perDay.values()) n += Math.min(s.size, cap)
  return n
}

/** Calcula la clasificación de un mes de Madrid, ya ordenada. */
async function computeStandings(svc: Svc, period: LeaguePeriod) {
  // La BD filtra con 3 h de margen por cada lado; el corte exacto lo hace el
  // día de Madrid de cada fila.
  const fromIso = new Date(Date.parse(`${period.startDay}T00:00:00Z`) - 3 * 3600_000).toISOString()
  const toIso = new Date(Date.parse(`${period.endDay}T00:00:00Z`) + 27 * 3600_000).toISOString()
  const playsFromIso = new Date(Date.parse(fromIso) - TASTE_LOOKBACK_DAYS * DAY_MS).toISOString()
  const freshFromDay = shiftDay(period.startDay, -FRESH_DAYS)

  const [saves, plays, freshRows, activeDays, listenDays, shareRows, staff, claimed] = await Promise.all([
    fetchAllPagesByCursor<{
      id: string
      user_id: string
      track_source: ChartTrackSource
      track_id: string
      canonical_url: string | null
      snap_beatport: unknown
      snap_youtube: unknown
      created_at: string
    }>((after, limit) => {
      let q = svc
        .from('saved_chart_tracks')
        .select('id, user_id, track_source, track_id, canonical_url, snap_beatport:snapshot->beatport_url, snap_youtube:snapshot->youtube_url, created_at')
        .gte('created_at', fromIso)
        .lt('created_at', toIso)
        .order('id')
        .limit(limit)
      if (after) q = q.gt('id', after)
      return q
    }),
    fetchAllPagesByCursor<{
      id: string
      user_id: string | null
      canonical_key: string
      created_at: string
    }>((after, limit) => {
      let q = svc
        .from('track_play_events')
        .select('id, user_id, canonical_key, created_at')
        .not('user_id', 'is', null)
        .gte('created_at', playsFromIso)
        .lt('created_at', toIso)
        .order('id')
        .limit(limit)
      if (after) q = q.gt('id', after)
      return q
    }),
    fetchAllPagesByCursor<{
      id: string
      link_url: string | null
      release_date: string | null
    }>((after, limit) => {
      let q = svc
        .from('chart_featured_tracks')
        .select('id, link_url, release_date')
        .gte('release_date', freshFromDay)
        .order('id')
        .limit(limit)
      if (after) q = q.gt('id', after)
      return q
    }),
    fetchAllPages<{ user_id: string; day: string }>((from, to) =>
      svc
        .from('user_active_days')
        .select('user_id, day')
        .gte('day', period.startDay)
        .lte('day', period.endDay)
        .order('day')
        .order('user_id')
        .range(from, to),
    ),
    fetchAllPages<{ user_id: string; day: string; seconds: number }>((from, to) =>
      svc
        .from('user_listen_days')
        .select('user_id, day, seconds')
        .gte('day', period.startDay)
        .lte('day', period.endDay)
        .order('day')
        .order('user_id')
        .range(from, to),
    ),
    fetchAllPages<{ id: number; user_id: string; day: string }>((from, to) =>
      svc
        .from('share_events')
        .select('id, user_id, day')
        .gte('day', period.startDay)
        .lte('day', period.endDay)
        .order('id')
        .range(from, to),
    ),
    fetchAllPages<{ id: string; role: string }>((from, to) =>
      svc
        .from('profiles')
        .select('id, role')
        .in('role', ['admin', 'collaborator'])
        .order('id')
        .range(from, to),
    ),
    fetchAllPages<{ id: string; claimed_by: string | null }>((from, to) =>
      svc
        .from('artists')
        .select('id, claimed_by')
        .not('claimed_by', 'is', null)
        .order('id')
        .range(from, to),
    ),
  ])

  const adminIds = new Set(staff.filter((r) => r.role === 'admin').map((r) => r.id))
  const collaboratorIds = new Set(staff.filter((r) => r.role === 'collaborator').map((r) => r.id))
  const excludedIds = new Set(adminIds)
  for (const row of staff) excludedIds.add(row.id)
  for (const row of claimed) {
    if (row.claimed_by) excludedIds.add(row.claimed_by)
  }

  // Fecha de salida de cada novedad. Una escucha cuenta en «Al día» si el tema
  // salió como mucho `FRESH_DAYS` días antes de ese día (un adelanto también).
  const freshRelease = new Map<string, string>()
  for (const f of freshRows) {
    if (!f.release_date) continue
    const rel = f.release_date.slice(0, 10)
    const k = normalizeTrackCanonicalUrl(f.link_url)
    if (k) freshRelease.set(k, rel)
    freshRelease.set(fallbackTrackCanonicalKey('featured', f.id), rel)
  }
  const freshFloorByDay = new Map<string, string>()
  const freshFloor = (day: string) => {
    let floor = freshFloorByDay.get(day)
    if (!floor) freshFloorByDay.set(day, (floor = shiftDay(day, -FRESH_DAYS)))
    return floor
  }

  type Acc = {
    days: Set<string>
    votesByDay: Map<string, number>
    votesRaw: number
    heardBeforeVote: number
    listensByDay: Map<string, Set<string>>
    freshByDay: Map<string, Set<string>>
    listenSecByDay: Map<string, number>
    sharesByDay: Map<string, number>
  }

  const users = new Map<string, Acc>()
  const accOf = (uid: string): Acc => {
    let a = users.get(uid)
    if (!a) {
      a = {
        days: new Set(),
        votesByDay: new Map(),
        votesRaw: 0,
        heardBeforeVote: 0,
        listensByDay: new Map(),
        freshByDay: new Map(),
        listenSecByDay: new Map(),
        sharesByDay: new Map(),
      }
      users.set(uid, a)
    }
    return a
  }

  // Primera reproducción por (usuario, pista), desde 30 días antes del mes (para Criterio).
  const firstPlayAt = new Map<string, number>()
  for (const p of plays) {
    if (!p.user_id || excludedIds.has(p.user_id)) continue
    const key = normalizeTrackCanonicalUrl(p.canonical_key) || p.canonical_key.trim().toLowerCase()
    if (!key) continue
    const ts = Date.parse(p.created_at)
    const d = madridDayKey(ts)
    if (d > period.endDay) continue
    const pk = `${p.user_id}|${key}`
    const prev = firstPlayAt.get(pk)
    if (prev === undefined || ts < prev) firstPlayAt.set(pk, ts)

    if (d < period.startDay) continue
    const a = accOf(p.user_id)
    a.days.add(d)
    let set = a.listensByDay.get(d)
    if (!set) a.listensByDay.set(d, (set = new Set()))
    set.add(key)
    const released = freshRelease.get(key)
    if (released && released >= freshFloor(d)) {
      let fset = a.freshByDay.get(d)
      if (!fset) a.freshByDay.set(d, (fset = new Set()))
      fset.add(key)
    }
  }

  // Muchos guardados previos (p. ej. vía toggleGroup desde /votatus20 o Top 100)
  // quedaron con canonical_url = null, o vinilos guardados con URL de Discogs en
  // vez de YouTube. Resolvemos sus URLs en catálogo para emparejarlos con las
  // escuchas de track_play_events (Criterio) sin perder el histórico del mes.
  const needFeaturedIds: string[] = []
  const needChartIds: string[] = []
  const needVinylIds: string[] = []
  for (const s of saves) {
    if (excludedIds.has(s.user_id)) continue
    const d = madridDayKey(Date.parse(s.created_at))
    if (d < period.startDay || d > period.endDay) continue
    const norm = normalizeTrackCanonicalUrl(s.canonical_url)
    if (s.track_source === 'featured' && !norm) needFeaturedIds.push(s.track_id)
    else if (s.track_source === 'chart' && !norm) needChartIds.push(s.track_id)
    else if (s.track_source === 'vinyl' && (!norm || !norm.startsWith('yt:'))) needVinylIds.push(s.track_id)
  }

  const [featLookup, chartLookup, vinylLookup] = await Promise.all([
    needFeaturedIds.length
      ? selectByIds<{ id: string; link_url: string | null }>(needFeaturedIds, (chunk) =>
          svc.from('chart_featured_tracks').select('id, link_url').in('id', chunk),
        )
      : Promise.resolve({ data: [] as { id: string; link_url: string | null }[], error: null }),
    needChartIds.length
      ? selectByIds<{ id: string; beatport_url: string | null }>(needChartIds, (chunk) =>
          svc.from('chart_tracks').select('id, beatport_url').in('id', chunk),
        )
      : Promise.resolve({ data: [] as { id: string; beatport_url: string | null }[], error: null }),
    needVinylIds.length
      ? selectByIds<{ id: string; youtube_url: string | null; discogs_url: string | null }>(needVinylIds, (chunk) =>
          svc.from('chart_vinyl_tracks').select('id, youtube_url, discogs_url').in('id', chunk),
        )
      : Promise.resolve({
          data: [] as { id: string; youtube_url: string | null; discogs_url: string | null }[],
          error: null,
        }),
  ])

  const catalogKeysByRef = new Map<string, string[]>()
  const pushCatalogKey = (ref: string, rawUrl: string | null | undefined) => {
    const k = normalizeTrackCanonicalUrl(rawUrl)
    if (!k) return
    let arr = catalogKeysByRef.get(ref)
    if (!arr) catalogKeysByRef.set(ref, (arr = []))
    if (!arr.includes(k)) arr.push(k)
  }
  for (const r of featLookup.data) pushCatalogKey(`featured:${r.id}`, r.link_url)
  for (const r of chartLookup.data) pushCatalogKey(`chart:${r.id}`, r.beatport_url)
  for (const r of vinylLookup.data) {
    pushCatalogKey(`vinyl:${r.id}`, r.youtube_url)
    pushCatalogKey(`vinyl:${r.id}`, r.discogs_url)
  }

  for (const s of saves) {
    if (excludedIds.has(s.user_id)) continue
    const ts = Date.parse(s.created_at)
    const d = madridDayKey(ts)
    if (d < period.startDay || d > period.endDay) continue
    const a = accOf(s.user_id)
    a.days.add(d)
    a.votesByDay.set(d, (a.votesByDay.get(d) ?? 0) + 1)
    a.votesRaw += 1

    const candidates: string[] = []
    const addCandidate = (k: string | null | undefined) => {
      if (k && !candidates.includes(k)) candidates.push(k)
    }
    addCandidate(normalizeTrackCanonicalUrl(s.canonical_url))
    const catKeys = catalogKeysByRef.get(`${s.track_source}:${s.track_id}`)
    if (catKeys) for (const ck of catKeys) addCandidate(ck)
    addCandidate(normalizeTrackCanonicalUrl(typeof s.snap_youtube === 'string' ? s.snap_youtube : null))
    addCandidate(normalizeTrackCanonicalUrl(typeof s.snap_beatport === 'string' ? s.snap_beatport : null))
    addCandidate(fallbackTrackCanonicalKey(s.track_source, s.track_id))

    let heard = false
    for (const k of candidates) {
      const first = firstPlayAt.get(`${s.user_id}|${k}`)
      if (first !== undefined && first <= ts + 5000) {
        heard = true
        break
      }
    }
    if (heard) a.heardBeforeVote += 1
  }

  for (const r of activeDays) {
    if (excludedIds.has(r.user_id)) continue
    accOf(r.user_id).days.add(r.day)
  }

  for (const r of listenDays) {
    if (excludedIds.has(r.user_id) || r.seconds <= 0) continue
    const a = accOf(r.user_id)
    a.days.add(r.day)
    a.listenSecByDay.set(r.day, (a.listenSecByDay.get(r.day) ?? 0) + r.seconds)
  }

  for (const r of shareRows) {
    if (excludedIds.has(r.user_id)) continue
    const a = accOf(r.user_id)
    a.days.add(r.day)
    a.sharesByDay.set(r.day, (a.sharesByDay.get(r.day) ?? 0) + 1)
  }

  // Lo que hay que juntar en el mes entero para el 10, según los días que tiene.
  const scale = period.days / 30
  const list: ScoredUser[] = []
  for (const [userId, a] of users) {
    const fidRaw = clamp10((a.days.size / period.days) * 10)
    const votRaw = clamp10((sumCapped(a.votesByDay, CAPS.votesPerDay) / (CAPS.votesMax * scale)) * 10)
    const lisRaw = clamp10((sumSetCapped(a.listensByDay, CAPS.listensPerDay) / (CAPS.listensMax * scale)) * 10)
    const minCap = sumCapped(a.listenSecByDay, CAPS.listenSecPerDay) / 60
    const timRaw = clamp10((minCap / (CAPS.listenMinMax * scale)) * 10)
    const tasRaw =
      a.votesRaw > 0
        ? clamp10((a.heardBeforeVote / a.votesRaw) * Math.min(1, a.votesRaw / CAPS.tasteMinVotes) * 10)
        : 0
    const freRaw = clamp10((sumSetCapped(a.freshByDay, CAPS.freshPerDay) / (CAPS.freshMax * scale)) * 10)
    const shaRaw = clamp10((sumCapped(a.sharesByDay, CAPS.sharesPerDay) / (CAPS.sharesMax * scale)) * 10)

    const scores: LeagueScores = {
      fidelity: round1(fidRaw),
      votes: round1(votRaw),
      listens: round1(lisRaw),
      time: round1(timRaw),
      taste: round1(tasRaw),
      fresh: round1(freRaw),
      shares: round1(shaRaw),
    }
    const total = round2(
      scores.votes * LEAGUE_WEIGHTS.votes +
        scores.fidelity * LEAGUE_WEIGHTS.fidelity +
        scores.time * LEAGUE_WEIGHTS.time +
        scores.shares * LEAGUE_WEIGHTS.shares +
        scores.listens * LEAGUE_WEIGHTS.listens +
        scores.fresh * LEAGUE_WEIGHTS.fresh +
        scores.taste * LEAGUE_WEIGHTS.taste,
    )
    list.push({ userId, scores, total })
  }

  list.sort(
    (x, y) =>
      y.total - x.total ||
      y.scores.fidelity - x.scores.fidelity ||
      y.scores.votes - x.scores.votes ||
      y.scores.listens - x.scores.listens ||
      y.scores.time - x.scores.time ||
      x.userId.localeCompare(y.userId),
  )

  return { list, adminIds, collaboratorIds, excludedIds }
}

/** Meses que esta lambda ya sabe cerrados: evita preguntar en cada recálculo. */
const closedMonths = new Set<string>()

/**
 * Guarda la tabla final de un mes que ya acabó, una sola vez. La hace la
 * primera petición tras el cambio de mes. Si falla, no rompe la página y lo
 * reintenta el siguiente recálculo. Primero van las filas y al final la marca
 * del mes: un corte a medias se repite entero (las filas ya puestas se saltan).
 */
async function closeMonthIfPending(svc: Svc, key: string): Promise<void> {
  try {
    if (key < LEAGUE_FIRST_MONTH || closedMonths.has(key)) return
    const { data, error } = await svc.from('user_league_months').select('month').eq('month', key).maybeSingle()
    if (error) return
    if (data) {
      closedMonths.add(key)
      return
    }
    const { list } = await computeStandings(svc, monthPeriod(key))
    const CHUNK = 500
    for (let i = 0; i < list.length; i += CHUNK) {
      const rows = list.slice(i, i + CHUNK).map((item, idx) => ({
        month: key,
        user_id: item.userId,
        rank: i + idx + 1,
        total: item.total,
        scores: item.scores,
      }))
      const { error: rowsError } = await svc
        .from('user_league_results')
        .upsert(rows, { onConflict: 'month,user_id', ignoreDuplicates: true })
      if (rowsError) return
    }
    const { error: monthError } = await svc
      .from('user_league_months')
      .upsert({ month: key, total_users: list.length }, { onConflict: 'month', ignoreDuplicates: true })
    if (!monthError) closedMonths.add(key)
  } catch { /* no-op */ }
}

async function loadLeagueBoard(svc: Svc) {
  const monthKey = madridDayKey().slice(0, 7)
  if (cachedBoard && cachedBoard.period.key === monthKey && Date.now() - cachedBoard.at < LEAGUE_CACHE_MS) {
    return cachedBoard
  }

  const period = monthPeriod(monthKey)
  await closeMonthIfPending(svc, previousMonthKey(monthKey))
  const { list, adminIds, collaboratorIds, excludedIds } = await computeStandings(svc, period)

  const byUser = new Map<string, RankedUser>()
  list.forEach((item, idx) => {
    byUser.set(item.userId, { ...item, rank: idx + 1 })
  })

  // Nombres del Top 15. Se guardan con el tablero: el interruptor del perfil
  // tarda como mucho lo que dura la caché en notarse aquí.
  const topRanked = list.slice(0, LEAGUE_TOP_SIZE).map((item, idx) => ({ ...item, rank: idx + 1 }))
  const profileOf = new Map<string, { name: string; isPublic: boolean }>()
  if (topRanked.length > 0) {
    const { data } = await svc
      .from('profiles')
      .select('id, display_name, username, is_tracks_public')
      .in('id', topRanked.map((row) => row.userId))
    for (const row of data ?? []) {
      const name = (row.display_name || '').trim() || (row.username || '').trim()
      profileOf.set(row.id, {
        // Un nombre con forma de correo no se enseña.
        name: name.includes('@') ? '' : name,
        isPublic: row.is_tracks_public !== false,
      })
    }
  }
  const top = topRanked.map((row) => {
    const p = profileOf.get(row.userId)
    // Si el perfil no se pudo leer, la fila sale sin nombre.
    return { ...row, name: p?.name ?? '', isPublic: p?.isPublic ?? false }
  })

  // Registro de ganadores: un ganador por mes, nombrado a mano tras mirar la
  // tabla cerrada (`scripts/top-users-winner.mjs`). Hasta entonces, «por anunciar».
  // El total sale solo cuando ya está nombrado: es la nota con la que ganó.
  const named = new Map<string, { name: string; avatarUrl: string; userId: string | null }>()
  const { data: monthRows } = await svc
    .from('user_league_months')
    .select('month, winner_user_id, winner_name, winner_avatar_url, winner_named_at')
    .order('month')
  for (const row of monthRows ?? []) {
    if (!row.winner_named_at) continue
    named.set(row.month, {
      name: (row.winner_name || '').trim(),
      avatarUrl: (row.winner_avatar_url || '').trim(),
      userId: row.winner_user_id,
    })
  }
  const winnerIds = [...named.values()].map((w) => w.userId).filter((id): id is string => Boolean(id))
  const totalByMonthUser = new Map<string, number>()
  if (winnerIds.length > 0) {
    const { data: resultRows } = await svc
      .from('user_league_results')
      .select('month, user_id, total')
      .in('user_id', winnerIds)
    for (const row of resultRows ?? []) {
      totalByMonthUser.set(`${row.month}|${row.user_id}`, Number(row.total))
    }
  }
  const hall: LeagueHallMonth[] = []
  for (let key = LEAGUE_FIRST_MONTH; key <= monthKey && hall.length < 240; key = nextMonthKey(key)) {
    if (key === monthKey) {
      hall.push({ month: key, status: 'open' })
      continue
    }
    const winner = named.get(key)
    if (!winner) {
      hall.push({ month: key, status: 'pending' })
      continue
    }
    const total = winner.userId ? totalByMonthUser.get(`${key}|${winner.userId}`) : undefined
    hall.push({
      month: key,
      status: 'named',
      name: winner.name,
      ...(winner.avatarUrl ? { avatarUrl: winner.avatarUrl } : {}),
      ...(typeof total === 'number' && Number.isFinite(total) ? { total } : {}),
    })
  }

  cachedBoard = {
    at: Date.now(),
    period,
    adminIds,
    collaboratorIds,
    excludedIds,
    byUser,
    top,
    hall,
    totalUsers: list.length,
  }
  return cachedBoard
}

/**
 * Devuelve la vista permitida para el navegador: la fila propia y el Top 15
 * con el nombre de quien tiene la lista pública en su perfil (vacío si no).
 * Una cuenta admin o colaboradora recibe, además, todos los nombres y las
 * notas del Top 15. El id y el correo no salen.
 */
export async function loadUserLeagueView(svc: Svc, userId: string | null): Promise<LeagueView> {
  const board = await loadLeagueBoard(svc)
  const topSize = Math.min(LEAGUE_TOP_SIZE, board.totalUsers)
  const publicRows: LeagueRow[] = board.top.map((row) => ({
    rank: row.rank,
    name: row.isPublic ? row.name : '',
  }))
  const staffRows: LeagueRow[] = board.top.map((row) => ({
    rank: row.rank,
    name: row.name,
    scores: row.scores,
    total: row.total,
    hidden: !row.isPublic || !row.name,
  }))
  const today = madridDayKey()
  const base = {
    hall: board.hall,
    topSize,
    totalUsers: board.totalUsers,
    month: board.period.key,
    closesOn: board.period.endDay,
    daysLeft: Math.max(1, board.period.days - Number(today.slice(8, 10)) + 1),
  }
  if (!userId) {
    return { ...base, isAdmin: false, seesLeagueData: false, excluded: false, me: null, rows: publicRows }
  }
  if (board.adminIds.has(userId)) {
    return {
      ...base,
      isAdmin: true,
      seesLeagueData: true,
      excluded: true,
      me: null,
      rows: staffRows,
    }
  }
  if (board.collaboratorIds.has(userId)) {
    return {
      ...base,
      isAdmin: false,
      seesLeagueData: true,
      excluded: true,
      me: null,
      rows: staffRows,
    }
  }
  if (board.excludedIds.has(userId)) {
    return {
      ...base,
      isAdmin: false,
      seesLeagueData: false,
      excluded: true,
      me: null,
      rows: publicRows,
    }
  }
  const mine = board.byUser.get(userId)
  return {
    ...base,
    isAdmin: false,
    seesLeagueData: false,
    excluded: false,
    rows: publicRows,
    me: mine
      ? { rank: mine.rank, scores: mine.scores, total: mine.total }
      : { rank: null, scores: ZERO_SCORES, total: 0 },
  }
}
