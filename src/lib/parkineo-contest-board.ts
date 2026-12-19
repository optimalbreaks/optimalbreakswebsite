// ============================================
// OPTIMAL BREAKS — tablero público del concurso
// Recuento de votos con service role (las marcas no son públicas).
// Caché 5 min, mismo tag que Parkineo.
// ============================================

import { unstable_cache } from 'next/cache'
import { createCachedSupabase } from '@/lib/supabase-server'
import { createServiceSupabase } from '@/lib/supabase-admin'
import { fetchAllPagesByCursor } from '@/lib/supabase-paginate'
import { PUBLIC_PARKINEO_CACHE_TAG } from '@/lib/revalidate-public'
import {
  PARKINEO_CONTEST_STATE_FALLBACK,
  PARKINEO_TRACK_PUBLIC_COLUMNS,
  parkineoContestPhaseMeta,
  type ParkineoContestPhase,
  type ParkineoContestState,
  type ParkineoContestTrack,
  type ParkineoTrackPublic,
} from '@/lib/parkineo-tracks'

export type { ParkineoContestTrack }

export type ParkineoContestBoard = {
  state: ParkineoContestState
  tracks: ParkineoContestTrack[]
}

function asPhase(value: number | null | undefined): ParkineoContestPhase {
  if (value === 2 || value === 3 || value === 4 || value === 5) return value
  return 1
}

function asState(data: { phase?: number | null; submissions_open?: boolean | null; voting_open?: boolean | null } | null): ParkineoContestState {
  if (!data) return PARKINEO_CONTEST_STATE_FALLBACK
  return {
    phase: asPhase(data.phase),
    submissions_open: Boolean(data.submissions_open),
    voting_open: Boolean(data.voting_open),
  }
}

export async function loadParkineoContestState(): Promise<ParkineoContestState> {
  try {
    const supabase = createCachedSupabase(300, [PUBLIC_PARKINEO_CACHE_TAG])
    const { data } = await supabase
      .from('parkineo_contest_state')
      .select('phase, submissions_open, voting_open')
      .eq('id', 1)
      .maybeSingle()
    return asState(data)
  } catch {
    return PARKINEO_CONTEST_STATE_FALLBACK
  }
}

/** Lectura viva para puertas de escritura y para el admin. */
export async function loadParkineoContestStateLive(): Promise<ParkineoContestState> {
  try {
    const svc = createServiceSupabase()
    const { data } = await svc
      .from('parkineo_contest_state')
      .select('phase, submissions_open, voting_open')
      .eq('id', 1)
      .maybeSingle()
    return asState(data)
  } catch {
    return PARKINEO_CONTEST_STATE_FALLBACK
  }
}

async function loadBoardUncached(): Promise<ParkineoContestBoard> {
  const state = await loadParkineoContestState()
  const supabase = createCachedSupabase(300, [PUBLIC_PARKINEO_CACHE_TAG])
  const tracks = await fetchAllPagesByCursor<ParkineoTrackPublic>((after, limit) => {
    let q = supabase
      .from('parkineo_tracks')
      .select(PARKINEO_TRACK_PUBLIC_COLUMNS)
      .eq('status', 'published')
      .eq('contest_phase', state.phase)
      .order('id', { ascending: true })
      .limit(limit)
    if (after) q = q.gt('id', after)
    return q
  }).catch(() => [] as ParkineoTrackPublic[])

  const counts: Record<string, number> = {}
  try {
    const svc = createServiceSupabase()
    const votes = await fetchAllPagesByCursor<{ id: string; track_id: string; user_id: string }>((after, limit) => {
      let q = svc
        .from('parkineo_track_votes')
        .select('id, track_id, user_id')
        .order('id', { ascending: true })
        .limit(limit)
      if (after) q = q.gt('id', after)
      return q
    })
    const owners = await fetchAllPagesByCursor<{ id: string; user_id: string }>((after, limit) => {
      let q = svc
        .from('parkineo_tracks')
        .select('id, user_id')
        .eq('status', 'published')
        .eq('contest_phase', state.phase)
        .order('id', { ascending: true })
        .limit(limit)
      if (after) q = q.gt('id', after)
      return q
    })
    const ownerByTrack = Object.fromEntries(owners.map((row) => [row.id, row.user_id]))
    const ids = new Set(tracks.map((track) => track.id))
    for (const vote of votes) {
      if (!ids.has(vote.track_id)) continue
      if (ownerByTrack[vote.track_id] === vote.user_id) continue
      counts[vote.track_id] = (counts[vote.track_id] || 0) + 1
    }
  } catch {
    /* si el recuento falla, el tablero sale igual a 0 */
  }

  const ranked = [...tracks]
    .map((track) => ({ ...track, votes: counts[track.id] || 0, rank: 0 }))
    .sort((a, b) => b.votes - a.votes || String(a.published_at || '').localeCompare(String(b.published_at || '')) || a.id.localeCompare(b.id))
    .map((track, index) => ({ ...track, rank: index + 1 }))

  return { state, tracks: ranked }
}

export async function loadParkineoContestBoard(): Promise<ParkineoContestBoard> {
  return unstable_cache(loadBoardUncached, ['parkineo-contest-board'], {
    revalidate: 300,
    tags: [PUBLIC_PARKINEO_CACHE_TAG],
  })()
}

export function parkineoContestCut(phase: number): number {
  return parkineoContestPhaseMeta(phase).cut
}
