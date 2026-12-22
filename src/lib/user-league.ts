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
