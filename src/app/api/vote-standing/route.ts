// ============================================
// OPTIMAL BREAKS — Mis votos de los últimos 30 días y mi franja (21 dic 2026)
// ----------------------------------------------
// GET con sesión: cuántos «+» lleva la cuenta en la ventana del bloqueo
// (src/lib/saves-gate.ts) y en qué franja queda frente al resto de cuentas
// (Top 5 / 25 / 50 / 75 % de los que votan). El reparto de todas las cuentas se lee por cursor
// y se guarda 5 minutos en la lambda; el recuento propio se pide siempre.
// Al cliente solo van números de la propia cuenta, nunca ids ajenos.
// ============================================

import { NextResponse } from 'next/server'
import { getRouteUser } from '@/lib/admin-auth'
import { createServiceSupabase } from '@/lib/supabase-admin'
import { fetchAllPagesByCursor } from '@/lib/supabase-paginate'
import { MIN_SAVES_TO_UNLOCK, SAVES_GATE_WINDOW_DAYS, savesGateWindowStartIso } from '@/lib/saves-gate'

export const dynamic = 'force-dynamic'

const TIERS = [5, 25, 50, 75] as const
const CACHE_MS = 5 * 60 * 1000

let board: { at: number; byUser: Map<string, number> } | null = null

async function loadBoard() {
  if (board && Date.now() - board.at < CACHE_MS) return board
  const svc = createServiceSupabase()
  const since = savesGateWindowStartIso()
  const rows = await fetchAllPagesByCursor<{ id: string; user_id: string }>((after, limit) => {
    let q = svc.from('saved_chart_tracks').select('id, user_id').gte('created_at', since).order('id').limit(limit)
    if (after) q = q.gt('id', after)
    return q
  })
  const byUser = new Map<string, number>()
  for (const r of rows) byUser.set(r.user_id, (byUser.get(r.user_id) ?? 0) + 1)
  board = { at: Date.now(), byUser }
  return board
}

export async function GET() {
  const auth = await getRouteUser()
  if (!auth.ok) return auth.response
  const userId = auth.userId
  try {
    const svc = createServiceSupabase()
    const [{ count: mine }, b] = await Promise.all([
      svc
        .from('saved_chart_tracks')
        .select('track_id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('created_at', savesGateWindowStartIso()),
      loadBoard(),
    ])
    const count = mine ?? 0
    const others: number[] = []
    for (const [uid, n] of b.byUser) if (uid !== userId) others.push(n)
    others.sort((x, y) => y - x)
    // Base = cuentas con al menos un «+» en la ventana (con todas las cuentas,
    // un solo voto ya daba Top 25 %: el 21 dic votaban 46 de 219).
    const total = others.length + (count > 0 ? 1 : 0)
    const above = others.filter((n) => n > count).length

    // Franja: cuentas por delante < pct % de los que votan. Sin votos, sin franja.
    let tier: number | null = null
    if (count > 0) for (const pct of TIERS) if (above < (pct / 100) * total) { tier = pct; break }

    // Cuántos «+» faltan para la franja de encima (Top 75 → 50 → 25 → 5).
    let next: { tier: number; need: number } | null = null
    for (const pct of [...TIERS].reverse()) {
      if (tier !== null && pct >= tier) continue
      const k = Math.ceil((pct / 100) * total) - 1
      const target = k >= 0 && k < others.length ? others[k] : 0
      next = { tier: pct, need: Math.max(1, target - count) }
      break
    }

    return NextResponse.json(
      { count, min: MIN_SAVES_TO_UNLOCK, days: SAVES_GATE_WINDOW_DAYS, tier, next },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
