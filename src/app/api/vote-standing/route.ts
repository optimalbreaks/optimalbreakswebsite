// ============================================
// OPTIMAL BREAKS — Mis votos de los últimos 30 días y mi franja (21 dic 2026)
// ----------------------------------------------
// GET con sesión: cuántos «+» lleva la cuenta en la ventana del bloqueo
// (src/lib/saves-gate.ts), en qué franja queda frente al resto de cuentas
// (Top 5 / 25 / 50 / 75 % de los que votan), cuándo baja del mínimo si no vota más
// y en cuántos días distintos del mes ha votado (objetivo del mes).
//
// La franja no cuenta los «+» tal cual: cada día de Madrid suma como mucho
// DAILY_CAP. El 21 dic 2026 cuatro cuentas hacían el 60 % de los «+» de la ventana
// a un voto por segundo y sin escuchar; con el tope, un volcado de 350 en una tarde
// vale 5, y quitar y volver a poner «+» antiguos tampoco sube. El número grande
// del menú y el bloqueo siguen contando todos los «+».
// Las cuentas admin no entran en la base: la de la casa fijaba el umbral del Top 5 %.
//
// El reparto de todas las cuentas se lee por cursor y se guarda 5 minutos en la
// lambda; lo propio se pide siempre.
// Al cliente solo van números de la propia cuenta, nunca ids ajenos.
//
// Ficha reclamada (22 dic 2026): el «+» de una cuenta a un tema que la acredita no
// cuenta para los 20, ni en el número grande de aquí ni en el bloqueo
// (`loadOwnGateSaveIds`). `own` dice cuántos lleva en la ventana. La franja y el
// objetivo del mes siguen contando todos los «+». Con `?gate=1` responde solo el
// recuento del bloqueo (lo pide `useSavesGate` para esas cuentas; las demás cuentan
// en el navegador).
//
// Liga de usuarios (22 dic 2026): como el menú pide esta ruta al cargar, aquí se
// apunta que la cuenta ha entrado hoy (`markUserActiveDay`, una fila por día).
// ============================================

import { NextResponse } from 'next/server'
import { getRouteUser } from '@/lib/admin-auth'
import { loadOwnGateSaveIds } from '@/lib/artist-self-credit'
import { createServiceSupabase } from '@/lib/supabase-admin'
import { fetchAllPagesByCursor } from '@/lib/supabase-paginate'
import { MIN_SAVES_TO_UNLOCK, SAVES_GATE_WINDOW_DAYS, savesGateWindowStartIso } from '@/lib/saves-gate'
import { markUserActiveDay } from '@/lib/user-league'

export const dynamic = 'force-dynamic'

const TIERS = [5, 25, 50, 75] as const
const CACHE_MS = 5 * 60 * 1000
/** «+» que cuentan para la franja por cuenta y día de Madrid. */
const DAILY_CAP = 5
/**
 * Objetivo del mes: días distintos de Madrid con algún «+» en el mes natural.
 * Mide constancia, no volumen (un día cuenta con un solo «+»). Todavía no da
 * ningún premio: eso lo decide Narciso (docs/VOTOS_GAMIFICACION.md).
 */
const MONTH_GOAL_DAYS = 6

const madridDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' })
const dayKey = (at: string | number) => madridDay.format(new Date(at))

function cappedScore(perDay: Map<string, number>): number {
  let n = 0
  for (const v of perDay.values()) n += Math.min(v, DAILY_CAP)
  return n
}

/** Puntos de franja de cada cuenta que vota (sin las admin). */
let board: { at: number; scores: Map<string, number> } | null = null

async function loadBoard() {
  if (board && Date.now() - board.at < CACHE_MS) return board
  const svc = createServiceSupabase()
  const since = savesGateWindowStartIso()
  const [rows, admins] = await Promise.all([
    fetchAllPagesByCursor<{ id: string; user_id: string; created_at: string }>((after, limit) => {
      let q = svc.from('saved_chart_tracks').select('id, user_id, created_at').gte('created_at', since).order('id').limit(limit)
      if (after) q = q.gt('id', after)
      return q
    }),
    svc.from('profiles').select('id').eq('role', 'admin'),
  ])
  const adminIds = new Set((admins.data ?? []).map((r) => r.id))
  const perUser = new Map<string, Map<string, number>>()
  for (const r of rows) {
    if (adminIds.has(r.user_id)) continue
    let perDay = perUser.get(r.user_id)
    if (!perDay) perUser.set(r.user_id, (perDay = new Map()))
    const k = dayKey(r.created_at)
    perDay.set(k, (perDay.get(k) ?? 0) + 1)
  }
  const scores = new Map<string, number>()
  for (const [uid, perDay] of perUser) scores.set(uid, cappedScore(perDay))
  board = { at: Date.now(), scores }
  return board
}

const WINDOW_MS = SAVES_GATE_WINDOW_DAYS * 24 * 60 * 60 * 1000

export async function GET(req: Request) {
  const auth = await getRouteUser()
  if (!auth.ok) return auth.response
  const userId = auth.userId
  try {
    const svc = createServiceSupabase()
    const now = Date.now()
    const windowStart = Date.parse(savesGateWindowStartIso(now))

    // Solo el bloqueo: los «+» de la ventana sin los propios, y hasta cuándo sigue abierta.
    if (new URL(req.url).searchParams.get('gate') === '1') {
      const since = new Date(windowStart).toISOString()
      const [rows, own] = await Promise.all([
        fetchAllPagesByCursor<{ id: string; created_at: string }>((after, limit) => {
          let q = svc.from('saved_chart_tracks').select('id, created_at').eq('user_id', userId).gte('created_at', since).order('id').limit(limit)
          if (after) q = q.gt('id', after)
          return q
        }),
        loadOwnGateSaveIds(svc, since, userId),
        markUserActiveDay(svc, userId),
      ])
      const ts = rows.filter((r) => !own.has(r.id)).map((r) => Date.parse(r.created_at)).sort((x, y) => y - x)
      return NextResponse.json(
        {
          count: ts.length,
          own: rows.length - ts.length,
          min: MIN_SAVES_TO_UNLOCK,
          openUntil: ts.length >= MIN_SAVES_TO_UNLOCK ? ts[MIN_SAVES_TO_UNLOCK - 1] + WINDOW_MS : null,
        },
        { headers: { 'Cache-Control': 'private, no-store' } },
      )
    }

    // El mes natural de Madrid puede empezar antes que la ventana (día 31). Madrid va
    // 1 o 2 h por delante de UTC: con 3 h de margen entra entero el día 1.
    const month = dayKey(now).slice(0, 7)
    const monthFloor = Date.parse(`${month}-01T00:00:00Z`) - 3 * 3_600_000
    const since = new Date(Math.min(windowStart, monthFloor)).toISOString()
    const [rows, ownIds, b] = await Promise.all([
      fetchAllPagesByCursor<{ id: string; created_at: string }>((after, limit) => {
        let q = svc.from('saved_chart_tracks').select('id, created_at').eq('user_id', userId).gte('created_at', since).order('id').limit(limit)
        if (after) q = q.gt('id', after)
        return q
      }),
      loadOwnGateSaveIds(svc, since, userId),
      loadBoard(),
      markUserActiveDay(svc, userId),
    ])
    const inWindow = rows.filter((r) => Date.parse(r.created_at) >= windowStart)
    // El número grande y el aviso de caducidad son los del bloqueo: sin los «+» a temas
    // propios de una ficha reclamada. La franja y el objetivo del mes no cambian.
    const mine = inWindow.filter((r) => !ownIds.has(r.id))
    const count = mine.length
    const own = inWindow.length - count
    const perDay = new Map<string, number>()
    for (const r of inWindow) {
      const k = dayKey(r.created_at)
      perDay.set(k, (perDay.get(k) ?? 0) + 1)
    }
    const score = cappedScore(perDay)
    const todayLeft = Math.max(0, DAILY_CAP - (perDay.get(dayKey(now)) ?? 0))
    const monthDays = new Set(rows.map((r) => dayKey(r.created_at)).filter((k) => k.startsWith(month))).size

    const others: number[] = []
    for (const [uid, n] of b.scores) if (uid !== userId) others.push(n)
    others.sort((x, y) => y - x)
    // Base = cuentas con al menos un «+» en la ventana (con todas las cuentas,
    // un solo voto ya daba Top 25 %: el 21 dic votaban 46 de 219).
    const total = others.length + (inWindow.length > 0 ? 1 : 0)
    const above = others.filter((n) => n > score).length

    // Franja: cuentas por delante < pct % de los que votan. Sin votos, sin franja.
    let tier: number | null = null
    if (inWindow.length > 0) for (const pct of TIERS) if (above < (pct / 100) * total) { tier = pct; break }

    // Cuántos puntos faltan para la franja de encima (Top 75 → 50 → 25 → 5).
    // Son «+» en días que aún no han llegado al tope, no «+» de golpe.
    let next: { tier: number; need: number } | null = null
    for (const pct of [...TIERS].reverse()) {
      if (tier !== null && pct >= tier) continue
      const k = Math.ceil((pct / 100) * total) - 1
      const target = k >= 0 && k < others.length ? others[k] : 0
      next = { tier: pct, need: Math.max(1, target - score) }
      break
    }

    // Aviso de caducidad: cuando el 20.º «+» más reciente cumpla la ventana, la
    // cuenta baja del mínimo (la misma hora que guarda useSavesGate).
    let dropInHours: number | null = null
    if (count >= MIN_SAVES_TO_UNLOCK) {
      const ts = mine.map((r) => Date.parse(r.created_at)).sort((x, y) => y - x)
      const dropAt = ts[MIN_SAVES_TO_UNLOCK - 1] + WINDOW_MS
      dropInHours = Math.max(0, Math.round(((dropAt - now) / 3_600_000) * 10) / 10)
    }

    return NextResponse.json(
      { count, own, min: MIN_SAVES_TO_UNLOCK, days: SAVES_GATE_WINDOW_DAYS, score, cap: DAILY_CAP, todayLeft, tier, next, dropInHours, monthDays, monthGoal: MONTH_GOAL_DAYS },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
