// Exclusión de auto-voto y de auto-escucha: Top de artistas, Top 100 de
// canciones, listas por escuchas y Almas Gemelas.
// Fase 2: fichaje editorial (`editorial_artist_marks`) o claim aprobado
// (`artists.claimed_by`). El save sigue en Mis Tracks. En el Top 100 de
// canciones ese «+» no cuenta si el tema le acredita (o acredita al familiar).
// En el tablero de artistas no suma a *su* nombre (colabs sí).
// En Almas Gemelas ese mismo tema no entra en el set Jaccard del fichado.
// Fase 3 (bookings) no vive aquí: solo `claimed_by` + `accepts_bookings`.
//
// Familiar (`editorial_family_marks`): la cuenta no es el artista. El editor
// la ficha contra el nombre de crédito de un fichado o reclamado. Esos «+»
// no suman a ESE nombre en el tablero ni suben esa canción en el Top 100.
// Colabs de otros nombres sí en el tablero. Mis Tracks no cambia.
//
// Sello editorial (`editorial_label_marks`): independiente del nombre propio.
// Si el editor marca cuenta + sello, un save cuyo `label` coincide no acredita
// a NADIE en el tablero de artistas (roster / colabs de ese catálogo). Mis
// Tracks y el Top 100 de canciones no cambian. No implica dueño legal.

import { artistCreditAliasKeys, normalizeArtistKey, slugLookupKeys, splitArtistDisplayLine } from '@/lib/artist-slug-map'
import { extractRemixerNames } from '@/lib/remixer-credits'
import { selectByIds, type createServiceSupabase } from '@/lib/supabase-admin'
import { fetchAllPagesByCursor } from '@/lib/supabase-paginate'

export type SelfCreditSkipMap = Map<string, Set<string>>
export type LabelCreditSkipMap = Map<string, Set<string>>

const LABEL_SKIP_OPTS = { labelSuffixes: true } as const

type ServiceClient = ReturnType<typeof createServiceSupabase>

function addSkipKey(map: SelfCreditSkipMap, userId: string | null | undefined, raw: string | null | undefined) {
  const id = (userId || '').trim()
  const key = normalizeArtistKey(raw || '')
  if (!id || !key) return
  let set = map.get(id)
  if (!set) {
    set = new Set()
    map.set(id, set)
  }
  for (const alias of artistCreditAliasKeys(key)) set.add(alias)
}

/** Partes de un crédito para el tablero de artistas (`A, B` y `A & B` / `and` / `x` / `vs`). */
export function splitArtistCreditsForRanking(artists: string): string[] {
  const names = splitArtistDisplayLine(artists)
  const out: string[] = []
  for (const n of names) {
    const parts = n.split(/\s+(?:&|and|x|vs\.?)\s+/i).map((s) => s.trim()).filter(Boolean)
    if (parts.length) out.push(...parts)
    else if (n) out.push(n)
  }
  return out
}

export async function loadSelfCreditSkipMap(sb: ServiceClient): Promise<SelfCreditSkipMap> {
  const map: SelfCreditSkipMap = new Map()

  const { data: marks } = await sb
    .from('editorial_artist_marks')
    .select('user_id, artist_key, artist_name')
  for (const row of (marks || []) as {
    user_id: string
    artist_key: string | null
    artist_name: string | null
  }[]) {
    addSkipKey(map, row.user_id, row.artist_key)
    addSkipKey(map, row.user_id, row.artist_name)
  }

  const { data: family } = await sb
    .from('editorial_family_marks')
    .select('user_id, artist_key, artist_name')
  for (const row of (family || []) as {
    user_id: string
    artist_key: string | null
    artist_name: string | null
  }[]) {
    addSkipKey(map, row.user_id, row.artist_key)
    addSkipKey(map, row.user_id, row.artist_name)
  }

  await addClaimedCreditKeys(sb, map)

  return map
}

/** Nombres de las fichas reclamadas (`artists.claimed_by`); con `userId`, solo las de esa cuenta. */
async function addClaimedCreditKeys(sb: ServiceClient, map: SelfCreditSkipMap, userId?: string) {
  const base = sb.from('artists').select('claimed_by, name, name_display, slug')
  const { data: claimed } = await (userId ? base.eq('claimed_by', userId) : base.not('claimed_by', 'is', null))
  for (const row of (claimed || []) as {
    claimed_by: string | null
    name: string | null
    name_display: string | null
    slug: string | null
  }[]) {
    if (!row.claimed_by) continue
    addSkipKey(map, row.claimed_by, row.name)
    addSkipKey(map, row.claimed_by, row.name_display)
    addSkipKey(map, row.claimed_by, (row.slug || '').replace(/-/g, ' '))
  }
}

function creditLine(a: unknown): string {
  if (typeof a === 'string') return a.trim()
  if (!Array.isArray(a)) return ''
  return a
    .map((x) => (x && typeof x === 'object' ? (x as { name?: string }).name : x))
    .map((x) => String(x || '').trim())
    .filter(Boolean)
    .join(', ')
}

/**
 * «+» que no cuentan para el bloqueo de los 20 en 30 días (`src/lib/saves-gate.ts`):
 * los de una cuenta con ficha reclamada a un tema que la acredita (artista o remixer).
 * Devuelve los ids de `saved_chart_tracks` puestos desde `sinceIso`; con `userId`,
 * solo los de esa cuenta. El «+» se queda en Mis Tracks.
 *
 * Solo el claim (`artists.claimed_by`): el fichaje editorial y el de familiar no entran,
 * porque el contador le enseñaría a la cuenta una marca que no conoce (Narciso, 22 dic 2026).
 * El crédito sale de la fila viva del tema; si ya no existe, del snapshot del guardado.
 */
export async function loadOwnGateSaveIds(
  sb: ServiceClient,
  sinceIso: string,
  userId?: string,
): Promise<Set<string>> {
  const own = new Set<string>()
  const claimed: SelfCreditSkipMap = new Map()
  await addClaimedCreditKeys(sb, claimed, userId)
  const accounts = [...claimed.keys()]
  if (!accounts.length) return own

  type SaveRow = {
    id: string
    user_id: string
    track_source: string
    track_id: string
    snapshot: { artists?: string; mix_name?: string | null } | null
  }
  const rows = await fetchAllPagesByCursor<SaveRow>((after, limit) => {
    let q = sb
      .from('saved_chart_tracks')
      .select('id, user_id, track_source, track_id, snapshot')
      .in('user_id', accounts)
      .gte('created_at', sinceIso)
    if (after) q = q.gt('id', after)
    return q.order('id').limit(limit)
  })
  if (!rows.length) return own

  type CreditRow = { id: string; artists: unknown; mix_name: string | null }
  const live = new Map<string, { artists: string; mixName: string | null }>()
  await Promise.all(
    (
      [
        ['chart', 'chart_tracks'],
        ['featured', 'chart_featured_tracks'],
        ['vinyl', 'chart_vinyl_tracks'],
      ] as const
    ).map(async ([source, table]) => {
      const ids = rows.filter((r) => r.track_source === source).map((r) => r.track_id)
      if (!ids.length) return
      const { data } = await selectByIds<CreditRow>(ids, (chunk) =>
        sb.from(table).select('id, artists, mix_name').in('id', chunk),
      )
      for (const t of data) live.set(`${source}:${t.id}`, { artists: creditLine(t.artists), mixName: t.mix_name })
    }),
  )

  for (const r of rows) {
    const t = live.get(`${r.track_source}:${r.track_id}`)
    const artists = t ? t.artists : r.snapshot?.artists
    const mixName = t ? t.mixName : r.snapshot?.mix_name
    if (isArtistSelfCreditSave(claimed, r.user_id, artists, mixName)) own.add(r.id)
  }
  return own
}

export function shouldSkipArtistSelfCredit(
  map: SelfCreditSkipMap,
  userId: string,
  artistName: string,
): boolean {
  const keys = map.get(userId)
  if (!keys || keys.size === 0) return false
  const key = normalizeArtistKey(artistName)
  return artistCreditAliasKeys(key).some((alias) => keys.has(alias))
}

/** True si este save es un auto-voto: el usuario fichado/reclamado está en el crédito (artists o remixer). */
export function isArtistSelfCreditSave(
  map: SelfCreditSkipMap,
  userId: string,
  artistsLine: string | null | undefined,
  mixName?: string | null,
): boolean {
  if (!map.get(userId)?.size) return false
  const names = splitArtistCreditsForRanking(artistsLine || '')
  for (let i = 0; i < names.length; i++) {
    if (shouldSkipArtistSelfCredit(map, userId, names[i])) return true
  }
  const remixers = extractRemixerNames(mixName)
  for (let i = 0; i < remixers.length; i++) {
    if (shouldSkipArtistSelfCredit(map, userId, remixers[i])) return true
  }
  return false
}

function addLabelSkipKeys(map: LabelCreditSkipMap, userId: string | null | undefined, raw: string | null | undefined) {
  const id = (userId || '').trim()
  if (!id || !(raw || '').trim()) return
  let set = map.get(id)
  if (!set) {
    set = new Set()
    map.set(id, set)
  }
  for (const key of slugLookupKeys(raw || '', LABEL_SKIP_OPTS)) {
    if (key) set.add(key)
    const spaced = normalizeArtistKey(key)
    if (spaced) set.add(spaced)
  }
}

export async function loadLabelCreditSkipMap(sb: ServiceClient): Promise<LabelCreditSkipMap> {
  const map: LabelCreditSkipMap = new Map()
  const { data: marks } = await sb
    .from('editorial_label_marks')
    .select('user_id, label_key, label_name')
  for (const row of (marks || []) as {
    user_id: string
    label_key: string | null
    label_name: string | null
  }[]) {
    addLabelSkipKeys(map, row.user_id, row.label_key)
    addLabelSkipKeys(map, row.user_id, row.label_name)
  }
  return map
}

export type PlayCredit = { artists: string; mixName?: string | null }

/**
 * Escuchas de esas claves, sin la del fichado, el familiar o el reclamado
 * cuando el tema le acredita. El anónimo cuenta. El sello marcado no se salta:
 * eso solo quita créditos del tablero de artistas.
 */
export async function playCountsExcludingSelfCredit(
  sb: ServiceClient,
  keys: string[],
  creditForKey: (canonicalKey: string) => PlayCredit | null | undefined,
  selfSkip?: SelfCreditSkipMap,
  untilIso?: string,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  const unique = [...new Set(keys.map((k) => k.replace(/\/$/, '')).filter(Boolean))]
  if (!unique.length) return counts
  const skip = selfSkip ?? (await loadSelfCreditSkipMap(sb))
  const queryKeys = unique.flatMap((k) => [k, `${k}/`])
  for (let i = 0; i < queryKeys.length; i += 400) {
    const slice = queryKeys.slice(i, i + 400)
    const { data, error } = untilIso
      ? await sb.rpc('track_play_user_counts_until', { p_keys: slice, p_until: untilIso })
      : await sb.rpc('track_play_user_counts_for_keys', { p_keys: slice })
    if (error) throw new Error(error.message)
    for (const row of (data || []) as {
      canonical_key: string
      user_id: string | null
      play_count: number
    }[]) {
      const k = row.canonical_key.replace(/\/$/, '')
      const n = Number(row.play_count) || 0
      if (!n) continue
      const credit = creditForKey(k)
      if (
        row.user_id &&
        credit &&
        isArtistSelfCreditSave(skip, row.user_id, credit.artists, credit.mixName)
      ) {
        continue
      }
      counts.set(k, (counts.get(k) || 0) + n)
    }
  }
  return counts
}

/** True si este save es de un sello fichado para esa cuenta (todo el crédito del tema se salta en el tablero). */
export function shouldSkipLabelSave(
  map: LabelCreditSkipMap,
  userId: string,
  labelName: string | null | undefined,
): boolean {
  const keys = map.get(userId)
  if (!keys || keys.size === 0) return false
  const raw = (labelName || '').trim()
  if (!raw) return false
  for (const key of slugLookupKeys(raw, LABEL_SKIP_OPTS)) {
    if (keys.has(key) || keys.has(normalizeArtistKey(key))) return true
  }
  return false
}
