import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { createServiceSupabase } from '@/lib/supabase-admin'
import { fetchAllPagesByCursor } from '@/lib/supabase-paginate'
import { revalidateParkineo } from '@/lib/revalidate-public'
import { parkineoTrackCycle, parkineoContestPhaseMeta, parkineoInContest, PARKINEO_CONTEST_LAST_PHASE } from '@/lib/parkineo-tracks'
import { loadParkineoContestStateLive } from '@/lib/parkineo-contest-board'
import type { ParkineoTrack } from '@/types/database'

export const dynamic = 'force-dynamic'

const ADMIN_COLUMNS =
  'id, user_id, artist_name, title, duration_seconds, slug, status, reject_reason, published_at, cycle, contest_phase, created_at'

// GET /api/admin/parkineo/tracks — cola de temas y marcas por tema
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response

  const svc = createServiceSupabase()
  const { data, error } = await svc
    .from('parkineo_tracks')
    .select(ADMIN_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const rows = (data || []) as ParkineoTrack[]
  const votes = await fetchAllPagesByCursor<{ id: string; track_id: string; user_id: string }>((after, limit) => {
    let q = svc.from('parkineo_track_votes').select('id, track_id, user_id').order('id', { ascending: true }).limit(limit)
    if (after) q = q.gt('id', after)
    return q
  })
  const ownerByTrack = Object.fromEntries(rows.map((row) => [row.id, row.user_id]))
  const counts: Record<string, number> = {}
  for (const vote of votes) {
    if (ownerByTrack[vote.track_id] === vote.user_id) continue
    counts[vote.track_id] = (counts[vote.track_id] || 0) + 1
  }

  const ids = Array.from(new Set(rows.map((r) => r.user_id)))
  const names: Record<string, { display_name: string | null; username: string | null; email: string | null }> = {}
  if (ids.length) {
    const { data: profiles } = await svc.from('profiles').select('id, display_name, username').in('id', ids)
    for (const p of profiles || []) {
      names[p.id] = { display_name: p.display_name, username: p.username, email: null }
    }
    await Promise.all(
      ids.slice(0, 80).map(async (id) => {
        try {
          const { data: userData } = await svc.auth.admin.getUserById(id)
          names[id] = {
            display_name: names[id]?.display_name ?? null,
            username: names[id]?.username ?? null,
            email: userData.user?.email || null,
          }
        } catch {
          /* la bandeja sigue sin el email */
        }
      }),
    )
  }

  const ordered = [...rows].sort((a, b) => {
    const rank = (s: string) => (s === 'pending' ? 0 : s === 'published' ? 1 : 2)
    return rank(a.status) - rank(b.status) || b.created_at.localeCompare(a.created_at)
  })

  const contest = await loadParkineoContestStateLive()
  return NextResponse.json({
    contest,
    data: ordered.map((row) => ({
      ...row,
      votes: counts[row.id] || 0,
      account_name: names[row.user_id]?.display_name || names[row.user_id]?.username || null,
      account_email: names[row.user_id]?.email || null,
    })),
  })
}

// POST /api/admin/parkineo/tracks — publicar o descartar un tema
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response

  let body: { id?: string; action?: string; reason?: string; submissions_open?: boolean; voting_open?: boolean }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  if (body.action === 'advance' || body.action === 'phase') {
    return updateContest(body)
  }

  const id = String(body.id || '').trim()
  const action =
    body.action === 'publish' ? 'publish'
      : body.action === 'reject' ? 'reject'
        : body.action === 'admit' ? 'admit'
          : body.action === 'withdraw' ? 'withdraw'
            : null
  if (!id || !action) return NextResponse.json({ error: 'Falta el tema o la decisión' }, { status: 400 })

  const reason = String(body.reason || '').trim().slice(0, 280)
  const svc = createServiceSupabase()
  const { data: existing, error: readError } = await svc
    .from('parkineo_tracks')
    .select('id, user_id, status, contest_phase, created_at')
    .eq('id', id)
    .maybeSingle()
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 })
  if (!existing) return NextResponse.json({ error: 'No está' }, { status: 404 })

  const now = new Date().toISOString()
  const state = await loadParkineoContestStateLive()

  if (action === 'withdraw') {
    const { error } = await svc.from('parkineo_tracks').update({ contest_phase: null }).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    revalidateParkineo()
    return NextResponse.json({ ok: true })
  }

  if (action === 'admit' && existing.status !== 'published') {
    return NextResponse.json({ error: 'Solo se mete en la fase un tema ya publicado.' }, { status: 400 })
  }

  const enterPhase =
    action === 'admit' || (action === 'publish' && parkineoInContest(existing.created_at))

  if (enterPhase) {
    const { data: clash } = await svc
      .from('parkineo_tracks')
      .select('id')
      .eq('user_id', existing.user_id)
      .eq('contest_phase', state.phase)
      .eq('status', 'published')
      .neq('id', id)
      .limit(1)
    if (clash && clash.length > 0) {
      return NextResponse.json({
        error: 'Esa cuenta ya tiene un tema publicado en esta fase. Tiene que quedar uno.',
      }, { status: 409 })
    }
  }

  const contestPhase = enterPhase ? state.phase : null

  const patch = action === 'reject'
    ? {
        status: 'rejected' as const,
        decided_at: now,
        decided_by: auth.userId,
        reject_reason: reason || null,
        contest_phase: null,
      }
    : action === 'admit'
      ? {
          contest_phase: contestPhase,
          decided_at: now,
          decided_by: auth.userId,
        }
      : existing.status === 'published'
        ? {
            status: 'published' as const,
            decided_at: now,
            decided_by: auth.userId,
            reject_reason: null,
            contest_phase: contestPhase,
          }
        : {
            status: 'published' as const,
            published_at: now,
            decided_at: now,
            decided_by: auth.userId,
            reject_reason: null,
            cycle: parkineoTrackCycle(),
            contest_phase: contestPhase,
          }

  const { error } = await svc.from('parkineo_tracks').update(patch).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (action !== 'reject' || existing.status === 'published') revalidateParkineo()
  return NextResponse.json({ ok: true })
}

async function updateContest(body: { action?: string; submissions_open?: boolean; voting_open?: boolean }) {
  const svc = createServiceSupabase()
  const state = await loadParkineoContestStateLive()

  if (body.action === 'phase') {
    const patch: { submissions_open?: boolean; voting_open?: boolean; updated_at: string } = {
      updated_at: new Date().toISOString(),
    }
    if (typeof body.submissions_open === 'boolean') patch.submissions_open = body.submissions_open
    if (typeof body.voting_open === 'boolean') patch.voting_open = body.voting_open
    const { error } = await svc.from('parkineo_contest_state').update(patch).eq('id', 1)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    revalidateParkineo()
    return NextResponse.json({ ok: true })
  }

  if (state.phase >= PARKINEO_CONTEST_LAST_PHASE) {
    return NextResponse.json({ error: 'La final ya está abierta: no hay fase siguiente.' }, { status: 400 })
  }

  const { data: pending } = await svc
    .from('parkineo_tracks')
    .select('id')
    .eq('status', 'pending')
    .eq('contest_phase', state.phase)
    .limit(1)
  if (pending && pending.length > 0) {
    return NextResponse.json({ error: 'Hay temas en cola de esta fase. Publícalos o descártalos antes de pasar el corte.' }, { status: 400 })
  }

  const { data: published, error: readError } = await svc
    .from('parkineo_tracks')
    .select('id, user_id, published_at')
    .eq('status', 'published')
    .eq('contest_phase', state.phase)
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 })

  const votes = await fetchAllPagesByCursor<{ id: string; track_id: string; user_id: string }>((after, limit) => {
    let q = svc.from('parkineo_track_votes').select('id, track_id, user_id').order('id', { ascending: true }).limit(limit)
    if (after) q = q.gt('id', after)
    return q
  })
  const ownerByTrack = Object.fromEntries((published || []).map((row) => [row.id, row.user_id]))
  const counts: Record<string, number> = {}
  for (const vote of votes) {
    if (ownerByTrack[vote.track_id] === vote.user_id) continue
    counts[vote.track_id] = (counts[vote.track_id] || 0) + 1
  }

  const cut = parkineoContestPhaseMeta(state.phase).cut
  const ranked = [...(published || [])].sort((a, b) => {
    const votesDiff = (counts[b.id] || 0) - (counts[a.id] || 0)
    if (votesDiff) return votesDiff
    return String(a.published_at || '').localeCompare(String(b.published_at || '')) || a.id.localeCompare(b.id)
  })
  const winners = ranked.slice(0, Math.min(cut, ranked.length))
  const nextPhase = (state.phase + 1) as 2 | 3 | 4 | 5
  if (winners.length) {
    const { error: advError } = await svc.from('parkineo_contest_advances').upsert(
      winners.map((row) => ({ user_id: row.user_id, phase: nextPhase })),
      { onConflict: 'user_id,phase' },
    )
    if (advError) return NextResponse.json({ error: advError.message }, { status: 500 })
  }

  const { error } = await svc
    .from('parkineo_contest_state')
    .update({
      phase: nextPhase,
      submissions_open: true,
      voting_open: true,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  revalidateParkineo()
  return NextResponse.json({ ok: true, phase: nextPhase, advanced: winners.length })
}
