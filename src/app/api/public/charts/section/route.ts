// ============================================
// OPTIMAL BREAKS — temas de una semana o un año de /charts
// La página pública solo pinta totales. Esto devuelve las filas al abrir
// el acordeón, o dónde abrir un ?play= / #chart-row- sin cargar el catálogo.
// `kind=vote` sirve las tandas de /votatus20 (todo el catálogo, sin ranking).
// ============================================

import { NextRequest, NextResponse } from 'next/server'
import { createCachedSupabase } from '@/lib/supabase-server'
import { PUBLIC_CHARTS_CACHE_TAG } from '@/lib/revalidate-public'
import {
  UNKNOWN_ARCHIVE_YEAR,
  loadArchiveYear,
  loadPickWeek,
  loadVoteBatch,
  locateChartTrack,
} from '@/lib/charts-sections'
import { VOTE_ERAS, VOTE_FORMATS, VOTE_SCENES } from '@/lib/saves-gate'

export const dynamic = 'force-dynamic'
// `kind=vote` en frío lee el índice del catálogo entero por cursor (ocho tramos a la vez).
export const maxDuration = 60

const WEEK = /^\d{4}-\d{2}-\d{2}$/
const ID = /^[0-9a-f-]{6,}$/i
const SEED = /^[A-Za-z0-9-]{1,64}$/

/** Lista separada por comas → solo valores conocidos. Sin parámetro, o con todos, no hay filtro. */
function voteList<T extends string>(raw: string | null, all: readonly T[]): T[] | null {
  if (raw === null) return null
  const wanted = new Set(raw.split(','))
  const picked = all.filter((value) => wanted.has(value))
  return picked.length === 0 || picked.length === all.length ? null : picked
}

function client() {
  return createCachedSupabase(300, [PUBLIC_CHARTS_CACHE_TAG])
}

/**
 * Caché de CDN (Vercel) para las respuestas públicas: la misma ventana que la
 * Data Cache (5 min) + servir copia caducada mientras se regenera. Antes la
 * respuesta no llevaba cabecera y cada apertura de acordeón invocaba la
 * función aunque los datos no hubieran cambiado.
 */
const PUBLIC_CACHE = { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }

function ok(body: unknown) {
  return NextResponse.json(body, { headers: PUBLIC_CACHE })
}

export async function GET(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get('kind') || ''
  try {
    if (kind === 'picks') {
      const week = (req.nextUrl.searchParams.get('week') || '').slice(0, 10)
      if (!WEEK.test(week)) return NextResponse.json({ error: 'week' }, { status: 400 })
      const tracks = await loadPickWeek(client(), week)
      return ok({ tracks })
    }
    if (kind === 'archive') {
      const year = req.nextUrl.searchParams.get('year') || ''
      if (year !== UNKNOWN_ARCHIVE_YEAR && !/^\d{4}$/.test(year)) {
        return NextResponse.json({ error: 'year' }, { status: 400 })
      }
      const rows = await loadArchiveYear(client(), year)
      return ok({ rows })
    }
    if (kind === 'locate') {
      const id = req.nextUrl.searchParams.get('id') || ''
      if (!ID.test(id)) return NextResponse.json({ error: 'id' }, { status: 400 })
      const target = await locateChartTrack(client(), id)
      return ok({ target })
    }
    // Urna de /votatus20: una tanda del catálogo, barajada con la semilla de la cuenta.
    // Sin CDN: la respuesta depende de la cuenta. Las lecturas de Supabase sí van cacheadas.
    if (kind === 'vote') {
      const sp = req.nextUrl.searchParams
      const seed = sp.get('seed') || ''
      const batch = Number(sp.get('batch') || 0)
      if (!Number.isInteger(batch) || batch < 0 || batch > 2000) {
        return NextResponse.json({ error: 'batch' }, { status: 400 })
      }
      const result = await loadVoteBatch(client(), {
        eras: voteList(sp.get('eras'), VOTE_ERAS),
        scenes: voteList(sp.get('scenes'), VOTE_SCENES),
        formats: voteList(sp.get('formats'), VOTE_FORMATS),
        q: (sp.get('q') || '').slice(0, 80),
        seed: SEED.test(seed) ? seed : 'anon',
        batch,
      })
      return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    return NextResponse.json({ error: 'kind' }, { status: 400 })
  } catch (err) {
    console.error('[charts/section]', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  }
}
