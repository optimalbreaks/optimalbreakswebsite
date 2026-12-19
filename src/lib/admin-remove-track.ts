// ============================================
// OPTIMAL BREAKS — El admin quita un tema de la web
//
// Borra la fila del catálogo, los «+» de ese tema (si no, el Top 100 lo
// reconstruye desde el snapshot) y, si es de Beatport, lo deja descartado
// en la cola para que el pase del día no lo vuelva a publicar.
// ============================================

import { waitUntil } from '@vercel/functions'
import { parsePlayParam, extractBeatportTrackId } from '@/lib/share-track'
import { createServiceSupabase, fetchAllRows } from '@/lib/supabase-admin'
import { fetchAllPagesByCursor } from '@/lib/supabase-paginate'
import { revalidatePublicCatalog, revalidatePublicCharts } from '@/lib/revalidate-public'
import { trackDisplayIdentityKey } from '@/lib/track-canonical-key'
import type { BeatportTopTrack, ChartFeaturedArtist } from '@/types/database'

type Sb = ReturnType<typeof createServiceSupabase>

export type RemoveTrackResult =
  | { ok: true; title: string }
  | { ok: false; error: string; status: number }

function beatportIdFromLink(url: string | null | undefined): string {
  return extractBeatportTrackId(url) || String(url || '').match(/\/track\/[^/]+\/(\d+)/i)?.[1] || ''
}

async function deleteSaves(
  sb: Sb,
  source: 'chart' | 'featured' | 'vinyl' | 'beatport_top',
  trackId: string,
): Promise<void> {
  const { error } = await sb
    .from('saved_chart_tracks')
    .delete()
    .eq('track_source', source)
    .eq('track_id', trackId)
  if (error) throw new Error(error.message)
}

async function discardBeatportQueue(
  sb: Sb,
  userId: string,
  row: {
    beatportId: string
    linkUrl: string
    title: string
    mixName: string
    artists: ChartFeaturedArtist[]
    label: string
    artworkUrl: string | null
    sampleUrl: string | null
    bpm: number | null
    musicKey: string
    releaseDate: string | null
    releaseYear: number | null
  },
): Promise<void> {
  const decided = {
    status: 'discarded' as const,
    via: 'admin' as const,
    decided_at: new Date().toISOString(),
    decided_by: userId,
  }
  const { data: existing, error: findErr } = await sb
    .from('chart_import_queue')
    .select('id')
    .eq('beatport_track_id', row.beatportId)
    .maybeSingle()
  if (findErr) throw new Error(findErr.message)
  if (existing?.id) {
    const { error } = await sb.from('chart_import_queue').update(decided).eq('id', existing.id)
    if (error) throw new Error(error.message)
    return
  }
  const { error } = await sb.from('chart_import_queue').insert({
    beatport_track_id: row.beatportId,
    link_url: row.linkUrl,
    title: row.title,
    mix_name: row.mixName,
    artists: row.artists,
    label: row.label,
    artwork_url: row.artworkUrl,
    sample_url: row.sampleUrl,
    bpm: row.bpm,
    music_key: row.musicKey,
    release_date: row.releaseDate,
    release_year: row.releaseYear,
    ...decided,
  })
  if (error && !/duplicate|unique/i.test(error.message)) throw new Error(error.message)
  if (error) {
    const { error: upErr } = await sb
      .from('chart_import_queue')
      .update(decided)
      .eq('beatport_track_id', row.beatportId)
    if (upErr) throw new Error(upErr.message)
  }
}

function topTrackMatches(track: BeatportTopTrack, beatportId: string): boolean {
  return beatportIdFromLink(track.beatport_url) === beatportId
}

async function stripBeatportTop(
  sb: Sb,
  table: 'artists' | 'labels',
  beatportId: string,
): Promise<void> {
  const rows = await fetchAllPagesByCursor<{ id: string; beatport_top_tracks: BeatportTopTrack[] | null }>(
    (after, limit) => {
      let q = sb
        .from(table)
        .select('id, beatport_top_tracks')
        .order('id', { ascending: true })
        .limit(limit)
      if (after) q = q.gt('id', after)
      return q
    },
  )
  for (const row of rows) {
    const list = Array.isArray(row.beatport_top_tracks) ? row.beatport_top_tracks : []
    if (!list.some((t) => topTrackMatches(t, beatportId))) continue
    const next = list.filter((t) => !topTrackMatches(t, beatportId))
    const { error } = await sb.from(table).update({ beatport_top_tracks: next }).eq('id', row.id)
    if (error) throw new Error(error.message)
  }
}

async function findFeaturedByBeatportId(sb: Sb, beatportId: string) {
  const { data, error } = await sb
    .from('chart_featured_tracks')
    .select('id, title, mix_name, artists, label, link_url, artwork_url, sample_url, bpm, music_key, release_date, release_year')
    .like('link_url', `%/${beatportId}`)
    .limit(5)
  if (error) throw new Error(error.message)
  return (data || []).find((row) => beatportIdFromLink(row.link_url) === beatportId) || null
}

async function removeFeaturedRow(
  sb: Sb,
  userId: string,
  featuredId: string,
): Promise<RemoveTrackResult> {
  const { data: row, error } = await sb
    .from('chart_featured_tracks')
    .select('id, title, mix_name, artists, label, link_url, artwork_url, sample_url, bpm, music_key, release_date, release_year')
    .eq('id', featuredId)
    .maybeSingle()
  if (error) return { ok: false, error: error.message, status: 500 }
  // Un reintento tras un corte de red: el tema ya no está, y eso es éxito.
  if (!row) {
    try {
      await deleteSaves(sb, 'featured', featuredId)
    } catch (e) {
      console.error('[remove-track] saves featured leftover', e)
    }
    revalidatePublicCharts()
    revalidatePublicCatalog()
    return { ok: true, title: '' }
  }

  const { error: delErr } = await sb.from('chart_featured_tracks').delete().eq('id', featuredId)
  if (delErr) return { ok: false, error: delErr.message, status: 500 }

  const beatportId = beatportIdFromLink(row.link_url)
  try {
    await deleteSaves(sb, 'featured', featuredId)
    if (beatportId) {
      await discardBeatportQueue(sb, userId, {
        beatportId,
        linkUrl: row.link_url,
        title: row.title,
        mixName: row.mix_name || '',
        artists: (row.artists || []) as ChartFeaturedArtist[],
        label: row.label || '',
        artworkUrl: row.artwork_url,
        sampleUrl: row.sample_url,
        bpm: row.bpm,
        musicKey: row.music_key || '',
        releaseDate: row.release_date,
        releaseYear: row.release_year,
      })
      await deleteSaves(sb, 'beatport_top', beatportId)
      waitUntil((async () => {
        try {
          await stripBeatportTop(sb, 'artists', beatportId)
          await stripBeatportTop(sb, 'labels', beatportId)
        } catch (e) {
          console.error('[remove-track] top 10', e)
        }
      })())
    }
  } catch (e) {
    // La fila del catálogo ya no está: no devolver error al admin.
    console.error('[remove-track] limpieza posterior', e)
  }

  revalidatePublicCharts()
  revalidatePublicCatalog()
  return { ok: true, title: row.title }
}

async function removeBeatportOnly(
  sb: Sb,
  userId: string,
  beatportId: string,
): Promise<RemoveTrackResult> {
  const featured = await findFeaturedByBeatportId(sb, beatportId)
  if (featured?.id) return removeFeaturedRow(sb, userId, featured.id)

  const { data: queued } = await sb
    .from('chart_import_queue')
    .select('title, mix_name, artists, label, link_url, artwork_url, sample_url, bpm, music_key, release_date, release_year')
    .eq('beatport_track_id', beatportId)
    .maybeSingle()

  let title = queued?.title || ''
  let mixName = queued?.mix_name || ''
  let artists = (queued?.artists || []) as ChartFeaturedArtist[]
  let label = queued?.label || ''
  let linkUrl = queued?.link_url || `https://www.beatport.com/track/-/${beatportId}`
  let artworkUrl = queued?.artwork_url ?? null
  let sampleUrl = queued?.sample_url ?? null
  let bpm = queued?.bpm ?? null
  let musicKey = queued?.music_key || ''
  let releaseDate = queued?.release_date ?? null
  let releaseYear = queued?.release_year ?? null

  if (!title) {
    const tops = await fetchAllPagesByCursor<{ id: string; beatport_top_tracks: BeatportTopTrack[] | null }>(
      (after, limit) => {
        let q = sb
          .from('artists')
          .select('id, beatport_top_tracks')
          .order('id', { ascending: true })
          .limit(limit)
        if (after) q = q.gt('id', after)
        return q
      },
    )
    for (const row of tops) {
      const hit = (row.beatport_top_tracks || []).find((t) => topTrackMatches(t, beatportId))
      if (!hit) continue
      title = hit.title
      mixName = hit.mix_name || ''
      artists = (hit.artists || []).map((a) => ({ name: a.name }))
      label = hit.label || ''
      linkUrl = hit.beatport_url || linkUrl
      artworkUrl = hit.artwork_url
      sampleUrl = hit.sample_url
      bpm = hit.bpm
      musicKey = hit.key || ''
      releaseDate = hit.release_date
      releaseYear = hit.release_year
      break
    }
  }

  if (!title) title = `Beatport ${beatportId}`

  await discardBeatportQueue(sb, userId, {
    beatportId,
    linkUrl,
    title,
    mixName,
    artists,
    label,
    artworkUrl,
    sampleUrl,
    bpm,
    musicKey,
    releaseDate,
    releaseYear,
  })
  await deleteSaves(sb, 'beatport_top', beatportId)
  waitUntil((async () => {
    try {
      await stripBeatportTop(sb, 'artists', beatportId)
      await stripBeatportTop(sb, 'labels', beatportId)
    } catch (e) {
      console.error('[remove-track] top 10', e)
    }
  })())
  revalidatePublicCharts()
  revalidatePublicCatalog()
  return { ok: true, title }
}

export async function removeTrackFromSite(play: string, userId: string): Promise<RemoveTrackResult> {
  const parsed = parsePlayParam(play)
  if (!parsed || parsed.kind === 'legacy') {
    return { ok: false, error: 'Tema no válido', status: 400 }
  }

  let sb: Sb
  try {
    sb = createServiceSupabase()
  } catch {
    return { ok: false, error: 'Servidor no configurado', status: 503 }
  }

  try {
    if (parsed.kind === 'track' && parsed.source === 'featured') {
      return await removeFeaturedRow(sb, userId, parsed.id)
    }

    if (parsed.kind === 'track' && parsed.source === 'chart') {
      const { data: row, error } = await sb
        .from('chart_tracks')
        .select('id, title')
        .eq('id', parsed.id)
        .maybeSingle()
      if (error) return { ok: false, error: error.message, status: 500 }
      if (!row) return { ok: true, title: '' }
      const { error: delErr } = await sb.from('chart_tracks').delete().eq('id', parsed.id)
      if (delErr) return { ok: false, error: delErr.message, status: 500 }
      try {
        await deleteSaves(sb, 'chart', parsed.id)
      } catch (e) {
        console.error('[remove-track] saves chart', e)
      }
      revalidatePublicCharts()
      revalidatePublicCatalog()
      return { ok: true, title: row.title }
    }

    if (parsed.kind === 'vinyl') {
      const { data: row, error } = await sb
        .from('chart_vinyl_tracks')
        .select('id, title')
        .eq('id', parsed.id)
        .maybeSingle()
      if (error) return { ok: false, error: error.message, status: 500 }
      if (!row) return { ok: true, title: '' }
      const { error: delErr } = await sb.from('chart_vinyl_tracks').delete().eq('id', parsed.id)
      if (delErr) return { ok: false, error: delErr.message, status: 500 }
      try {
        await deleteSaves(sb, 'vinyl', parsed.id)
      } catch (e) {
        console.error('[remove-track] saves vinyl', e)
      }
      revalidatePublicCharts()
      revalidatePublicCatalog()
      return { ok: true, title: row.title }
    }

    if (parsed.kind === 'beatport') {
      return await removeBeatportOnly(sb, userId, parsed.id)
    }

    return { ok: false, error: 'Tema no válido', status: 400 }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), status: 500 }
  }
}

/** Identidad ya descartada: el mismo corte no vuelve aunque Beatport le dé otro id. */
export async function findDiscardedIdentityMatch(
  sb: Sb,
  pick: { title: string; mix_name?: string | null; artists: unknown },
): Promise<boolean> {
  const identity = trackDisplayIdentityKey(pick.title, pick.mix_name, pick.artists)
  const title = String(pick.title || '').trim().replace(/[%_\\]/g, '')
  if (!identity || !title) return false
  const { data, error } = await fetchAllRows<{ title: string | null; mix_name: string | null; artists: unknown }>(
    (from, to) =>
      sb
        .from('chart_import_queue')
        .select('title, mix_name, artists')
        .eq('status', 'discarded')
        .ilike('title', title)
        .order('id', { ascending: true })
        .range(from, to),
  )
  if (error) throw new Error(error.message)
  return data.some((row) => trackDisplayIdentityKey(row.title, row.mix_name, row.artists) === identity)
}
