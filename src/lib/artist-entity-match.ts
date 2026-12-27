// ============================================
// OPTIMAL BREAKS — Enlazar nombres de artistas con slugs (related_artists, etc.)
// ============================================

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Artist, Database } from '@/types/database'

export type ArtistLinkRow = Pick<Artist, 'name' | 'name_display' | 'slug'>

/** Normaliza para comparar nombres con filas de BD (apóstrofos, acentos, espacios). */
export function normalizeForEntityMatch(s: string): string {
  if (!s || typeof s !== 'string') return ''
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[''´`]/g, '')
    .replace(/\s+/g, ' ')
}

/**
 * Índice nombre → slug. Orden corto→largo para que "Zinc" gane la clave `zinc`
 * antes que el alias sin prefijo de "DJ Zinc", y no al revés.
 */
export function buildArtistSlugLookup(rows: ArtistLinkRow[]): Map<string, string> {
  const sorted = [...rows].sort(
    (a, b) => normalizeForEntityMatch(a.name).length - normalizeForEntityMatch(b.name).length,
  )
  const map = new Map<string, string>()
  for (const row of sorted) {
    const keys = new Set<string>()
    const n = normalizeForEntityMatch(row.name)
    const nd = row.name_display ? normalizeForEntityMatch(row.name_display) : ''
    if (n) keys.add(n)
    if (nd && nd !== n) keys.add(nd)
    Array.from(keys).forEach((key) => {
      if (!map.has(key)) map.set(key, row.slug)
      const depref = key.replace(/^(dj|mc|the)\s+/, '')
      if (depref && depref !== key && !map.has(depref)) map.set(depref, row.slug)
    })
  }
  /** Grafías / separaciones habituales en metadatos → slug canónico ya existente en BD */
  const extraKeysToSlug: [string, string][] = [
    ['defkline', 'deekline'],
    ['aqua sky', 'aquasky'],
    ['master blaster', 'aquasky-vs-masterblaster'],
    ['masterblaster', 'aquasky-vs-masterblaster'],
    ['master blaster aquasky', 'aquasky-vs-masterblaster'],
    ['aquasky vs masterblaster', 'aquasky-vs-masterblaster'],
    ['aquasky vs. masterblaster', 'aquasky-vs-masterblaster'],
    ['aquasky & masterblaster', 'aquasky-vs-masterblaster'],
    ['digital base', 'digital-base-andy-vibes'],
    ['andy vibes', 'digital-base-andy-vibes'],
    ['nitro (esp)', 'dj-nitro'],
    ['nitro esp', 'dj-nitro'],
    ['nitro spain', 'dj-nitro'],
  ]
  for (const [aliasNorm, slug] of extraKeysToSlug) {
    if (!map.has(aliasNorm)) map.set(aliasNorm, slug)
  }
  return map
}

/**
 * Variantes «A Skillz» / «A.Skillz» (inicial + punto vs espacio) tras normalize.
 * Solo aplica a nombres de una sola letra + resto, para no tocar casos tipo «st.».
 */
function alternateSingleInitialKey(n: string): string | undefined {
  const spaced = /^([a-z])\s+(.+)$/.exec(n)
  if (spaced) return `${spaced[1]}.${spaced[2]}`
  const dotted = /^([a-z])\.(.+)$/.exec(n)
  if (dotted) return `${dotted[1]} ${dotted[2]}`.replace(/\s+/g, ' ').trim()
  return undefined
}

/** Resuelve slug; prueba nombre normalizado y sin prefijo DJ/MC/The. */
export function resolveArtistSlug(
  displayName: string,
  slugByNormalizedName: Map<string, string>,
): string | undefined {
  const n = normalizeForEntityMatch(displayName)
  if (!n) return undefined
  if (slugByNormalizedName.has(n)) return slugByNormalizedName.get(n)
  const altInitial = alternateSingleInitialKey(n)
  if (altInitial && slugByNormalizedName.has(altInitial)) {
    return slugByNormalizedName.get(altInitial)
  }
  const stripped = n.replace(/^(dj|mc|the)\s+/, '')
  if (stripped !== n && slugByNormalizedName.has(stripped)) {
    return slugByNormalizedName.get(stripped)
  }
  if (stripped !== n) {
    const altStripped = alternateSingleInitialKey(stripped)
    if (altStripped && slugByNormalizedName.has(altStripped)) {
      return slugByNormalizedName.get(altStripped)
    }
  }
  return undefined
}

/**
 * Slot de cartel "A vs B" / "A b2b B" → nombres sueltos.
 * No parte "Cut & Run" ni otros dúos con `&`.
 */
/** Un "vs" / "b2b" / "ft." son varios nombres. "Cut & Run" se queda entero. */
export function splitLineupSlotNames(slot: string): string[] {
  const t = slot.trim()
  if (!t) return []
  return t
    .split(/\s+(?:vs\.?|versus|b2b|x|featuring|feat\.?|ft\.?)\s+/i)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Quita el billing entre paréntesis: "Anuschka (Special Birthday Set)" → "Anuschka". */
export function lineupCreditDisplayName(part: string): string {
  const t = part.trim()
  if (!t) return ''
  return t.replace(/\s*\([^)]*\)\s*$/g, '').trim() || t
}

/**
 * Cartel plano: un "vs" son dos nombres, sin duplicados, en orden.
 * "Cut & Run" se queda como un acto.
 */
export function flattenLineupArtistNames(slots: Iterable<string>): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const slot of slots) {
    for (const part of splitLineupSlotNames(slot)) {
      const display = lineupCreditDisplayName(part)
      const key = normalizeForEntityMatch(display)
      if (!key || seen.has(key)) continue
      seen.add(key)
      out.push(display)
    }
  }
  return out
}

/** Cuenta artistas del cartel, no filas: un "vs" son dos nombres. */
export function countLineupArtistNames(slots: Iterable<string>): number {
  return flattenLineupArtistNames(slots).length
}

/**
 * "A & B" en related_artists → dos nombres enlazables. No parte "Shut Up and Dance".
 */
export function splitRelatedArtistNames(relatedName: string): string[] {
  const t = relatedName.trim()
  if (!t) return []
  if (/\s&\s/.test(t)) {
    return t.split(/\s*&\s*/).map((s) => s.trim()).filter(Boolean)
  }
  return [t]
}

/**
 * Quita de `related_artists` cualquier segmento que coincida con un sello en BD
 * (evita que la IA o datos legacy mezclen sellos con artistas relacionados).
 */
export function filterRelatedArtistsExcludingLabels(
  relatedArtists: string[] | null | undefined,
  labelSlugByName: Map<string, string>,
): string[] {
  if (!relatedArtists?.length) return []
  const out: string[] = []
  for (const relatedName of relatedArtists) {
    const segments = splitRelatedArtistNames(relatedName)
    const artistOnly = segments.filter((seg) => {
      const key = normalizeForEntityMatch(seg)
      return key && !labelSlugByName.has(key)
    })
    if (artistOnly.length === 0) continue
    out.push(artistOnly.length === 1 ? artistOnly[0]! : artistOnly.join(' & '))
  }
  return out
}

const PAGE = 1000

export async function fetchAllArtistLinkRows(
  supabase: SupabaseClient<Database>,
): Promise<ArtistLinkRow[]> {
  const all: ArtistLinkRow[] = []
  let from = 0
  try {
    for (;;) {
      const { data, error } = await supabase
        .from('artists')
        .select('name, name_display, slug')
        .order('slug', { ascending: true })
        .range(from, from + PAGE - 1)
      if (error) throw new Error(error.message)
      if (!data?.length) break
      all.push(...(data as ArtistLinkRow[]))
      if (data.length < PAGE) break
      from += PAGE
    }
  } catch (err) {
    // El auto-enlazado de nombres es un extra: si la BD no responde (TLS local,
    // hipo de Supabase), la ficha se renderiza sin links en vez de dar 500.
    console.warn(
      '[artist-entity-match] fetchAllArtistLinkRows:',
      err instanceof Error ? err.message : err,
    )
  }
  return all
}
