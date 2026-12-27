// ============================================
// OPTIMAL BREAKS — Top Users (liga de usuarios, 22 dic 2026)
// ----------------------------------------------
// Una cuenta normal recibe su puesto, sus notas y el nombre de las cuentas del
// Top 15 que tienen la lista pública en su perfil; las demás salen sin nombre.
// Admin, colaboradores y artistas con ficha reclamada no compiten. El admin
// y el colaborador reciben las notas del Top 15. Nunca el id ni el correo.
// ============================================

import { NextResponse } from 'next/server'
import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/types/database'
import { createServiceSupabase } from '@/lib/supabase-admin'
import { loadUserLeagueView, markUserActiveDay } from '@/lib/user-league'

export const dynamic = 'force-dynamic'

async function optionalAuthUserId(): Promise<string | null> {
  const cookieStore = await cookies()
  const all = cookieStore.getAll()
  if (!all.some((c) => c.name.includes('auth-token'))) return null
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim()
  if (!url || !key) return null

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() { return all },
      setAll(c: { name: string; value: string; options: CookieOptions }[]) {
        try { c.forEach(({ name, value, options }) => cookieStore.set(name, value, options)) } catch { /* ignore */ }
      },
    },
  })
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}

export async function GET() {
  try {
    const svc = createServiceSupabase()
    const userId = await optionalAuthUserId()
    const [view] = await Promise.all([
      loadUserLeagueView(svc, userId),
      userId ? markUserActiveDay(svc, userId) : Promise.resolve(),
    ])
    return NextResponse.json(view, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'error' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }
}
