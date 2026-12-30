// ============================================
// OPTIMAL BREAKS — tablero público del concurso
// Recuento de votos con service role (las marcas no son públicas).
// Caché 5 min, mismo tag que Parkineo.
// ============================================

import { unstable_cache } from 'next/cache'
import { createCachedSupabase } from '@/lib/supabase-server'
import { createServiceSupabase } from '@/lib/supabase-admin'
import { fetchAllPagesByCursor } from '@/lib/supabase-paginate'
import { buildFullArtistSlugMap, findArtistSlug, type ArtistSlugRow } from '@/lib/artist-slug-map'
import {
  communityCountsForArtist,
  getCommunityArtistBoard,
  type CommunityArtistCounts,
} from '@/lib/community-top-artists'
import { PUBLIC_CATALOG_CACHE_TAG, PUBLIC_PARKINEO_CACHE_TAG } from '@/lib/revalidate-public'
import { isoCountryCodeFromCode } from '@/lib/seo'
import { captionWithMentions, instagramMention } from '@/lib/share-caption'
import {
  PARKINEO_CONTEST_LABELS_FALLBACK,
  PARKINEO_CONTEST_STATE_FALLBACK,
  PARKINEO_JURY_SEATS,
  PARKINEO_TRACK_PUBLIC_COLUMNS,
  compareParkineoContestPoints,
  emptyParkineoContestPoints,
  isParkineoJurySeat,
  parkineoContestPhaseMeta,
  parkineoContestTotal,
  parseParkineoRating,
  publicParkineoContestPoints,
  roundParkineoPoints,
  type ParkineoContestLabel,
  type ParkineoContestPhase,
  type ParkineoContestPoints,
  type ParkineoContestPublicPoints,
  type ParkineoContestState,
  type ParkineoContestTrack,
  type ParkineoJurySeat,
  type ParkineoTrackPublic,
} from '@/lib/parkineo-tracks'

export type { ParkineoContestTrack }

/** Tabla de una fase ya cerrada: queda como terminó y no se vota. */
export type ParkineoContestPastPhase = {
  phase: ParkineoContestPhase
  tracks: ParkineoContestTrack[]
  notes: number
}

export type ParkineoContestBoard = {
  state: ParkineoContestState
  tracks: ParkineoContestTrack[]
  /** Notas que cuentan en la fase viva: las del público y las del jurado. */
  notes: number
  /** Fases cerradas con temas, de la más reciente a la más antigua. */
  past: ParkineoContestPastPhase[]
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
export type ParkineoJuryMap = Partial<Record<string, ParkineoJurySeat>>

export async function loadParkineoJuryMap(): Promise<ParkineoJuryMap> {
  try {
    const svc = createServiceSupabase()
    const { data } = await svc.from('parkineo_contest_jury').select('seat, user_id')
    const map: ParkineoJuryMap = {}
    for (const row of data || []) {
      if (row.user_id && isParkineoJurySeat(row.seat)) map[row.user_id] = row.seat
    }
    return map
  } catch {
    return {}
  }
}

/**
 * Cuentas con un tema publicado en el concurso (fase 1 a 5, viva o cerrada).
 * No votan y sus notas no cuentan (Narciso, 21 dic 2026). El jurado sí vota.
 */
export async function loadParkineoContestantIds(): Promise<Set<string>> {
  const svc = createServiceSupabase()
  const rows = await fetchAllPagesByCursor<{ id: string; user_id: string }>((after, limit) => {
    let q = svc
      .from('parkineo_tracks')
      .select('id, user_id')
      .eq('status', 'published')
      .gte('contest_phase', 1)
      .order('id', { ascending: true })
      .limit(limit)
    if (after) q = q.gt('id', after)
    return q
  })
  return new Set(rows.map((row) => row.user_id))
}

export function scoreParkineoContestVotes(
  votes: { track_id: string; user_id: string; rating?: number | string | null }[],
  ownerByTrack: Record<string, string>,
  jury: ParkineoJuryMap,
  trackIds?: Set<string>,
  contestants?: Set<string>,
): Record<string, ParkineoContestPoints> {
  const scores: Record<string, ParkineoContestPoints> = {}
  const publicSum: Record<string, number> = {}
  const bump = (trackId: string) => {
    if (!scores[trackId]) scores[trackId] = emptyParkineoContestPoints()
    return scores[trackId]
  }
  for (const vote of votes) {
    if (trackIds && !trackIds.has(vote.track_id)) continue
    if (ownerByTrack[vote.track_id] === vote.user_id) continue
    // Un concursante no puntúa a los demás. Su nota guardada no entra en la media.
    if (contestants?.has(vote.user_id) && !jury[vote.user_id]) continue
    const rating = parseParkineoRating(vote.rating ?? 5)
    if (!rating) continue
    const row = bump(vote.track_id)
    const seat = jury[vote.user_id]
    if (seat) row[`points_${seat}`] = rating
    else {
      publicSum[vote.track_id] = (publicSum[vote.track_id] || 0) + rating
      row.votes_users += 1
    }
  }
  for (const [trackId, row] of Object.entries(scores)) {
    row.points_users = row.votes_users ? roundParkineoPoints(publicSum[trackId] / row.votes_users) : 0
    row.votes = parkineoContestTotal(row)
  }
  return scores
}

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
  // La fase viva y las cerradas: un tema conserva la fase en la que compitió.
  const all = await fetchAllPagesByCursor<ParkineoTrackPublic>((after, limit) => {
    let q = supabase
      .from('parkineo_tracks')
      .select(PARKINEO_TRACK_PUBLIC_COLUMNS)
      .eq('status', 'published')
      .gte('contest_phase', 1)
      .lte('contest_phase', state.phase)
      .order('id', { ascending: true })
      .limit(limit)
    if (after) q = q.gt('id', after)
    return q
  }).catch(() => [] as ParkineoTrackPublic[])

  let scores: Record<string, ParkineoContestPoints> = {}
  let ownerByTrack: Record<string, string> = {}
  let countryByTrack: Record<string, string | null> = {}
  // Quién pasó a cada fase: `advancedTo[2]` son las cuentas que salieron de la fase 1.
  const advancedTo: Record<number, Set<string>> = {}
  try {
    const svc = createServiceSupabase()
    const votes = await fetchAllPagesByCursor<{ id: string; track_id: string; user_id: string; rating: number }>((after, limit) => {
      let q = svc
        .from('parkineo_track_votes')
        .select('id, track_id, user_id, rating')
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
        .gte('contest_phase', 1)
        .lte('contest_phase', state.phase)
        .order('id', { ascending: true })
        .limit(limit)
      if (after) q = q.gt('id', after)
      return q
    })
    ownerByTrack = Object.fromEntries(owners.map((row) => [row.id, row.user_id]))
    const ids = new Set(all.map((track) => track.id))
    scores = scoreParkineoContestVotes(votes, ownerByTrack, await loadParkineoJuryMap(), ids, await loadParkineoContestantIds())
    if (state.phase > 1) {
      const { data: advances } = await svc.from('parkineo_contest_advances').select('user_id, phase')
      for (const row of advances || []) {
        if (!advancedTo[row.phase]) advancedTo[row.phase] = new Set()
        advancedTo[row.phase].add(row.user_id)
      }
    }
  } catch {
    /* si el recuento falla, el tablero sale igual a 0 */
  }

  countryByTrack = await loadParkineoContestCountries(
    all.map((track) => ({ id: track.id, artist_name: track.artist_name, user_id: ownerByTrack[track.id] || '' })),
  )

  // El orden usa el número de notas del público como desempate; ese número no sale de aquí.
  // Sí sale la suma de la fase: notas del público más notas del jurado (casilla «Votos»).
  const phaseBoard = (phase: number) => {
    const tracks = all.filter((track) => track.contest_phase === phase)
    const notes = tracks.reduce((sum, track) => {
      const points = scores[track.id]
      if (!points) return sum
      const jury = PARKINEO_JURY_SEATS.filter((item) => points[`points_${item.seat}`] > 0).length
      return sum + points.votes_users + jury
    }, 0)
    const passed = phase < state.phase ? advancedTo[phase + 1] : undefined
    const ranked: ParkineoContestTrack[] = [...tracks]
      .map((track) => ({ track, points: scores[track.id] || emptyParkineoContestPoints() }))
      .sort((a, b) => compareParkineoContestPoints(
        { ...a.points, published_at: a.track.published_at, id: a.track.id },
        { ...b.points, published_at: b.track.published_at, id: b.track.id },
      ))
      .map(({ track, points }, index) => ({
        ...track,
        ...publicParkineoContestPoints(points),
        country: countryByTrack[track.id] || null,
        rank: index + 1,
        ...(phase < state.phase ? { advanced: Boolean(passed?.has(ownerByTrack[track.id])) } : {}),
      }))
    return { tracks: ranked, notes }
  }

  const live = phaseBoard(state.phase)
  const past: ParkineoContestPastPhase[] = []
  for (let phase = state.phase - 1; phase >= 1; phase--) {
    const board = phaseBoard(phase)
    if (board.tracks.length) past.push({ phase: asPhase(phase), ...board })
  }

  return { state, tracks: live.tracks, notes: live.notes, past }
}

/** Puntos vivos de un tema, tras guardar una nota. Sin el número de notas del público. */
export async function loadParkineoTrackPoints(trackId: string, ownerId: string): Promise<ParkineoContestPublicPoints> {
  const svc = createServiceSupabase()
  const votes = await fetchAllPagesByCursor<{ id: string; track_id: string; user_id: string; rating: number }>((after, limit) => {
    let q = svc
      .from('parkineo_track_votes')
      .select('id, track_id, user_id, rating')
      .eq('track_id', trackId)
      .order('id', { ascending: true })
      .limit(limit)
    if (after) q = q.gt('id', after)
    return q
  })
  const scores = scoreParkineoContestVotes(votes, { [trackId]: ownerId }, await loadParkineoJuryMap(), undefined, await loadParkineoContestantIds())
  return publicParkineoContestPoints(scores[trackId] || emptyParkineoContestPoints())
}

export async function loadParkineoContestBoard(): Promise<ParkineoContestBoard> {
  return unstable_cache(loadBoardUncached, ['parkineo-contest-board-v11'], {
    revalidate: 300,
    tags: [PUBLIC_PARKINEO_CACHE_TAG],
  })()
}

/**
 * Los sellos del concurso desde su ficha (`labels`), en el orden de la
 * configuración. Lo que falte en la ficha se completa con el respaldo.
 */
export async function loadParkineoContestLabels(): Promise<ParkineoContestLabel[]> {
  const fallback = [...PARKINEO_CONTEST_LABELS_FALLBACK]
  try {
    const supabase = createCachedSupabase(300, [PUBLIC_CATALOG_CACHE_TAG, PUBLIC_PARKINEO_CACHE_TAG])
    const { data, error } = await supabase
      .from('labels')
      .select('slug, name, image_url, website, socials, beatport_url')
      .in('slug', fallback.map((row) => row.slug))
    if (error || !data) return fallback
    const rows = data as Array<{
      slug: string
      name: string | null
      image_url: string | null
      website: string | null
      socials: Record<string, string> | null
      beatport_url: string | null
    }>
    return fallback.map((base) => {
      const row = rows.find((r) => r.slug === base.slug)
      if (!row) return base
      return {
        slug: base.slug,
        name: row.name?.trim() || base.name,
        image_url: row.image_url?.trim() || base.image_url,
        website: row.website?.trim() || base.website,
        instagram: row.socials?.instagram?.trim() || base.instagram,
        beatport_url: row.beatport_url?.trim() || base.beatport_url,
      }
    })
  } catch {
    return fallback
  }
}

export function parkineoContestCut(phase: number): number {
  return parkineoContestPhaseMeta(phase).cut
}

export type ParkineoContestArtistCard = {
  slug: string
  name: string
  image_url: string | null
}

type ArtistFichaRow = ArtistSlugRow & { id: string; image_url: string | null; country?: string | null }

async function loadArtistFichas(): Promise<ArtistFichaRow[]> {
  const supabase = createCachedSupabase(300, [PUBLIC_CATALOG_CACHE_TAG])
  return fetchAllPagesByCursor<ArtistFichaRow>((after, limit) => {
    let q = supabase
      .from('artists')
      .select('id, slug, name, name_display, image_url, country')
      .order('id', { ascending: true })
      .limit(limit)
    if (after) q = q.gt('id', after)
    return q
  })
}

function contestCountryIso(value: string | null | undefined): string | null {
  return isoCountryCodeFromCode(value)
}

/**
 * País de cada tema: ficha reclamada, ficha marcada, ficha cuyo nombre coincide,
 * y si no el país del perfil. No se infiere por el correo. Sin dato, null.
 */
export async function loadParkineoContestCountries(
  tracks: { id: string; artist_name: string; user_id: string }[],
): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {}
  if (!tracks.length) return out
  const userIds = [...new Set(tracks.map((track) => track.user_id).filter(Boolean))]
  try {
    const svc = createServiceSupabase()
    const fichas = await loadArtistFichas()
    const map = buildFullArtistSlugMap(fichas)
    const bySlug = new Map(fichas.map((row) => [row.slug, row]))
    const claimedByUser = new Map<string, string | null>()
    const markedByUser = new Map<string, string | null>()
    const profileByUser = new Map<string, string | null>()
    if (userIds.length) {
      const [{ data: claimed }, { data: marks }, { data: profiles }] = await Promise.all([
        svc.from('artists').select('claimed_by, country').in('claimed_by', userIds),
        svc.from('editorial_artist_marks').select('user_id, artist_id').in('user_id', userIds),
        svc.from('profiles').select('id, country').in('id', userIds),
      ])
      for (const row of claimed || []) {
        if (row.claimed_by) claimedByUser.set(row.claimed_by, contestCountryIso(row.country))
      }
      const markIds = [...new Set((marks || []).map((row) => row.artist_id).filter(Boolean))] as string[]
      const markCountry = new Map<string, string | null>()
      if (markIds.length) {
        const { data: marked } = await svc.from('artists').select('id, country').in('id', markIds)
        for (const row of marked || []) markCountry.set(row.id, contestCountryIso(row.country))
      }
      for (const row of marks || []) {
        if (row.artist_id && !markedByUser.has(row.user_id)) {
          markedByUser.set(row.user_id, markCountry.get(row.artist_id) || null)
        }
      }
      for (const row of profiles || []) profileByUser.set(row.id, contestCountryIso(row.country))
    }
    for (const track of tracks) {
      const slug = findArtistSlug(track.artist_name, map)
      const named = slug ? contestCountryIso(bySlug.get(slug)?.country) : null
      out[track.id] =
        claimedByUser.get(track.user_id) ||
        markedByUser.get(track.user_id) ||
        named ||
        profileByUser.get(track.user_id) ||
        null
    }
  } catch {
    for (const track of tracks) out[track.id] = null
  }
  return out
}

/** Mismo criterio que el tablero de artistas de `/topalltimes`: saves, fans, temas, nombre. */
function compareHistoricalArtistBoard(
  a: { name: string; counts: CommunityArtistCounts | null },
  b: { name: string; counts: CommunityArtistCounts | null },
): number {
  if (!a.counts && !b.counts) return a.name.localeCompare(b.name)
  if (!a.counts) return 1
  if (!b.counts) return -1
  return (
    b.counts.saves - a.counts.saves ||
    b.counts.fans - a.counts.fans ||
    b.counts.tracks - a.counts.tracks ||
    a.name.localeCompare(b.name)
  )
}

/** Fichas de los productores publicados, en el orden del Top histórico de artistas. */
export async function loadParkineoContestFeatured(
  tracks: ParkineoContestTrack[],
  past: ParkineoContestPastPhase[] = [],
): Promise<{ cards: ParkineoContestArtistCard[]; slugByName: Record<string, string> }> {
  const names = [...tracks, ...past.flatMap((phase) => phase.tracks)].map((track) => track.artist_name)
  const empty = { cards: [] as ParkineoContestArtistCard[], slugByName: {} as Record<string, string> }
  if (!names.length) return empty
  try {
    const [rows, board] = await Promise.all([loadArtistFichas(), getCommunityArtistBoard()])
    const map = buildFullArtistSlugMap(rows)
    const bySlug = new Map(rows.map((row) => [row.slug, row]))
    const ranked: { card: ParkineoContestArtistCard; counts: CommunityArtistCounts | null }[] = []
    const slugByName: Record<string, string> = {}
    const seen = new Set<string>()
    for (const name of names) {
      const slug = findArtistSlug(name, map)
      if (!slug) continue
      slugByName[name] = slug
      if (seen.has(slug)) continue
      const row = bySlug.get(slug)
      if (!row) continue
      seen.add(slug)
      const card = {
        slug,
        name: row.name_display?.trim() || row.name?.trim() || name,
        image_url: row.image_url?.trim() || null,
      }
      ranked.push({ card, counts: communityCountsForArtist(board, row) })
    }
    ranked.sort((a, b) => compareHistoricalArtistBoard({ name: a.card.name, counts: a.counts }, { name: b.card.name, counts: b.counts }))
    return { cards: ranked.map((row) => row.card), slugByName }
  } catch {
    return empty
  }
}

const foldContestName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

const CONTEST_LABEL_SEAT_SLUG: Record<string, string> = {
  dkr: 'dirty-kitchen-rave',
  frequency: 'frequency-fusion-records',
  samay: 'samay-records',
}

/**
 * Pie que copia la R del concurso: la clasificación viva y los @ de las fichas
 * (participantes, jurado y los tres sellos). Frequency Fusion se busca por slug:
 * el asiento se llama «Frequency Fusion» y la ficha, «Frequency Fusion Records».
 */
export async function buildParkineoContestReelCaption(lang: string): Promise<string> {
  const es = lang !== 'en'
  const [board, labels] = await Promise.all([loadParkineoContestBoard(), loadParkineoContestLabels()])
  const supabase = createCachedSupabase(300, [PUBLIC_CATALOG_CACHE_TAG])
  const artists = await fetchAllPagesByCursor<{ id: string; name: string | null; name_display: string | null; socials: unknown }>((after, limit) => {
    let q = supabase
      .from('artists')
      .select('id, name, name_display, socials')
      .order('id', { ascending: true })
      .limit(limit)
    if (after) q = q.gt('id', after)
    return q
  })
  const artistMention = new Map<string, string>()
  for (const row of artists) {
    const mention = instagramMention(row.socials)
    if (!mention) continue
    for (const name of [row.name, row.name_display]) {
      const key = foldContestName(name || '')
      if (key && !artistMention.has(key)) artistMention.set(key, mention)
    }
  }
  const mentions: string[] = []
  const add = (mention: string | null) => {
    if (mention && !mentions.includes(mention)) mentions.push(mention)
  }
  for (const track of board.tracks) add(artistMention.get(foldContestName(track.artist_name)) || null)
  for (const seat of PARKINEO_JURY_SEATS) {
    if (seat.seat === 'optimal') continue
    const labelSlug = CONTEST_LABEL_SEAT_SLUG[seat.seat]
    if (labelSlug) {
      const label = labels.find((row) => row.slug === labelSlug)
      add(instagramMention({ instagram: label?.instagram || '' }))
      continue
    }
    add(artistMention.get(foldContestName(seat.es)) || artistMention.get(foldContestName(seat.en)) || null)
  }
  const phase = board.state.phase
  const lines = [
    es
      ? `🏆 Concurso de productores de Optimal Breaks: así va la fase ${phase}. ${board.tracks.length} temas, ${board.notes} votos y tres ganadores, que publicarán en Dirty Kitchen Rave, Frequency Fusion y Samay Records.`
      : `🏆 Optimal Breaks producers contest: how phase ${phase} stands. ${board.tracks.length} tracks, ${board.notes} votes and three winners, who will release on Dirty Kitchen Rave, Frequency Fusion and Samay Records.`,
    '',
    es ? '📊 La clasificación ahora mismo:' : '📊 The standings right now:',
    '',
    ...board.tracks.slice(0, 20).map((track, i) => `${i + 1}. ${track.title} · ${track.artist_name}`),
    '',
    es
      ? '🎧 Escucha los temas y pon tu nota en optimalbreaks.com (link en la bio) 🔗 El público pone una nota y el jurado, seis más: todas valen igual.'
      : '🎧 Listen to the tracks and leave your score at optimalbreaks.com (link in bio) 🔗 The public leaves one score and the jury, six more: all of them count the same.',
  ]
  if (board.state.submissions_open) {
    lines.push(
      '',
      es
        ? '🎛️ ¿Produces breakbeat? Los envíos siguen abiertos: un tema tuyo e inédito por fase. No hace falta ficha de artista.'
        : '🎛️ Do you produce breakbeat? Entries are still open: one unreleased track of yours per phase. No artist profile needed.',
    )
  }
  lines.push(
    '',
    es ? '📲 Mándaselo a ese colega que produce y no se atreve.' : '📲 Send it to that friend who produces and has not dared yet.',
    '',
    '#OptimalBreaks #breakbeat #breaks #concurso #productores',
  )
  return captionWithMentions(lines.join('\n'), mentions)
}
