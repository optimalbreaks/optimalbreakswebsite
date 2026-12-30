import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { createServiceSupabase } from '@/lib/supabase-admin'
import { fetchAllPagesByCursor } from '@/lib/supabase-paginate'
import { revalidateParkineo } from '@/lib/revalidate-public'
import {
  parkineoTrackCycle,
  parkineoContestPhaseMeta,
  parkineoInContest,
  PARKINEO_CONTEST_LAST_PHASE,
  PARKINEO_JURY_SEATS,
  compareParkineoContestPoints,
  emptyParkineoContestPoints,
  isParkineoJurySeat,
} from '@/lib/parkineo-tracks'
import {
  loadParkineoContestCountries,
  loadParkineoContestStateLive,
  loadParkineoContestantIds,
  loadParkineoJuryMap,
  scoreParkineoContestVotes,
} from '@/lib/parkineo-contest-board'
import { notifyParkineoContestAdmitted } from '@/lib/transactional-mail'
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
  const votes = await fetchAllPagesByCursor<{ id: string; track_id: string; user_id: string; rating: number }>((after, limit) => {
    let q = svc.from('parkineo_track_votes').select('id, track_id, user_id, rating').order('id', { ascending: true }).limit(limit)
    if (after) q = q.gt('id', after)
    return q
  })
  const ownerByTrack = Object.fromEntries(rows.map((row) => [row.id, row.user_id]))
  const scores = scoreParkineoContestVotes(votes, ownerByTrack, await loadParkineoJuryMap(), undefined, await loadParkineoContestantIds())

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
  // Quién pasó cada corte: el panel pinta «Pasa» o «Fuera» en la tabla de una fase cerrada.
  const { data: advances } = await svc.from('parkineo_contest_advances').select('user_id, phase')
  const countries = await loadParkineoContestCountries(
    ordered.map((row) => ({ id: row.id, artist_name: row.artist_name, user_id: row.user_id })),
  )
  return NextResponse.json({
    contest,
    advances: advances || [],
    jury: await loadAdminJury(),
    data: ordered.map((row) => ({
      ...row,
      ...(scores[row.id] || emptyParkineoContestPoints()),
      country: countries[row.id] || null,
      account_name: names[row.user_id]?.display_name || names[row.user_id]?.username || null,
      account_email: names[row.user_id]?.email || null,
    })),
  })
}

async function findUserIdByEmail(email: string): Promise<string | null> {
  const wanted = email.trim().toLowerCase()
  if (!wanted) return null
  const svc = createServiceSupabase()
  for (let page = 1; page <= 30; page++) {
    const { data, error } = await svc.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error(error.message)
    const users = data.users || []
    const hit = users.find((user) => (user.email || '').trim().toLowerCase() === wanted)
    if (hit) return hit.id
    if (users.length < 200) break
  }
  return null
}

async function loadAdminJury() {
  const svc = createServiceSupabase()
  const { data } = await svc.from('parkineo_contest_jury').select('seat, user_id')
  const bySeat = Object.fromEntries((data || []).map((row) => [row.seat, row.user_id]))
  return Promise.all(PARKINEO_JURY_SEATS.map(async (seat) => {
    const userId = bySeat[seat.seat] || null
    let email: string | null = null
    if (userId) {
      try {
        const { data: userData } = await svc.auth.admin.getUserById(userId)
        email = userData.user?.email || null
      } catch {
        email = null
      }
    }
    return { seat: seat.seat, user_id: userId, email }
  }))
}

// POST /api/admin/parkineo/tracks — publicar o descartar un tema
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response

  let body: { id?: string; action?: string; reason?: string; submissions_open?: boolean; voting_open?: boolean; seat?: string; email?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  if (body.action === 'advance' || body.action === 'phase') {
    return updateContest(body)
  }

  if (body.action === 'jury') {
    return updateJury(body)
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
    .select('id, user_id, artist_name, title, status, contest_phase, created_at')
    .eq('id', id)
    .maybeSingle()
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 })
  if (!existing) return NextResponse.json({ error: 'No está' }, { status: 404 })

  const now = new Date().toISOString()
  const state = await loadParkineoContestStateLive()

  // Un tema que compitió en una fase ya cerrada se queda en la tabla de esa fase, con sus votos.
  const closedPhase = existing.contest_phase != null && existing.contest_phase < state.phase

  if (action === 'withdraw') {
    if (existing.contest_phase !== state.phase) {
      return NextResponse.json({
        error: closedPhase
          ? `Ese tema compitió en la fase ${existing.contest_phase}, ya cerrada. Su tabla no se toca.`
          : 'Ese tema no está en la fase.',
      }, { status: 400 })
    }
    const { error } = await svc.from('parkineo_tracks').update({ contest_phase: null }).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    revalidateParkineo()
    return NextResponse.json({ ok: true })
  }

  if (action === 'admit' && existing.status !== 'published') {
    return NextResponse.json({ error: 'Solo se mete en la fase un tema ya publicado.' }, { status: 400 })
  }
  if (action === 'admit' && closedPhase) {
    return NextResponse.json({
      error: `Ese tema compitió en la fase ${existing.contest_phase}, ya cerrada, y se queda en su tabla. Quien pasó manda un tema nuevo.`,
    }, { status: 400 })
  }

  const enterPhase =
    !closedPhase && (action === 'admit' || (action === 'publish' && parkineoInContest(existing.created_at)))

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

  const contestPhase = closedPhase ? existing.contest_phase : enterPhase ? state.phase : null

  const patch = action === 'reject'
    ? {
        status: 'rejected' as const,
        decided_at: now,
        decided_by: auth.userId,
        reject_reason: reason || null,
        // Descartar un tema de una fase cerrada lo quita de la web, pero conserva su fase:
        // si se vuelve a publicar, regresa a su tabla y no a la fase viva.
        contest_phase: closedPhase ? existing.contest_phase : null,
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

  let mail: string | null = null
  const enteredPhase = enterPhase && Boolean(contestPhase) && (existing.status !== 'published' || existing.contest_phase !== contestPhase)
  if (enteredPhase && contestPhase) {
    try {
      mail = await notifyParkineoContestAdmitted({
        userId: existing.user_id,
        artistName: existing.artist_name,
        title: existing.title,
        phase: contestPhase,
        trackId: existing.id,
      })
    } catch (err) {
      console.warn('[parkineo] aviso del concurso no enviado', err)
      mail = 'failed'
    }
  }

  if (action !== 'reject' || existing.status === 'published') revalidateParkineo()
  return NextResponse.json({ ok: true, mail })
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

  const votes = await fetchAllPagesByCursor<{ id: string; track_id: string; user_id: string; rating: number }>((after, limit) => {
    let q = svc.from('parkineo_track_votes').select('id, track_id, user_id, rating').order('id', { ascending: true }).limit(limit)
    if (after) q = q.gt('id', after)
    return q
  })
  const ownerByTrack = Object.fromEntries((published || []).map((row) => [row.id, row.user_id]))
  const scores = scoreParkineoContestVotes(
    votes,
    ownerByTrack,
    await loadParkineoJuryMap(),
    new Set((published || []).map((row) => row.id)),
    await loadParkineoContestantIds(),
  )

  const cut = parkineoContestPhaseMeta(state.phase).cut
  const ranked = [...(published || [])].sort((a, b) => compareParkineoContestPoints(
    { ...(scores[a.id] || emptyParkineoContestPoints()), published_at: a.published_at, id: a.id },
    { ...(scores[b.id] || emptyParkineoContestPoints()), published_at: b.published_at, id: b.id },
  ))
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

async function updateJury(body: { seat?: string; email?: string }) {
  const seat = String(body.seat || '').trim()
  if (!isParkineoJurySeat(seat)) return NextResponse.json({ error: 'Falta el asiento del jurado' }, { status: 400 })
  const email = String(body.email || '').trim()
  const svc = createServiceSupabase()

  if (!email) {
    const { error } = await svc
      .from('parkineo_contest_jury')
      .update({ user_id: null, updated_at: new Date().toISOString() })
      .eq('seat', seat)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    revalidateParkineo()
    return NextResponse.json({ ok: true })
  }

  let userId: string | null = null
  try {
    userId = await findUserIdByEmail(email)
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'No se ha podido buscar la cuenta' }, { status: 500 })
  }
  if (!userId) {
    return NextResponse.json({ error: 'Esa cuenta no está en la web. Tiene que registrarse primero.' }, { status: 404 })
  }

  const { data: taken } = await svc
    .from('parkineo_contest_jury')
    .select('seat')
    .eq('user_id', userId)
    .neq('seat', seat)
    .maybeSingle()
  if (taken) {
    return NextResponse.json({ error: 'Esa cuenta ya ocupa otro asiento del jurado.' }, { status: 409 })
  }

  const { error } = await svc
    .from('parkineo_contest_jury')
    .update({ user_id: userId, updated_at: new Date().toISOString() })
    .eq('seat', seat)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  revalidateParkineo()
  return NextResponse.json({ ok: true })
}
