// ============================================
// OPTIMAL BREAKS — Quitar un tema de la web (solo admin)
// POST { play: "featured:<uuid>" | "vinyl:<uuid>" | "chart:<uuid>" | "beatport:<id>" }
// ============================================

import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { removeTrackFromSite } from '@/lib/admin-remove-track'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response

  let body: { play?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const play = typeof body.play === 'string' ? body.play.trim() : ''
  if (!play) return NextResponse.json({ error: 'Falta el tema' }, { status: 400 })

  const result = await removeTrackFromSite(play, auth.userId)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ ok: true, title: result.title })
}
