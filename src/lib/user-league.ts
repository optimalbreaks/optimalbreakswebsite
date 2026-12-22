// ============================================
// OPTIMAL BREAKS — Liga de usuarios: recogida de datos (22 dic 2026)
// ----------------------------------------------
// Tres datos que no existían y que la liga necesita (docs/VOTOS_GAMIFICACION.md):
// qué días entra la cuenta, cuánto tiempo escucha y qué comparte. Migración 123.
// De momento solo se guardan: la tabla de la liga no está hecha.
// Solo servidor (service role). Ninguna función lanza: si falla, se pierde el
// apunte y la petición que la llamó sigue igual.
// ============================================

import type { createServiceSupabase } from '@/lib/supabase-admin'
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
// 7 columnas de 0 a 10 sobre los últimos 30 días de Madrid, media aritmética.
// Todas llevan tope diario para que un volcado o una cola dejada toda la noche
// no gane. Las cuentas admin (Optimal Breaks) no entran.
// Fuera de la liga: admin, colaboradores (`profiles.role`) y artistas con
// ficha reclamada (`artists.claimed_by`). El fichaje editorial sí compite.
// Al cliente van su fila y los nombres del Top 15 de quien tiene la lista
// pública en su perfil (`profiles.is_tracks_public`); quien la tiene apagada
// sale sin nombre. Las notas de los demás solo las recibe la cuenta admin.
// Nunca el id ni el correo.

export const LEAGUE_WINDOW_DAYS = 30
export const LEAGUE_TOP_SIZE = 15
const LEAGUE_CACHE_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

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
 * quien pide es admin.
 */
export interface LeagueRow {
  rank: number
  name: string
  scores?: LeagueScores
  total?: number
  /** Solo admin: el resto de cuentas ve esta fila sin nombre. */
  hidden?: boolean
}

export interface LeagueView {
  topSize: number
  totalUsers: number
  windowDays: number
  isAdmin: boolean
  /** Admin, colaborador o artista con ficha reclamada: no compite. */
  excluded: boolean
  me: {
    rank: number | null
    scores: LeagueScores
    total: number
  } | null
  /** El Top 15, en orden. Notas solo para la cuenta admin. */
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

let cachedBoard: {
  at: number
  adminIds: Set<string>
  excludedIds: Set<string>
  byUser: Map<string, RankedUser>
  /** El Top 15 con su nombre de perfil y si la cuenta lo deja ver. */
  top: Array<RankedUser & { name: string; isPublic: boolean }>
  totalUsers: number
} | null = null

const clamp10 = (v: number) => Math.max(0, Math.min(10, v))
const round1 = (v: number) => Math.round(clamp10(v) * 10) / 10
const round2 = (v: number) => Math.round(clamp10(v) * 100) / 100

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

async function loadLeagueBoard(svc: Svc) {
  if (cachedBoard && Date.now() - cachedBoard.at < LEAGUE_CACHE_MS) return cachedBoard

  const now = Date.now()
  const since30Ms = now - LEAGUE_WINDOW_DAYS * DAY_MS
  const since30Iso = new Date(since30Ms).toISOString()
  const since60Iso = new Date(now - 60 * DAY_MS).toISOString()
  const sinceDay = madridDayKey(now - (LEAGUE_WINDOW_DAYS - 1) * DAY_MS)

  const [saves, plays60, freshRows, activeDays, listenDays, shareRows, staff, claimed] = await Promise.all([
    fetchAllPagesByCursor<{
      id: string
      user_id: string
      track_source: ChartTrackSource
      track_id: string
      canonical_url: string | null
      created_at: string
    }>((after, limit) => {
      let q = svc
        .from('saved_chart_tracks')
        .select('id, user_id, track_source, track_id, canonical_url, created_at')
        .gte('created_at', since30Iso)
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
        .gte('created_at', since60Iso)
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
        .gte('release_date', sinceDay)
        .order('id')
        .limit(limit)
      if (after) q = q.gt('id', after)
      return q
    }),
    fetchAllPages<{ user_id: string; day: string }>((from, to) =>
      svc
        .from('user_active_days')
        .select('user_id, day')
        .gte('day', sinceDay)
        .order('day')
        .order('user_id')
        .range(from, to),
    ),
    fetchAllPages<{ user_id: string; day: string; seconds: number }>((from, to) =>
      svc
        .from('user_listen_days')
        .select('user_id, day, seconds')
        .gte('day', sinceDay)
        .order('day')
        .order('user_id')
        .range(from, to),
    ),
    fetchAllPages<{ id: number; user_id: string; day: string }>((from, to) =>
      svc
        .from('share_events')
        .select('id, user_id, day')
        .gte('day', sinceDay)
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
  const excludedIds = new Set(adminIds)
  for (const row of staff) excludedIds.add(row.id)
  for (const row of claimed) {
    if (row.claimed_by) excludedIds.add(row.claimed_by)
  }

  const freshKeys = new Set<string>()
  for (const f of freshRows) {
    if (!f.release_date) continue
    const k = normalizeTrackCanonicalUrl(f.link_url)
    if (k) freshKeys.add(k)
    freshKeys.add(fallbackTrackCanonicalKey('featured', f.id))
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

  // Primera reproducción por (usuario, pista) en los últimos 60 días (para Criterio).
  const firstPlayAt = new Map<string, number>()
  for (const p of plays60) {
    if (!p.user_id || excludedIds.has(p.user_id)) continue
    const key = normalizeTrackCanonicalUrl(p.canonical_key) || p.canonical_key.trim().toLowerCase()
    if (!key) continue
    const ts = Date.parse(p.created_at)
    const pk = `${p.user_id}|${key}`
    const prev = firstPlayAt.get(pk)
    if (prev === undefined || ts < prev) firstPlayAt.set(pk, ts)

    if (ts < since30Ms) continue
    const a = accOf(p.user_id)
    const d = madridDayKey(ts)
    a.days.add(d)
    let set = a.listensByDay.get(d)
    if (!set) a.listensByDay.set(d, (set = new Set()))
    set.add(key)
    if (freshKeys.has(key)) {
      let fset = a.freshByDay.get(d)
      if (!fset) a.freshByDay.set(d, (fset = new Set()))
      fset.add(key)
    }
  }

  for (const s of saves) {
    if (excludedIds.has(s.user_id)) continue
    const a = accOf(s.user_id)
    const ts = Date.parse(s.created_at)
    const d = madridDayKey(ts)
    a.days.add(d)
    a.votesByDay.set(d, (a.votesByDay.get(d) ?? 0) + 1)
    a.votesRaw += 1
    const key =
      normalizeTrackCanonicalUrl(s.canonical_url) ||
      fallbackTrackCanonicalKey(s.track_source, s.track_id)
    const first = firstPlayAt.get(`${s.user_id}|${key}`)
    if (first !== undefined && first <= ts + 5000) a.heardBeforeVote += 1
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

  const list: Array<{ userId: string; scores: LeagueScores; total: number }> = []
  for (const [userId, a] of users) {
    const fidRaw = clamp10((a.days.size / LEAGUE_WINDOW_DAYS) * 10)
    const votRaw = clamp10((sumCapped(a.votesByDay, CAPS.votesPerDay) / CAPS.votesMax) * 10)
    const lisRaw = clamp10((sumSetCapped(a.listensByDay, CAPS.listensPerDay) / CAPS.listensMax) * 10)
    const minCap = sumCapped(a.listenSecByDay, CAPS.listenSecPerDay) / 60
    const timRaw = clamp10((minCap / CAPS.listenMinMax) * 10)
    const tasRaw =
      a.votesRaw > 0
        ? clamp10((a.heardBeforeVote / a.votesRaw) * Math.min(1, a.votesRaw / CAPS.tasteMinVotes) * 10)
        : 0
    const freRaw = clamp10((sumSetCapped(a.freshByDay, CAPS.freshPerDay) / CAPS.freshMax) * 10)
    const shaRaw = clamp10((sumCapped(a.sharesByDay, CAPS.sharesPerDay) / CAPS.sharesMax) * 10)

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
      (scores.fidelity +
        scores.votes +
        scores.listens +
        scores.time +
        scores.taste +
        scores.fresh +
        scores.shares) / 7,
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

  cachedBoard = {
    at: Date.now(),
    adminIds,
    excludedIds,
    byUser,
    top,
    totalUsers: list.length,
  }
  return cachedBoard
}

/**
 * Devuelve la vista permitida para el navegador: la fila propia y el Top 15
 * con el nombre de quien tiene la lista pública en su perfil (vacío si no).
 * Una cuenta admin recibe, además, todos los nombres y las notas del Top 15.
 * El id y el correo no salen.
 */
export async function loadUserLeagueView(svc: Svc, userId: string | null): Promise<LeagueView> {
  const board = await loadLeagueBoard(svc)
  const topSize = Math.min(LEAGUE_TOP_SIZE, board.totalUsers)
  const publicRows: LeagueRow[] = board.top.map((row) => ({
    rank: row.rank,
    name: row.isPublic ? row.name : '',
  }))
  if (!userId) {
    return { topSize, totalUsers: board.totalUsers, windowDays: LEAGUE_WINDOW_DAYS, isAdmin: false, excluded: false, me: null, rows: publicRows }
  }
  if (board.adminIds.has(userId)) {
    return {
      topSize,
      totalUsers: board.totalUsers,
      windowDays: LEAGUE_WINDOW_DAYS,
      isAdmin: true,
      excluded: true,
      me: null,
      rows: board.top.map((row) => ({
        rank: row.rank,
        name: row.name,
        scores: row.scores,
        total: row.total,
        hidden: !row.isPublic || !row.name,
      })),
    }
  }
  if (board.excludedIds.has(userId)) {
    return {
      topSize,
      totalUsers: board.totalUsers,
      windowDays: LEAGUE_WINDOW_DAYS,
      isAdmin: false,
      excluded: true,
      me: null,
      rows: publicRows,
    }
  }
  const mine = board.byUser.get(userId)
  return {
    topSize,
    totalUsers: board.totalUsers,
    windowDays: LEAGUE_WINDOW_DAYS,
    isAdmin: false,
    excluded: false,
    rows: publicRows,
    me: mine
      ? { rank: mine.rank, scores: mine.scores, total: mine.total }
      : { rank: null, scores: ZERO_SCORES, total: 0 },
  }
}
