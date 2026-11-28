// ============================================
// OPTIMAL BREAKS — Eventos vigentes (mapa de eventos y su anuncio)
// Una sola consulta para /events/map y para el anuncio de la cabecera de
// /events: misma URL de PostgREST, misma entrada en la Data Cache (5 min).
// ============================================

import { createCachedSupabase } from '@/lib/supabase-server'
import { fetchAllPages } from '@/lib/supabase-paginate'
import type { BreakEvent } from '@/types/database'

/**
 * Eventos cuyo inicio o fin cae de anteayer en adelante (día UTC). El margen
 * es a propósito: el corte exacto de «hoy» lo hace quien los pinta.
 */
export async function loadUpcomingEvents(): Promise<BreakEvent[]> {
  const cutoff = new Date()
  cutoff.setUTCDate(cutoff.getUTCDate() - 2)
  const from = cutoff.toISOString().slice(0, 10)
  const supabase = createCachedSupabase()
  return fetchAllPages<BreakEvent>((start, end) =>
    supabase
      .from('events')
      .select('*')
      .or(`date_start.gte.${from},date_end.gte.${from}`)
      .order('date_start', { ascending: false, nullsFirst: false })
      .order('id', { ascending: true })
      .range(start, end),
  )
}
