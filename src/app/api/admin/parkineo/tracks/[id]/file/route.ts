/**
 * Descarga del archivo original de un tema de Parkineo, solo admin.
 *
 * El archivo está en el bucket privado `parkineo-tracks`. Esta ruta no lo
 * copia (un WAV puede pesar 250 MB y Vercel corta la respuesta a 4,5 MB):
 * comprueba la sesión de admin y redirige a una URL firmada corta con
 * `download`, para que el navegador lo guarde con artista y título.
 * Vale en cola, publicado o descartado: el panel lo baja para mandárselo
 * a quien no entra aquí.
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { createServiceSupabase } from '@/lib/supabase-admin'
import {
  PARKINEO_TRACK_BUCKET,
  parkineoTrackDownloadName,
  parkineoTrackExtFromPath,
  parkineoTrackPathOwned,
} from '@/lib/parkineo-tracks'

export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TTL_SECONDS = 10 * 60

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request)
  if (!auth.ok) return auth.response

  const { id } = await ctx.params
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'No está' }, { status: 404 })

  const svc = createServiceSupabase()
  const { data: track, error } = await svc
    .from('parkineo_tracks')
    .select('id, user_id, artist_name, title, storage_path')
    .eq('id', id)
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!track?.storage_path || !parkineoTrackPathOwned(track.user_id, track.storage_path)) {
    return NextResponse.json({ error: 'No está' }, { status: 404 })
  }

  const filename = parkineoTrackDownloadName(
    track.artist_name,
    track.title,
    parkineoTrackExtFromPath(track.storage_path) || 'mp3',
  )
  const signed = await svc.storage
    .from(PARKINEO_TRACK_BUCKET)
    .createSignedUrl(track.storage_path, TTL_SECONDS, { download: filename })
  if (signed.error || !signed.data?.signedUrl) {
    return NextResponse.json({ error: 'No se ha podido abrir el archivo' }, { status: 404 })
  }

  const res = NextResponse.redirect(signed.data.signedUrl, 302)
  res.headers.set('Cache-Control', 'private, no-store')
  res.headers.set('X-Robots-Tag', 'noindex')
  return res
}
