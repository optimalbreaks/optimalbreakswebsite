/**
 * Guion del reel de un artículo (8 nov 2026). Lo pide la cola de render del PC
 * (`fabrica.optimal_reel`) con la clave de servicio; no es una ruta pública.
 *
 * GET  → { spec }  (escenas al molde A · Fanzine, pista, audio firmado e imágenes reales).
 *        El guion se escribe una vez y se guarda en `blog_posts.reel_spec`; `?force=1` lo rehace.
 *        Mes: `molde: "super"` (2:30 por listas: cifras, artistas y sellos en barras, votados y escuchados con su top 3; en directo).
 *        Trimestre: `molde: "carta"` (los 20 más escuchados). Ninguno pasa por OpenAI.
 *        Los dos tienen botón FÁBRICA: con sesión de admin, GET da el estado y POST `{ status: "pedir" }` lo encarga.
 * POST → { status, url? } marca `reel_status` / `reel_url` cuando el MP4 está subido o falló.
 *
 * Artículo del día (22 dic 2026): slug `dia-AAAA-MM-DD`. No es una fila de `blog_posts`;
 * su estado vive en `day_reels` (migración 125). Con la clave de servicio, igual que arriba:
 * GET da el guion `molde: "super"` (E · Súper, la selección del día tema a tema; cada tema
 * arranca en el trozo elegido al guardarlo, si lo hay) y POST marca el estado. Con sesión de admin: GET da solo el estado y POST `{ status: "pedir" }` lo encarga.
 * GET `?caption=1` (clave de servicio) → { caption, source }: el pie de Instagram del día, el
 * mismo que copia la R. La fábrica lo guarda en `INSTAGRAM.txt`, al lado del MP4.
 *
 * Página fija (29 dic 2026): slug `concurso`. Estado en `page_reels` (migración 129). El guion lo escribe la
 * fábrica con la foto del concurso en ese momento; aquí el admin lo pide (POST `{ status: "pedir" }`) y mira
 * cómo va (GET), y la fábrica apunta el resultado con la clave de servicio. GET `?caption=1` (admin) da el
 * pie que copia la R: clasificación viva y los @ de las fichas.
 *
 * Evento de la agenda (30 dic 2026): slug `evento-<slug>`. Misma tabla `page_reels`. El guion lo escribe la
 * fábrica. GET `?caption=1` (admin) da el pie de la R: fecha, sitio, cartel y los @ de las fichas.
 *
 * Un tema suelto (22 dic 2026): slug `tema-<id de chart_featured_tracks>`. Su estado vive en
 * `track_reels` (migración 128). La cola del PC lo encarga sola cuando una cuenta admin guarda
 * (+) el tema, después de que el admin elija el trozo de 30 s. Con la clave de servicio, GET da
 * el guion `molde: "super"`, `kind: "tema"` (G · Tema, 30 s, con `desde` si hay trozo elegido) y
 * POST marca el estado. Con sesión de admin, POST `{ status: "pedir" }` lo vuelve a encargar
 * (otro trozo, o el tema se guarda otra vez). Con sesión de admin o de artista reclamado, GET da
 * { status, url }: la R del tema baja ese MP4 ya hecho.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, requireAdminOrClaimedArtist } from '@/lib/admin-auth'
import { createServiceSupabase, fetchAllRows } from '@/lib/supabase-admin'
import { isGpt5Family, openAiChatCompletionsBody, resolveOpenAiModel } from '@/lib/openai-editorial'
import { attachOnSiteFullAudio } from '@/lib/track-canonical-key'
import { isGiftDownloadTrack } from '@/lib/gift-download'
import { MIN_RELEASE_DAY, getFortnightLive, getPeriodStats, loadDayReleases, rankDayReelTracks } from '@/lib/fortnight-live'
import { buildParkineoContestReelCaption } from '@/lib/parkineo-contest-board'
import { flattenLineupArtistNames, normalizeForEntityMatch } from '@/lib/artist-entity-match'
import { DAY_MAX_TRACKS, DAY_REEL_SEC, dayStampLines, dayTrackSeconds, monthReelPlan, monthStampLines, monthStampName } from '@/lib/page-reel-design'
import { aiShareCaption, buildPageVideoCaption, captionWithMentions, dayReelTense, instagramMention, lastShareCaptionSource } from '@/lib/share-caption'
import { releaseBadge } from '@/lib/share-track'
import type { BeatportTopTrack, ChartFeaturedTrack, EventScheduleSlot, EventStage, FortnightDigest, FortnightDigestTrack } from '@/types/database'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const SITE = 'https://www.optimalbreaks.com'
const AUDIO_TTL_S = 6 * 60 * 60
const TOTAL_S = 60
const TIPOS = ['gancho', 'cita', 'dato', 'artista', 'tema'] as const

type Escena = Record<string, unknown> & { tipo: string; seg: number }
type Imagen = { url: string; que: string }

function serviceKey(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || ''
}

function authorized(req: NextRequest): boolean {
  const key = serviceKey()
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!key || !got) return false
  const a = Buffer.from(key)
  const b = Buffer.from(got)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Misma firma que `/api/audio/[file]`: la fábrica baja el MP3 sin pasar por la web. */
function signedAudioUrl(path: string): string {
  const file = path.split('/').pop() || ''
  const secret = process.env.AUDIO_STREAM_SECRET || serviceKey()
  const exp = Math.floor(Date.now() / 1000) + AUDIO_TTL_S
  const s = createHmac('sha256', secret).update(`${file}:${exp}`).digest('base64url')
  return `${SITE}/api/audio/${file}?e=${exp}&s=${s}`
}

function plain(html: string): string {
  return (html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function txt(v: unknown, max: number): string {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : typeof v === 'number' ? String(v) : ''
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const sp = cut.lastIndexOf(' ')
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:–-]+$/, '')
}

function trackTitle(t: BeatportTopTrack): string {
  const mix = (t.mix_name || '').trim()
  return mix && !/^original mix$/i.test(mix) ? `${t.title} (${mix})` : t.title
}

function artistNames(t: BeatportTopTrack): string[] {
  return (t.artists || []).map((a) => (a?.name || '').trim()).filter(Boolean)
}

/** Beatport sirve la carátula a 250 px en el JSONB; en el reel va a casi 600. */
function bigArt(url: string | null | undefined): string | null {
  return url ? url.replace(/\/image_size\/\d+x\d+\//, '/image_size/1400x1400/') : null
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function loadMaterial(slug: string) {
  const supabase = createServiceSupabase()
  const { data: post, error } = await supabase
    .from('blog_posts')
    .select('slug, title_es, excerpt_es, content_es, category, tags, image_url, published_at, beatport_tracks, beatport_release_url, reel_spec, reel_status, reel_url')
    .eq('slug', slug)
    .maybeSingle()
  if (error || !post) return null
  const p = post as Record<string, unknown>

  let tracks = (Array.isArray(p.beatport_tracks) ? p.beatport_tracks : []) as BeatportTopTrack[]
  const { data: fullRows } = await supabase
    .from('chart_featured_tracks')
    .select('id, title, mix_name, artists, link_url, full_audio_url')
    .not('full_audio_url', 'is', null)
  if (fullRows?.length && tracks.length) {
    tracks = attachOnSiteFullAudio(
      tracks,
      (fullRows as Array<Record<string, unknown>>).map((r) => ({
        id: String(r.id),
        title: (r.title as string) || null,
        mix_name: (r.mix_name as string) || null,
        artists: r.artists,
        link_url: (r.link_url as string) || null,
        full_audio_url: (r.full_audio_url as string) || null,
        chartKind: 'featured',
      })),
    )
  }

  const main =
    tracks.find((t) => isGiftDownloadTrack(t.full_audio_url)) ||
    tracks.find((t) => t.full_audio_url) ||
    tracks.find((t) => t.sample_url) ||
    null

  const text = plain(String(p.content_es || ''))
  const imagenes: Imagen[] = []
  const push = (url: unknown, que: string) => {
    const raw = typeof url === 'string' ? url.trim() : ''
    const u = /^\/[^/]/.test(raw) ? `${SITE}${raw}` : raw
    if (/^https:\/\//.test(u) && !imagenes.some((i) => i.url === u)) imagenes.push({ url: u, que })
  }
  push(p.image_url, 'portada del artículo')
  for (const t of tracks.slice(0, 8)) {
    push(bigArt(t.artwork_url), `carátula del tema «${trackTitle(t)}» de ${artistNames(t).join(', ')}${t.release_year ? ` (${t.release_year})` : ''}`)
  }

  const { data: allArtists } = await fetchAllRows<{ name: string; image_url: string | null; country: string | null }>((from, to) =>
    supabase.from('artists').select('name, image_url, country').order('slug').range(from, to),
  )
  const credited = new Set(tracks.flatMap(artistNames).map((n) => n.toLowerCase()))
  // Una mención de pasada (un nombre en una lista) no merece foto: acreditado, en el titular o nombrado dos veces.
  const head = `${p.title_es || ''} ${p.excerpt_es || ''}`
  const veces = (name: string, s: string) => (s.match(new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(name)}(?=[^\\p{L}\\p{N}]|$)`, 'giu')) || []).length
  const artistas = (allArtists || [])
    .filter((a) => a.name && a.name.length >= 3)
    .filter((a) => credited.has(a.name.toLowerCase()) || veces(a.name, head) > 0 || veces(a.name, text) >= 2)
    .slice(0, 8)
  for (const a of artistas) push(a.image_url, `foto del artista ${a.name}`)

  const labelNames = Array.from(new Set(tracks.map((t) => (t.label || '').trim()).filter(Boolean))).slice(0, 4)
  const { data: labels } = labelNames.length
    ? await supabase.from('labels').select('name, image_url').in('name', labelNames)
    : { data: [] as Array<{ name: string; image_url: string | null }> }
  for (const l of labels || []) push(l.image_url, `logo del sello ${l.name}`)

  const gratis = main && isGiftDownloadTrack(main.full_audio_url) ? 'descarga' : main?.full_audio_url ? 'stream' : null
  const audio = main?.full_audio_url
    ? { kind: 'full', path: main.full_audio_url, src: signedAudioUrl(main.full_audio_url) }
    : main?.sample_url
      ? { kind: 'sample', path: null, src: main.sample_url }
      : null

  return {
    supabase,
    post: p,
    text,
    tracks,
    main,
    artistas,
    labels: labels || [],
    imagenes,
    gratis,
    audio,
  }
}

type Material = NonNullable<Awaited<ReturnType<typeof loadMaterial>>>

function cierre(m: Material): Escena {
  const titulo = m.gratis === 'descarga' ? 'DESCÁRGALO GRATIS' : m.gratis === 'stream' ? 'ESCÚCHALO ENTERO' : 'LÉELO ENTERO'
  const sub = m.gratis ? 'GRATIS EN OPTIMALBREAKS.COM' : 'EN OPTIMALBREAKS.COM'
  return { tipo: 'cierre', seg: 8, titulo, sub }
}

function fallbackEscenas(m: Material): Escena[] {
  const p = m.post
  const cover = m.imagenes[0]?.url
  const out: Escena[] = [
    { tipo: 'gancho', seg: 6, kicker: txt(String(p.category || 'blog').toUpperCase(), 24), titulo: txt(String(p.title_es || '').toUpperCase(), 60), sub: txt(p.excerpt_es, 90), imagen: cover },
  ]
  for (const a of m.artistas.filter((x) => x.image_url).slice(0, 2)) {
    out.push({ tipo: 'artista', seg: 9, nombre: a.name.toUpperCase(), lugar: txt(a.country, 24).toUpperCase(), frase: '', dato: '', imagen: a.image_url })
  }
  if (m.main) {
    const fichas = [m.main.label && `SELLO · ${m.main.label}`, m.main.bpm && `${m.main.bpm} BPM`, m.main.key && `TONO · ${m.main.key}`]
      .filter(Boolean)
      .map((f) => txt(String(f).toUpperCase(), 28))
    out.push({ tipo: 'tema', seg: 9, ano: m.main.release_year || '', titulo: txt(m.main.title.toUpperCase(), 40), sub: txt(artistNames(m.main).join(' × '), 50), fichas, imagen: bigArt(m.main.artwork_url) || cover })
  }
  out.push(cierre(m))
  return out
}

const SYSTEM = `Eres el editor de vídeo de Optimal Breaks, web de breakbeat. Conviertes un artículo del blog en el guion de un reel vertical de 60 segundos, sin voz: solo textos grandes sobre imágenes y la música del tema.
Devuelve JSON: {"escenas":[...]} con 5 a 7 escenas, en español de España. La primera es "gancho". No escribas la escena de cierre: la pone el sistema.
Tipos y campos (respeta los límites de caracteres):
- gancho: kicker (≤22, mayúsculas, p. ej. "EXCLUSIVA" o "HISTORIA"), titulo (≤40, mayúsculas, golpe de efecto), sub (≤60), imagen.
- cita: ano (año o ""), titulo (≤30, mayúsculas), texto (≤90, contexto), cita (≤110, frase literal del artículo o de alguien citado en él, sin comillas), imagen.
- dato: ano (año o ""), titulo (≤30, mayúsculas), lineas (2 o 3 frases completas de ≤42 con datos concretos; nunca a medias), imagen (opcional: logo del sello o carátula de la que hable, si no se ha usado).
- artista: nombre (≤24, mayúsculas), lugar (≤24, mayúsculas, ciudad o país), frase (≤64), dato (≤56), imagen (su foto si está en la lista).
- tema: ano, titulo (≤36, mayúsculas, el nombre del tema), sub (≤50, artistas), fichas (2 o 3 de ≤20: sello, BPM, año, versión), imagen (su carátula).
Reglas:
- Solo hechos del artículo o de los datos. No inventes años, lugares, cifras ni citas. Si no sabes el año, "".
- Cuenta una historia de menos a más: gancho → contexto o historia → quién lo hace → el detalle que sorprende. Cada escena aporta algo nuevo: nunca repitas un dato, una idea ni un titular de otra escena.
- Que el tema esté entero, gratis o descargable ya lo dicen el casete fijo y el cierre: no gastes ninguna escena en eso (el gancho puede nombrarlo una vez, como mucho).
- Si el artículo trata de un solo tema, no hagas escena "tema": el gancho y el casete ya lo presentan.
- El casete fijo enseña siempre título y artistas del tema que suena: no los repitas como dato, ni su BPM ni su duración.
- Los titulares dicen algo ("RUSIA Y CÁDIZ", "NOMINADO EN 2008"), nunca son rótulos vacíos como "EL DETALLE FINAL", "DATOS" o "CURIOSIDADES".
- imagen: copia tal cual una URL de la lista y que enseñe lo que dice la escena. Escena de un artista → su foto. Escena de un tema o un disco → su carátula. Una foto de artista nunca ilustra a otra persona ni a un tema. Cada imagen, una sola vez en todo el reel.
- Escena "artista" solo si su foto está en la lista; si no hay foto, cuenta lo suyo en una escena "dato".
- pie (opcional en cita, dato y tema, ≤24, mayúsculas): pie de foto cuando la imagen no es exactamente lo que dice la escena, p. ej. una escena de 2007 con la carátula de la reedición de 2020 → "REEDICIÓN DE 2020".
- Frases cortas, de cartel de fanzine. Nada de hashtags ni emojis.`

async function llmEscenas(m: Material): Promise<{ escenas: Escena[]; model: string } | null> {
  const key = process.env.OPENAI_API_KEY
  if (!key) return null
  const p = m.post
  const datos = {
    titulo: p.title_es,
    entradilla: p.excerpt_es,
    categoria: p.category,
    etiquetas: p.tags,
    tema_que_suena: m.main
      ? { titulo: trackTitle(m.main), artistas: artistNames(m.main), sello: m.main.label, bpm: m.main.bpm, ano: m.main.release_year, gratis: m.gratis }
      : null,
    otros_temas: m.tracks.slice(0, 8).map((t) => `${trackTitle(t)} — ${artistNames(t).join(', ')} (${t.label || ''}${t.release_year ? `, ${t.release_year}` : ''})`),
    artistas: m.artistas.map((a) => ({ nombre: a.name, pais: a.country })),
    imagenes: m.imagenes,
  }
  const user = `Datos:\n${JSON.stringify(datos)}\n\nArtículo:\n${m.text.slice(0, 9000)}`
  const model = resolveOpenAiModel('OPENAI_BLOG_REEL_MODEL')
  const payload = openAiChatCompletionsBody({
    model,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: user },
    ],
    responseFormat: { type: 'json_object' },
    maxCompletionTokens: 6000,
    temperature: 0.7,
  })
  if (isGpt5Family(model)) payload.reasoning_effort = 'low'
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(90_000),
    })
    if (!res.ok) {
      console.error('[blog-reel] OpenAI', res.status, (await res.text()).slice(0, 300))
      return null
    }
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    const raw = JSON.parse(j.choices?.[0]?.message?.content || '{}') as { escenas?: unknown }
    const escenas = normalizar(Array.isArray(raw.escenas) ? raw.escenas : [], m)
    return escenas.length >= 3 ? { escenas, model } : null
  } catch (err) {
    console.error('[blog-reel]', err)
    return null
  }
}

/** Recorta textos, valida imágenes contra la lista real y reparte los 60 s. */
function normalizar(list: unknown[], m: Material): Escena[] {
  const urls = new Set(m.imagenes.map((i) => i.url))
  const cover = m.imagenes[0]?.url
  const pic = (v: unknown) => (typeof v === 'string' && urls.has(v.trim()) ? v.trim() : cover)
  const up = (v: unknown, n: number) => txt(v, n).toUpperCase()
  const ano = (v: unknown) => (/^\d{4}$/.test(String(v ?? '').trim()) ? String(v).trim() : '')
  const pie = (v: unknown) => (txt(v, 24) ? { pie: up(v, 24) } : {})
  const out: Escena[] = []
  for (const it of list) {
    if (!it || typeof it !== 'object') continue
    const e = it as Record<string, unknown>
    const tipo = String(e.tipo || '')
    if (!(TIPOS as readonly string[]).includes(tipo)) continue
    if (tipo === 'gancho' && out.length) continue
    if (tipo === 'gancho') out.push({ tipo, seg: 0, kicker: up(e.kicker, 22), titulo: up(e.titulo, 44), sub: txt(e.sub, 70), imagen: pic(e.imagen) })
    else if (tipo === 'cita') {
      const cita = txt(String(e.cita || '').replace(/^[«"“']+|[»"”']+$/g, ''), 110)
      if (cita) out.push({ tipo, seg: 0, ano: ano(e.ano), titulo: up(e.titulo, 30), texto: txt(e.texto, 90), cita, imagen: pic(e.imagen), ...pie(e.pie) })
    } else if (tipo === 'dato') {
      const lineas = (Array.isArray(e.lineas) ? e.lineas : []).map((l) => txt(l, 60)).filter(Boolean).slice(0, 3)
      if (lineas.length) out.push({ tipo, seg: 0, ano: ano(e.ano), titulo: up(e.titulo, 30), lineas, ...(e.imagen ? { imagen: pic(e.imagen), ...pie(e.pie) } : {}) })
    } else if (tipo === 'artista') {
      const nombre = up(e.nombre, 24)
      if (nombre) out.push({ tipo, seg: 0, nombre, lugar: up(e.lugar, 24), frase: txt(e.frase, 80), dato: txt(e.dato, 70), imagen: pic(e.imagen) })
    } else if (tipo === 'tema') {
      const fichas = (Array.isArray(e.fichas) ? e.fichas : []).map((f) => up(f, 24)).filter(Boolean).slice(0, 3)
      out.push({ tipo, seg: 0, ano: ano(e.ano), titulo: up(e.titulo, 36), sub: txt(e.sub, 50), fichas, imagen: pic(e.imagen), ...pie(e.pie) })
    }
    if (out.length >= 7) break
  }
  if (!out.length || out[0].tipo !== 'gancho') return []
  const que = new Map(m.imagenes.map((i) => [i.url, i.que]))
  const usadas = new Set<string>()
  for (const e of out) {
    const u = typeof e.imagen === 'string' ? e.imagen : ''
    const mala = !u || usadas.has(u) || (e.tipo === 'artista' && !String(que.get(u) || '').startsWith('foto del artista'))
    if (mala && e.tipo !== 'gancho') delete e.imagen
    else if (u) usadas.add(u)
  }
  return repartir([...out, cierre(m)])
}

function repartir(escenas: Escena[]): Escena[] {
  const mid = escenas.length - 2
  const resto = TOTAL_S - 6 - 8
  const base = mid > 0 ? Math.floor(resto / mid) : 0
  let extra = mid > 0 ? resto - base * mid : 0
  return escenas.map((e, i) => {
    if (i === 0) return { ...e, seg: 6 }
    if (i === escenas.length - 1) return { ...e, seg: 8 + (mid > 0 ? 0 : resto) }
    const seg = base + (extra > 0 ? 1 : 0)
    if (extra > 0) extra--
    return { ...e, seg }
  })
}

/** Arranque que el admin eligió al guardar cada tema (`featured:<id>`). Sin fila, la fábrica toma el de más energía. */
async function trackSegmentStarts(
  sb: ReturnType<typeof createServiceSupabase>,
  ids: Array<string | null | undefined>,
): Promise<Map<string, number>> {
  const keys = [...new Set(ids.filter((id): id is string => !!id).map((id) => `featured:${id}`))]
  const out = new Map<string, number>()
  if (!keys.length) return out
  const { data } = await sb.from('share_segment_starts').select('key, start_sec').in('key', keys)
  for (const row of data ?? []) {
    const start = Number(row.start_sec)
    if (row.key && Number.isFinite(start) && start >= 0) out.set(String(row.key), start)
  }
  return out
}

function startOfTrack(starts: Map<string, number>, id: string | null | undefined): number | null {
  if (!id) return null
  const start = starts.get(`featured:${id}`)
  return start != null ? start : null
}

function cartaAudio(src: string | null | undefined): string | null {
  if (!src) return null
  if (src.startsWith('/api/audio/') && !src.includes('?')) return signedAudioUrl(src)
  if (src.startsWith('/')) return `${SITE}${src}`
  if (src.startsWith('https://')) return src
  return null
}

function cartaTitle(t: FortnightDigestTrack): string {
  const mix = (t.mix_name || '').trim()
  if (mix && !/^original mix$/i.test(mix) && !t.title.toLowerCase().includes(mix.toLowerCase())) {
    return `${t.title} (${mix})`
  }
  return t.title
}

/** Mes: el súper de 2:30 con sus listas. Trimestre (o un mes con menos de 10 temas): el minuto y medio. */
async function cartaSpec(slug: string) {
  const supabase = createServiceSupabase()
  const { data, error } = await supabase
    .from('blog_posts')
    .select('slug, published_at, digest, reel_status, reel_url')
    .eq('slug', slug)
    .maybeSingle()
  if (error || !data) return null
  const digest = data.digest as FortnightDigest | null
  if (!digest || (digest.kind !== 'mes' && digest.kind !== 'trimestre')) return undefined
  const kind = digest.kind
  const live = await getFortnightLive(digest.from, digest.until, 20, {
    slug,
    publishedAt: (data.published_at as string | null) ?? null,
  })
  const played = (live?.played?.length ? live.played : digest.played || []).slice(0, 20)
  if (!played.length) return NextResponse.json({ error: 'sin temas' }, { status: 422 })
  const starts = await trackSegmentStarts(supabase, played.map((t) => t.featured_id))
  if (kind === 'mes' && played.length >= 10) {
    return NextResponse.json({
      spec: await monthSuperSpec(supabase, slug, (data.published_at as string | null) ?? null, digest, live, played, starts),
      reel_status: data.reel_status ?? null,
      reel_url: data.reel_url ?? null,
    })
  }
  const temas = played.map((t) => {
    const audio = cartaAudio(t.audio_src)
    const desde = startOfTrack(starts, t.featured_id)
    return {
      titulo: cartaTitle(t),
      artistas: t.artists,
      portada: t.artwork_url ? (t.artwork_url.startsWith('/') ? `${SITE}${t.artwork_url}` : (bigArt(t.artwork_url) || t.artwork_url)) : null,
      audio,
      bpm: t.bpm || 0,
      completo: !!t.audio_src && t.audio_src.startsWith('/api/audio/') && !t.audio_src.includes('?'),
      ...(desde != null ? { desde } : {}),
    }
  })
  const plan = monthReelPlan(temas.length, (i) => !!temas[i]?.audio)
  const name = monthStampName(digest.from, true)
  const lineas = kind === 'mes' ? monthStampLines(true, name) : ['EL', 'BREAKBEAT', 'DEL', 'TRIMESTRE']
  const barra = kind === 'mes' ? `EL BREAKBEAT DEL MES DE ${name}` : 'EL BREAKBEAT DEL TRIMESTRE'
  const cierre = temas.length > 1 ? `LOS ${temas.length}, EN LA WEB` : 'EN LA WEB'
  return NextResponse.json({
    spec: {
      molde: 'carta',
      slug,
      lang: 'es',
      kind,
      lineas,
      barra,
      cierre,
      total: plan.total,
      titulo: 6,
      ficha: 10,
      tira: plan.run,
      cabezas: plan.leaders,
      temas,
      slots: plan.slots.map((s) => ({
        i: s.i,
        at: s.at,
        seconds: s.seconds,
        ...(s.echo != null ? { echo: s.echo } : {}),
      })),
      rotulos: plan.slots.map((s) => ({
        at: s.at,
        seconds: s.seconds,
        titulo: temas[s.i]?.titulo || '',
        artistas: temas[s.i]?.artistas || '',
      })),
    },
    reel_status: data.reel_status ?? null,
    reel_url: data.reel_url ?? null,
  })
}

// ── Artículo del día: `dia-AAAA-MM-DD` ────────────────────────────────────────

const DAY_GANCHO_S = 5.3
const DAY_CIERRE_S = 6
/** Un pedido que lleva más de esto en cola se puede volver a pedir (PC apagado, encargo perdido). */
const DAY_REORDER_MS = 30 * 60 * 1000
const NO_STORE = { 'Cache-Control': 'private, no-store' }

function dayOfSlug(slug: string): string | null {
  const m = /^dia-(\d{4}-\d{2}-\d{2})$/.exec(slug)
  if (!m || Number.isNaN(Date.parse(`${m[1]}T12:00:00Z`))) return null
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  return m[1] >= MIN_RELEASE_DAY && m[1] <= today ? m[1] : null
}

/** Mismo tempo de trabajo que la fábrica (`_tempo`): Beatport da algunos temas a medio tempo. */
function workTempo(bpm: number | null | undefined): number {
  let b = Number(bpm) || 0
  if (b <= 0) return 0
  while (b < 70) b *= 2
  while (b > 200) b /= 2
  return b
}

/** Los mismos temas y el mismo orden que el reel del navegador (`dayReelOf` en la página del día). */
async function dayMaterial(day: string) {
  const sb = createServiceSupabase()
  const { picks, rest } = await loadDayReleases(sb, day)
  const ranked = picks.length > 1 ? await rankDayReelTracks(picks) : picks
  const sounding = (ranked.length ? ranked : rest).slice(0, DAY_MAX_TRACKS)
  // La selección entera, sin orden: un voto que mueve el puesto no obliga a rehacer el vídeo.
  const chosen = (picks.length ? picks : sounding).map((t) => t.featured_id || t.external_url || t.title).sort()
  const key = createHash('sha1').update(chosen.join('\n')).digest('hex').slice(0, 16)
  return { sb, picks, rest, sounding, ranked, key }
}

type DayMaterial = Awaited<ReturnType<typeof dayMaterial>>

/**
 * Guion E · Súper del día, tema a tema (`orden: "sube"`). Cada tema suena lo mismo que en el
 * reel del navegador (`dayTrackSeconds`: 20 s, o 2:30 a repartir) y sus bloques duran compases
 * enteros. El primero cubre el sello y su ficha; el último, su ficha y el cierre. Un tema sin
 * audio enseña su ficha mientras sigue sonando el anterior: la fábrica no monta un megamix
 * con un tema mudo.
 */
function daySuperSpec(day: string, m: DayMaterial, starts: Map<string, number> = new Map()) {
  const temas = m.sounding.map((t) => ({
    titulo: cartaTitle(t),
    artistas: t.artists,
    sello: t.label || '',
    escuchas: 0,
    portada: t.artwork_url ? (t.artwork_url.startsWith('/') ? `${SITE}${t.artwork_url}` : (bigArt(t.artwork_url) || t.artwork_url)) : null,
    audio: cartaAudio(t.audio_src),
    bpm: t.bpm || 0,
  }))
  const desdeDe = m.sounding.map((t) => startOfTrack(starts, t.featured_id))
  const n = temas.length
  const audible = temas.flatMap((t, i) => (t.audio ? [i] : []))
  const voice = (i: number): number | null => {
    if (!audible.length) return null
    const before = audible.filter((k) => k <= i)
    return before.length ? before[before.length - 1] : audible[0]
  }
  const barOf = (i: number | null) => {
    const tempo = i == null ? 0 : workTempo(temas[i].bpm)
    return tempo ? 240 / tempo : 0
  }

  type Block = { tipo: string; i?: number; audio: number | null; bars: number; bar: number; seg: number; cinta?: string }
  const block = (tipo: string, sec: number, sounds: number | null, extra: { i?: number; cinta?: string } = {}, minBars = 2): Block => {
    const bar = barOf(sounds)
    const bars = bar ? Math.max(minBars, Math.round(sec / bar)) : 0
    return { tipo, ...extra, audio: sounds, bars, bar, seg: bar ? bars * bar : sec }
  }

  const selection = m.picks.length > 0
  const pickCount = m.picks.length
  const outCount = m.picks.length + m.rest.length
  const heard = dayTrackSeconds(n)
  const cinta = selection ? 'SELECCIÓN DEL DÍA' : undefined
  // El sello va solo el primer compás y las dos cintas entran en el segundo y el tercero: mínimo 3.
  const blocks: Block[] = [block('gancho', DAY_GANCHO_S, voice(0), {}, 3)]
  temas.forEach((_, i) => {
    const card = heard - (i === 0 ? DAY_GANCHO_S : 0) - (i === n - 1 ? DAY_CIERRE_S : 0)
    const sounds = voice(i)
    if (card >= 12) {
      // Ficha en papel y, a media canción, la carátula a pantalla completa: el tema no se queda 20 s quieto.
      blocks.push(block(i % 2 ? 'rafaga' : 'ficha', card * 0.45, sounds, { i }))
      blocks.push(block('podio', card * 0.55, sounds, { i, cinta }))
    } else {
      blocks.push(block(i === 0 ? 'podio' : i % 2 ? 'rafaga' : 'ficha', Math.max(4, card), sounds, { i, ...(i === 0 ? { cinta } : {}) }))
    }
  })
  const length = () => blocks.reduce((s, b) => s + b.seg, 0) + DAY_CIERRE_S
  // El artículo no pasa de 2:30: se quita un compás al bloque más largo hasta que quepa.
  for (let guard = 0; guard < 60 && length() > DAY_REEL_SEC; guard++) {
    const longest = blocks.slice(1).filter((b) => b.bars > 2).sort((a, b) => b.seg - a.seg)[0]
    if (!longest) break
    longest.bars -= 1
    longest.seg = longest.bars * longest.bar
  }

  const when = dayReelTense(day, true).when
  const year = day.slice(0, 4)
  const releases = outCount === 1 ? 'LANZAMIENTO' : 'LANZAMIENTOS'
  return {
    molde: 'super',
    slug: `dia-${day}`,
    lang: 'es',
    kind: 'dia',
    orden: 'sube',
    total: Math.round(length() * 1000) / 1000,
    barra: `EL BREAKBEAT DEL DÍA · ${when} DE ${year}`,
    lineas: dayStampLines(true, day),
    gancho: [
      outCount === 1 ? 'UN LANZAMIENTO' : `${outCount} LANZAMIENTOS EN UN DÍA`,
      selection
        ? (pickCount > n ? `SUENAN ${n} DE LOS ${pickCount} ELEGIDOS` : n === 1 ? 'ESTE ES EL ELEGIDO' : `ESTOS ${n}, LOS ELEGIDOS`)
        : (n === 1 ? 'Y SUENA AQUÍ' : `AQUÍ SUENAN ${n}`),
    ],
    cifras: [],
    marquesina: [
      selection ? 'SELECCIÓN OPTIMAL BREAKS' : 'LANZAMIENTOS DEL DÍA',
      `${when} · ${outCount} ${releases}`,
    ],
    cierre: {
      titulo: n === 1
        ? 'ESCÚCHALO EN LA WEB'
        : `LOS ${selection ? pickCount : Math.max(outCount, n)}, EN LA WEB`,
      url: 'OPTIMALBREAKS.COM',
      pie: 'ENLACE EN LA BIO',
      ...(n === 1 ? { unica: true } : {}),
    },
    temas,
    bloques: (() => {
      const seen = new Set<number>()
      const withStart = (audio: number | null, rest: Record<string, unknown>) => {
        const desde = audio != null ? desdeDe[audio] : null
        const first = audio != null && !seen.has(audio)
        if (first && audio != null) seen.add(audio)
        return { ...rest, ...(first && desde != null ? { desde } : {}) }
      }
      return [
        ...blocks.map((b) => withStart(b.audio, {
          tipo: b.tipo,
          ...(b.i != null ? { i: b.i } : {}),
          seg: Math.round(b.seg * 1000) / 1000,
          // Sin `audio`, suena el tema de la ficha. `null` = bloque mudo (ningún tema del día tiene audio).
          ...(b.audio !== b.i ? { audio: b.audio } : {}),
          ...(b.cinta ? { cinta: b.cinta } : {}),
        })),
        withStart(voice(n - 1), { tipo: 'cierre', audio: voice(n - 1) }),
      ]
    })(),
  }
}

async function dayRow(m: DayMaterial, day: string) {
  const { data } = await m.sb
    .from('day_reels')
    .select('reel_status, reel_url, picks_key, reel_updated_at')
    .eq('day', day)
    .maybeSingle()
  return data
}

/** La fábrica pide el guion. Se apunta con qué selección se graba. */
async function dayFactoryGet(day: string) {
  const m = await dayMaterial(day)
  if (!m.sounding.length) return NextResponse.json({ error: 'sin temas' }, { status: 422 })
  const row = await dayRow(m, day)
  const { error } = await m.sb.from('day_reels').upsert({ day, picks_key: m.key }, { onConflict: 'day' })
  if (error) console.error('[blog-reel] day_reels', error.message)
  const starts = await trackSegmentStarts(m.sb, m.sounding.map((t) => t.featured_id))
  return NextResponse.json({
    spec: daySuperSpec(day, m, starts),
    reel_status: row?.reel_status ?? null,
    reel_url: row?.reel_url ?? null,
  })
}

const DAY_MONTHS_SHORT = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

/**
 * El pie de Instagram del reel del día, para que la fábrica lo deje en `INSTAGRAM.txt` junto al
 * MP4. Es el mismo camino que la R del artículo (`makeCaption` en `ShareButtons.tsx`): mismo
 * contexto, mismo redactor (`/api/admin/share-caption`), misma plantilla si no contesta, los @
 * de toda la selección y los hashtags al final. Cada llamada lo escribe de nuevo.
 */
async function dayCaptionGet(day: string, origin: string) {
  const m = await dayMaterial(day)
  if (!m.sounding.length) return NextResponse.json({ error: 'sin temas' }, { status: 422 })
  const url = `${SITE}/es/topreleases/dia/${day}`
  const tense = dayReelTense(day, true)
  const date = `${Number(day.slice(8, 10))} ${DAY_MONTHS_SHORT[Number(day.slice(5, 7)) - 1] || ''} ${day.slice(0, 4)}`
  const picks = m.sounding.map((t) => ({ title: cartaTitle(t), artists: t.artists, label: t.label || '' }))
  const selected = (m.ranked.length ? m.ranked : m.sounding).map((t) => ({
    title: cartaTitle(t),
    artists: t.artists,
    label: t.label || '',
  }))
  const outCount = m.picks.length + m.rest.length
  // Carátulas del cierre del reel del navegador: temas del día fuera de la selección, sin repetir.
  const usedArt = new Set(m.sounding.map((t) => t.artwork_url).filter(Boolean))
  const alsoOut = (m.picks.length ? m.rest : m.rest.slice(m.sounding.length))
    .filter((t) => {
      if (!t.artwork_url || usedArt.has(t.artwork_url)) return false
      usedArt.add(t.artwork_url)
      return true
    })
    .slice(0, 8).length
  const caption = await aiShareCaption({
    kind: 'day',
    platform: 'instagram',
    lang: 'es',
    url,
    endpoint: `${origin}/api/admin/share-caption`,
    headers: { Authorization: `Bearer ${serviceKey()}` },
    fallback: (l) =>
      buildPageVideoCaption(
        'day',
        {
          weekLabel: date,
          dayIso: day,
          count: outCount,
          first: picks[0] ? `${picks[0].artists} — ${picks[0].title}` : undefined,
          selection: m.picks.length > 0,
          pickCount: m.picks.length,
          tracks: selected.map((t) => ({ artists: t.artists, title: t.title })),
        },
        { lang: l, url, platform: 'instagram' },
      ),
    context: {
      date,
      live: tense.today,
      when: tense.spoken,
      selection: m.picks.length > 0,
      outCount,
      pickCount: m.picks.length,
      playedCount: picks.length,
      picks,
      selected,
      alsoOut,
    },
  })
  return NextResponse.json({ caption, source: lastShareCaptionSource(), tracks: picks.length }, { headers: NO_STORE })
}

/** El admin mira cómo va. `stale` = la selección ya no es la del vídeo. */
async function dayAdminGet(day: string) {
  const m = await dayMaterial(day)
  const row = await dayRow(m, day)
  const status = row?.reel_status ?? null
  return NextResponse.json(
    {
      status,
      url: row?.reel_url ?? null,
      updated_at: row?.reel_updated_at ?? null,
      stale: status === 'hecho' && !!row?.picks_key && row.picks_key !== m.key,
      tracks: m.sounding.length,
    },
    { headers: NO_STORE },
  )
}

/** El admin lo encarga. La cola del PC lo recoge en un minuto. */
async function dayAdminOrder(day: string) {
  const m = await dayMaterial(day)
  if (!m.sounding.length) return NextResponse.json({ error: 'sin temas' }, { status: 422, headers: NO_STORE })
  const row = await dayRow(m, day)
  const waiting = row?.reel_status === 'pedir' || row?.reel_status === 'en_cola'
  const age = row?.reel_updated_at ? Date.now() - Date.parse(row.reel_updated_at) : Infinity
  if (waiting && age < DAY_REORDER_MS) {
    return NextResponse.json({ ok: true, status: row?.reel_status, url: row?.reel_url ?? null, stale: false }, { headers: NO_STORE })
  }
  const { error } = await m.sb
    .from('day_reels')
    .upsert({ day, reel_status: 'pedir', reel_updated_at: new Date().toISOString() }, { onConflict: 'day' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE })
  return NextResponse.json({ ok: true, status: 'pedir', url: row?.reel_url ?? null, stale: false }, { headers: NO_STORE })
}

// ── Artículo del mes: E · Súper por listas (29 dic 2026) ──────────────────────

function absArt(url: string | null | undefined): string | null {
  if (!url) return null
  return url.startsWith('/') ? `${SITE}${url}` : (bigArt(url) || url)
}

function previousMonthStart(from: string): string {
  return new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10)
}

/**
 * 2:30 por listas (29 dic 2026, Narciso: «demasiado centrado en las escuchas… que se vean todos los nombres»).
 * El mes en cifras; artistas y sellos en carrera de barras, con su nº 1 en grande; lo más votado y lo más
 * escuchado con la lista entera en pantalla (suenan filas al azar) y su top 3; el tempo del mes y quién más
 * publica. Qué suena en cada lista se sortea en cada pedido. Todo sale de los datos en directo del artículo;
 * no pasa por OpenAI. Cada bloque dura compases enteros del tema que suena (lo cuadra la fábrica, `plan_super`).
 */
async function monthSuperSpec(
  supabase: ReturnType<typeof createServiceSupabase>,
  slug: string,
  publishedAt: string | null,
  digest: FortnightDigest,
  live: Awaited<ReturnType<typeof getFortnightLive>>,
  played: FortnightDigestTrack[],
  starts: Map<string, number>,
) {
  const stats = await getPeriodStats(digest.from, digest.until, previousMonthStart(digest.from), { slug, publishedAt })
  const totals = stats?.totals ?? digest.totals
  const debut = stats?.debut_total ?? digest.debut_total
  const sound = stats?.sound ?? digest.sound
  const voted = (live?.voted?.length ? live.voted : digest.voted || []).filter((t) => t.value > 0).slice(0, 20)
  const topArtists = (live?.played_artists ?? digest.played_artists ?? []).slice(0, 8)
  const topLabels = (stats?.labels ?? digest.labels ?? []).slice(0, 8)
  const busiest = (stats?.artists ?? digest.artists ?? []).slice(0, 8)
  const month = monthStampName(digest.from, true)
  const low = month.toLowerCase()
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

  type Tema = { titulo: string; artistas: string; sello: string; escuchas: number; dato?: string; portada: string | null; audio: string | null; bpm: number }
  const temas: Tema[] = []
  const index = new Map<string, number>()
  const add = (t: FortnightDigestTrack, plays = 0): number => {
    const key = t.featured_id || `${t.title}|${t.artists}`
    const had = index.get(key)
    if (had != null) return had
    temas.push({ titulo: cartaTitle(t), artistas: t.artists, sello: t.label || '', escuchas: plays, portada: absArt(t.artwork_url), audio: cartaAudio(t.audio_src), bpm: t.bpm || 0 })
    index.set(key, temas.length - 1)
    return temas.length - 1
  }
  played.forEach((t) => add(t, t.value || 0))
  const n = played.length
  const votedAt = voted.map((t) => add(t))
  /** Hasta aquí, temas de verdad. Detrás van las fichas del nº 1 de cada lista, que no suenan. */
  const real = temas.length
  const card = (t: { titulo: string; artistas: string; dato: string; portada: string | null; sello?: string }) => {
    temas.push({ sello: '', escuchas: 0, audio: null, bpm: 0, ...t })
    return temas.length - 1
  }

  // El sorteo: qué suena en cada lista. El top 3 de escuchas y de votos se guarda para su momento.
  const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]
  const shuffle = <T,>(a: T[]): T[] => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])
  const reserved = new Set<number>([0, 1, 2, ...votedAt.slice(0, 3)])
  const used = new Set<number>()
  const audible = (i: number) => !!temas[i]?.audio
  const choose = (cands: number[]): number | null => {
    const ok = cands.filter(audible)
    for (const group of [ok.filter((i) => !used.has(i) && !reserved.has(i)), ok.filter((i) => !reserved.has(i)), ok]) {
      if (group.length) {
        const i = pick(group)
        used.add(i)
        return i
      }
    }
    return null
  }
  const anyPlayed = () => choose(Array.from({ length: Math.max(0, n - 3) }, (_, k) => k + 3)) ?? choose([0, 1, 2])
  const reals = Array.from({ length: real }, (_, i) => i)
  const byArtist = (name: string) =>
    reals.filter((i) => temas[i].artistas.split(',').some((s) => s.trim().toLowerCase() === name.toLowerCase()))
  const byLabel = (name: string) => reals.filter((i) => temas[i].sello.toLowerCase() === name.toLowerCase())

  type Fila = { n?: number; nombre: string; sub?: string; valor: number; unidad?: string; portada?: string | null }
  type Sound = { row: number | null; i: number | null }
  type Bloque = Record<string, unknown> & { tipo: string; seg?: number }
  const listas: Record<string, unknown>[] = []
  const bloques: Bloque[] = []
  /** Una pantalla. Cada tema que suena en ella es un bloque; del segundo en adelante, `sigue` (no vuelve a entrar). */
  const page = (tipo: string, head: Record<string, unknown>, filas: Fila[], sounds: Sound[], seg: number) => {
    listas.push({ ...head, filas })
    const lista = listas.length - 1
    sounds.forEach((s, j) =>
      bloques.push({ tipo, lista, seg, audio: s.i, ...(s.row != null ? { suena: s.row } : {}), ...(j ? { sigue: true } : {}) }),
    )
  }
  /** `count` filas al azar con un tema que suene; primero, las que aún no han sonado. Suenan de abajo arriba. */
  const draw = (rows: number[], tracksOf: (row: number) => number[], count: number): Sound[] => {
    const order = shuffle(rows)
    const out: Sound[] = []
    for (const fresh of [true, false]) {
      for (const row of order) {
        if (out.length >= count || out.some((o) => o.row === row)) continue
        const cands = tracksOf(row).filter((i) => audible(i) && (!fresh || (!used.has(i) && !reserved.has(i))))
        if (cands.length) {
          const i = pick(cands)
          used.add(i)
          out.push({ row, i })
        }
      }
    }
    while (out.length < count) out.push({ row: null, i: anyPlayed() })
    return out.sort((a, b) => (b.row ?? -1) - (a.row ?? -1))
  }

  const images = async (table: 'artists' | 'labels', names: string[]) => {
    const out = new Map<string, string | null>()
    if (!names.length) return out
    const { data } = await supabase.from(table).select('name, image_url').in('name', names)
    for (const r of (data ?? []) as { name: string; image_url: string | null }[]) out.set(r.name, absArt(r.image_url))
    return out
  }
  const [artistArt, labelArt] = await Promise.all([
    images('artists', [...new Set([...topArtists.map((a) => a.name), ...busiest.map((a) => a.name)])]),
    images('labels', topLabels.map((l) => l.name)),
  ])
  /** Sin foto en la ficha: la carátula de uno de sus temas. */
  const artOf = (art: Map<string, string | null>, name: string, tracks: number[]) =>
    art.get(name) ?? tracks.map((i) => temas[i].portada).find(Boolean) ?? null

  /** Carrera de barras y, al llegar, el nº 1 en grande. */
  const bars = (
    head: { titulo: string; pie: string },
    filas: Fila[],
    tracksOf: (row: number) => number[],
    top: { artistas: string; dato: string; cinta: string },
  ) => {
    if (filas.length < 3) return
    const first = choose(tracksOf(0)) ?? anyPlayed()
    const other = draw(filas.map((_, k) => k).slice(3), tracksOf, 1)
    page('barras', head, filas, [...other, { row: 0, i: first }], 5.3)
    bloques.push({
      tipo: 'podio',
      i: card({ titulo: filas[0].nombre, artistas: top.artistas, dato: top.dato, portada: filas[0].portada ?? null }),
      audio: first,
      seg: 3.5,
      num: '01',
      cinta: top.cinta,
    })
  }
  const artistsSection = () =>
    bars(
      { titulo: 'LOS ARTISTAS DEL MES', pie: 'POR ESCUCHAS EN LA WEB' },
      topArtists.map((a, k) => ({ n: k + 1, nombre: a.name, sub: plural(a.tracks, 'tema', 'temas'), valor: a.plays, unidad: 'escuchas', portada: artOf(artistArt, a.name, byArtist(a.name)) })),
      (row) => byArtist(topArtists[row].name),
      { artistas: `${plural(topArtists[0]?.tracks ?? 0, 'tema', 'temas')} en ${low}`, dato: `${topArtists[0]?.plays ?? 0} escuchas`, cinta: 'ARTISTA DEL MES' },
    )
  const labelsSection = () =>
    bars(
      { titulo: 'LOS SELLOS DEL MES', pie: 'POR TEMAS PUBLICADOS' },
      topLabels.map((l, k) => ({ n: k + 1, nombre: l.name, sub: '', valor: l.tracks, unidad: 'temas', portada: artOf(labelArt, l.name, byLabel(l.name)) })),
      (row) => byLabel(topLabels[row].name),
      { artistas: 'el sello que más ha publicado', dato: `${plural(topLabels[0]?.tracks ?? 0, 'tema', 'temas')} en ${low}`, cinta: 'SELLO DEL MES' },
    )
  const busiestSection = () => {
    if (busiest.length < 3) return
    page(
      'barras',
      { titulo: 'LOS QUE MÁS PUBLICAN', pie: `TEMAS NUEVOS EN ${month}` },
      busiest.map((a, k) => ({ n: k + 1, nombre: a.name, sub: plural(a.releases, 'disco', 'discos'), valor: a.tracks, unidad: 'temas', portada: artOf(artistArt, a.name, byArtist(a.name)) })),
      draw(busiest.map((_, k) => k), (row) => byArtist(busiest[row].name), 2),
      3.5,
    )
  }
  /** El reparto de tempos. `sound.bands` ya viene sin los extremos erróneos de Beatport (`centralBpms`). */
  const tempoSection = () => {
    const bands = sound?.bands ?? []
    if (bands.length < 3) return
    const top = bands.reduce((best, b, k) => (b.count > bands[best].count ? k : best), 0)
    page(
      'columnas',
      {
        titulo: 'EL TEMPO DEL MES',
        pie: sound?.avg_bpm ? `${Math.round(sound.avg_bpm)} BPM DE MEDIA` : '',
        destaca: top,
        nota: [`${bands[top].band} BPM`, `el tramo más repetido · ${plural(bands[top].count, 'tema', 'temas')}`],
        eje: 'BPM',
      },
      bands.map((b) => ({ nombre: b.band.split('–')[0], valor: b.count })),
      [{ row: null, i: anyPlayed() }],
      5.3,
    )
  }
  /** La lista entera en pantalla, del final al 4: una página de hasta 10 filas, o dos si la lista pasa de 13. */
  const ranking = (titulo: string, list: FortnightDigestTrack[], at: number[], unidad: string) => {
    const filas = list.map((t, k) => ({ n: k + 1, nombre: cartaTitle(t), sub: t.artists, valor: t.value, unidad, portada: absArt(t.artwork_url) }))
    const pages = filas.length > 13 ? [[10, filas.length], [3, 10]] : filas.length > 3 ? [[3, filas.length]] : []
    for (const [from, to] of pages) {
      const rows = filas.slice(from, to)
      page('lista', { titulo, pie: `DEL ${to} AL ${from + 1}` }, rows, draw(rows.map((_, k) => k), (row) => [at[from + row]], 2), 5.3)
    }
  }
  const votedSection = () => {
    if (voted.length < 3) return
    ranking('LOS MÁS VOTADOS', voted, votedAt, 'votos')
    for (const k of [2, 1, 0]) {
      const t = voted[k]
      bloques.push({
        tipo: 'podio',
        i: card({ titulo: cartaTitle(t), artistas: t.artists, sello: t.label || '', dato: plural(t.value, 'voto', 'votos'), portada: absArt(t.artwork_url) }),
        audio: audible(votedAt[k]) ? votedAt[k] : anyPlayed(),
        seg: k === 0 ? 5.3 : 3.5,
        num: `0${k + 1}`,
        cinta: k === 0 ? 'EL MÁS VOTADO' : `${k + 1}.º MÁS VOTADO`,
      })
    }
  }
  const playedSection = () => {
    ranking('LOS MÁS ESCUCHADOS', played, played.map((_, k) => k), 'escuchas')
    for (const k of [2, 1, 0].filter((i) => i < n)) {
      const chosen = startOfTrack(starts, played[k].featured_id)
      bloques.push({
        tipo: 'podio',
        i: k,
        seg: k === 0 ? 12.2 : 8.8,
        ...(audible(k) ? (chosen != null ? { desde: chosen } : {}) : { audio: anyPlayed() }),
        ...(k === 0 ? { previa_compases: 2, espera: `Y EL Nº 1 DE ${month} ES…` } : {}),
        cinta: k === 0 ? 'EL MÁS ESCUCHADO' : k === 1 ? 'SEGUNDO' : 'TERCERO',
      })
    }
  }

  const opening = anyPlayed()
  bloques.push({ tipo: 'gancho', seg: 5.2, audio: opening }, { tipo: 'cifras', seg: 7, audio: opening })
  const [firstBars, secondBars] = shuffle([artistsSection, labelsSection])
  for (const section of [firstBars, votedSection, secondBars, tempoSection, busiestSection, playedSection]) section()
  const length = bloques.reduce((s, b) => s + (b.seg || 0), 0) + 6.4
  bloques.push({ tipo: 'cierre', audio: audible(0) ? 0 : anyPlayed() })

  // Los temas de la lista de votos que al final no suenan ni salen en grande: la fábrica no los baja.
  const shown = new Set<unknown>(bloques.flatMap((b) => [b.i, b.audio]))
  temas.forEach((t, k) => {
    if (k >= n && !shown.has(k)) {
      t.portada = null
      t.audio = null
    }
  })

  return {
    molde: 'super',
    slug,
    lang: 'es',
    kind: 'mes',
    sin_contador: true,
    total: Math.min(DAY_REEL_SEC, Math.round(length)),
    barra: `EL BREAKBEAT DEL MES DE ${month}`,
    lineas: monthStampLines(true, month),
    gancho: [`${totals.tracks} TEMAS EN ${month}`, 'ESTO ES LO MEJOR DEL MES'],
    cifras: [
      { n: totals.tracks, t: 'temas' },
      { n: totals.releases, t: 'lanzamientos' },
      { n: totals.artists, t: 'artistas' },
      { n: totals.labels, t: 'sellos' },
      ...(debut ? [{ n: debut, t: 'artistas nuevos' }] : []),
      ...(sound?.avg_bpm ? [{ n: Math.round(sound.avg_bpm), t: 'BPM de media' }] : []),
    ],
    cifras_pie: 'LAS LISTAS DEL MES',
    marquesina: [`LO MEJOR DE ${month}`, 'ARTISTAS · SELLOS · VOTOS · ESCUCHAS'],
    cierre: { titulo: 'TODO, EN LA WEB', url: 'OPTIMALBREAKS.COM', pie: 'ENLACE EN LA BIO' },
    listas,
    temas,
    bloques,
  }
}

/** Artículo del mes o del trimestre: los que tienen botón FÁBRICA. null = no es de esos. */
async function articleReelRow(slug: string) {
  const sb = createServiceSupabase()
  const { data } = await sb
    .from('blog_posts')
    .select('kind:digest->>kind, reel_status, reel_url, reel_updated_at')
    .eq('slug', slug)
    .maybeSingle()
  const row = data as unknown as { kind: string | null; reel_status: string | null; reel_url: string | null; reel_updated_at: string | null } | null
  return row && (row.kind === 'mes' || row.kind === 'trimestre') ? { sb, row } : null
}

/** El admin mira cómo va el reel del artículo. */
async function articleAdminGet(slug: string) {
  const a = await articleReelRow(slug)
  if (!a) return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE })
  return NextResponse.json(
    { status: a.row.reel_status ?? null, url: a.row.reel_url ?? null, updated_at: a.row.reel_updated_at ?? null, stale: false },
    { headers: NO_STORE },
  )
}

/** El admin lo encarga. La cola del PC mira los artículos cada 10 minutos. */
async function articleAdminOrder(slug: string) {
  const a = await articleReelRow(slug)
  if (!a) return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE })
  const { sb, row } = a
  const waiting = row.reel_status === 'pedir' || row.reel_status === 'en_cola'
  const age = row.reel_updated_at ? Date.now() - Date.parse(row.reel_updated_at) : Infinity
  if (waiting && age < DAY_REORDER_MS) {
    return NextResponse.json({ ok: true, status: row.reel_status, url: row.reel_url ?? null, stale: false }, { headers: NO_STORE })
  }
  const { error } = await sb
    .from('blog_posts')
    .update({ reel_status: 'pedir', reel_updated_at: new Date().toISOString() } as never)
    .eq('slug', slug)
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE })
  return NextResponse.json({ ok: true, status: 'pedir', url: row.reel_url ?? null, stale: false }, { headers: NO_STORE })
}

// ── Páginas con reel propio: slug fijo, estado en `page_reels` (migración 129) ──
// `concurso`: «así va el concurso» (/parkineo/concurso). El guion lo escribe la fábrica con la foto
// del concurso en ese momento (`fabrica.optimal_concurso`); aquí solo se pide y se apunta el estado.

// `topusers` (30 dic 2026): «así va Top Users», el concurso de usuarios (/topusers). Igual: lo escribe
// la fábrica (`fabrica.optimal_topusers`) con lo que la liga enseña a cualquiera, nunca las notas.

const PAGE_REELS = new Set(['concurso', 'topusers'])

// `evento-<slug del evento>` (30 dic 2026): el reel de un evento de la agenda (/events/<slug>). Misma tabla `page_reels`;
// el guion lo escribe la fábrica (`fabrica.optimal_evento`) con la ficha del evento: cartel, fecha, sitio y line-up.
const EVENT_REEL = /^evento-[a-z0-9][a-z0-9-]{0,118}$/
const isPageReel = (slug: string) => PAGE_REELS.has(slug) || EVENT_REEL.test(slug)

const EVENT_MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const EVENT_MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function eventSpokenDate(iso: string | null, es: boolean): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
  if (!m) return iso || ''
  const day = Number(m[3])
  const month = Number(m[2]) - 1
  return es ? `${day} de ${EVENT_MONTHS_ES[month]} de ${m[1]}` : `${EVENT_MONTHS_EN[month]} ${day}, ${m[1]}`
}

/** Pie que copia la R del evento: ficha pública y los @ que ya están en las fichas. */
async function buildEventReelCaption(eventSlug: string, lang: string): Promise<string | null> {
  const es = lang !== 'en'
  const sb = createServiceSupabase()
  const { data: event } = await sb
    .from('events')
    .select('name, date_start, venue, city, doors_open, age_restriction, lineup, stages, schedule, socials')
    .eq('slug', eventSlug)
    .maybeSingle()
  if (!event) return null
  const slots: string[] = []
  for (const stage of (event.stages || []) as EventStage[]) {
    for (const name of stage.lineup || []) slots.push(name)
  }
  for (const name of event.lineup || []) slots.push(name)
  for (const slot of (event.schedule || []) as EventScheduleSlot[]) {
    if (slot.artist) slots.push(slot.artist)
  }
  const lineup = flattenLineupArtistNames(slots)
  const { data: artists } = await fetchAllRows<{ name: string | null; name_display: string | null; socials: unknown }>((from, to) =>
    sb.from('artists').select('name, name_display, socials').order('id', { ascending: true }).range(from, to),
  )
  const mentionByName = new Map<string, string>()
  for (const row of artists) {
    const mention = instagramMention(row.socials)
    if (!mention) continue
    for (const name of [row.name, row.name_display]) {
      const key = normalizeForEntityMatch(name || '')
      if (key && !mentionByName.has(key)) mentionByName.set(key, mention)
    }
  }
  const mentions: string[] = []
  const add = (mention: string | null) => {
    if (mention && !mentions.includes(mention)) mentions.push(mention)
  }
  add(instagramMention(event.socials))
  for (const name of lineup) add(mentionByName.get(normalizeForEntityMatch(name)) || null)
  const where = [event.venue, event.city].filter(Boolean).join(', ')
  const when = eventSpokenDate(event.date_start, es)
  const extra = [event.doors_open ? (es ? `Puertas: ${event.doors_open}` : `Doors: ${event.doors_open}`) : '', event.age_restriction || '']
    .filter(Boolean)
    .join(' · ')
  const lines = [
    `📅 ${event.name}${when ? `: ${when}` : ''}${where ? `, ${where}` : ''}.`,
    '',
    ...(lineup.length ? [es ? '🎧 En el cartel:' : '🎧 On the bill:', '', ...lineup.map((name) => `· ${name}`), ''] : []),
    ...(extra ? [`🚪 ${extra}`, ''] : []),
    es
      ? '👉 Entradas y toda la info en la agenda de optimalbreaks.com (link en la bio) 🔗'
      : '👉 Tickets and the full info in the Optimal Breaks agenda (link in bio) 🔗',
    '',
    es ? '📲 Mándaselo a quien se viene contigo.' : '📲 Send it to whoever is coming with you.',
    '',
    '#OptimalBreaks #breakbeat #breaks #agenda',
  ]
  return captionWithMentions(lines.join('\n'), mentions)
}

async function pageAdminGet(slug: string) {
  const { data } = await createServiceSupabase()
    .from('page_reels')
    .select('reel_status, reel_url, reel_updated_at')
    .eq('slug', slug)
    .maybeSingle()
  return NextResponse.json(
    { status: data?.reel_status ?? null, url: data?.reel_url ?? null, updated_at: data?.reel_updated_at ?? null, stale: false },
    { headers: NO_STORE },
  )
}

/** El admin lo encarga. La cola del PC lo recoge en un minuto. */
async function pageAdminOrder(slug: string) {
  const sb = createServiceSupabase()
  if (EVENT_REEL.test(slug)) {
    const { data: event } = await sb.from('events').select('slug').eq('slug', slug.slice(7)).maybeSingle()
    if (!event) return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE })
  }
  const { data: row } = await sb.from('page_reels').select('reel_status, reel_url, reel_updated_at').eq('slug', slug).maybeSingle()
  const waiting = row?.reel_status === 'pedir' || row?.reel_status === 'en_cola'
  const age = row?.reel_updated_at ? Date.now() - Date.parse(row.reel_updated_at) : Infinity
  if (waiting && age < DAY_REORDER_MS) {
    return NextResponse.json({ ok: true, status: row?.reel_status, url: row?.reel_url ?? null, stale: false }, { headers: NO_STORE })
  }
  const { error } = await sb
    .from('page_reels')
    .upsert({ slug, reel_status: 'pedir', reel_updated_at: new Date().toISOString() }, { onConflict: 'slug' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE })
  return NextResponse.json({ ok: true, status: 'pedir', url: row?.reel_url ?? null, stale: false }, { headers: NO_STORE })
}

// ── Un tema suelto: `tema-<id de chart_featured_tracks>` ──────────────────────

const TRACK_REEL_S = 30
const TRACK_STATUSES = ['en_cola', 'hecho', 'fallo', 'pedir', 'omitido']

type TrackReelFeat = Pick<
  ChartFeaturedTrack,
  'id' | 'title' | 'mix_name' | 'artists' | 'label' | 'platform' | 'link_url' | 'artwork_url' | 'sample_url' | 'bpm' | 'release_year' | 'release_date'
> & { full_audio_url?: string | null }

function trackOfSlug(slug: string): string | null {
  const m = /^tema-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.exec(slug)
  return m ? m[1] : null
}

async function trackReelMaterial(id: string) {
  const sb = createServiceSupabase()
  const [{ data: track }, { data: row }] = await Promise.all([
    sb
      .from('chart_featured_tracks')
      .select('id, title, mix_name, artists, label, platform, link_url, artwork_url, sample_url, bpm, release_year, release_date, full_audio_url')
      .eq('id', id)
      .maybeSingle(),
    sb.from('track_reels').select('reel_status, reel_url, tone, reel_updated_at').eq('track_id', id).maybeSingle(),
  ])
  return { sb, track: (track as TrackReelFeat | null) ?? null, row }
}

/** Audio que la fábrica puede bajar: el tema entero alojado, el preview de Bandcamp o el de Beatport. */
function trackReelAudio(f: TrackReelFeat): string | null {
  const full = (f.full_audio_url || '').trim()
  if (full) return cartaAudio(full)
  const platform = (f.platform || '').toLowerCase()
  if (platform === 'bandcamp' && /^https:\/\//i.test(f.link_url || '')) {
    return `${SITE}/api/bandcamp-preview?track=${encodeURIComponent(f.link_url)}`
  }
  if (platform === 'soundcloud') return null
  return cartaAudio(f.sample_url)
}

/**
 * Lo que el vídeo dice del tema. `tone` se guarda con el vídeo: si ya no es verdad (el adelanto
 * salió, la novedad pasó a archivo), la R deja de servirlo. `redoOn`: día en que la cola lo
 * vuelve a grabar sola. Sin «sale hoy»: obligaría a grabar cada tema tres veces.
 */
function trackReelState(f: TrackReelFeat) {
  const iso = /^\d{4}-\d{2}-\d{2}/.test(f.release_date || '') ? String(f.release_date).slice(0, 10) : null
  const badge = releaseBadge(iso, f.release_year)
  const year = iso ? iso.slice(0, 4) : f.release_year ? String(f.release_year) : ''
  const short = iso ? `${Number(iso.slice(8, 10))} ${DAY_MONTHS_SHORT[Number(iso.slice(5, 7)) - 1] || ''}`.trim() : ''
  const long = iso ? `${dayReelTense(iso, true).when} DE ${year}` : year
  if ((f.full_audio_url || '').trim()) {
    return { tone: 'full', redoOn: null, strip: 'TEMA ENTERO · GRATIS EN LA WEB', stamp: ['TEMA ENTERO', 'GRATIS EN LA WEB'], bar: 'TEMA ENTERO · GRATIS EN OPTIMALBREAKS.COM', close: 'ESCÚCHALO ENTERO GRATIS', date: long }
  }
  if (badge?.tone === 'soon' && iso) {
    return { tone: 'soon', redoOn: iso, strip: `ADELANTO · SALE EL ${short}`, stamp: ['ADELANTO', `SALE EL ${short}`], bar: `ADELANTO · SALE EL ${long}`, close: 'ESCÚCHALO EN LA WEB', date: long }
  }
  if (badge?.tone === 'new') {
    return { tone: 'new', redoOn: null, strip: 'NOVEDAD · YA DISPONIBLE', stamp: ['NOVEDAD', 'YA DISPONIBLE'], bar: `NOVEDAD · ${long}`, close: 'ESCÚCHALO EN LA WEB', date: long }
  }
  if (badge?.tone === 'archive' && year) {
    return { tone: 'archive', redoOn: null, strip: `DE ARCHIVO · ${year}`, stamp: ['DE ARCHIVO', `DE ${year}`], bar: `SELECCIÓN DE ARCHIVO · ${year}`, close: 'ESCÚCHALO EN LA WEB', date: year }
  }
  return { tone: 'none', redoOn: null, strip: 'SELECCIÓN OPTIMAL BREAKS', stamp: ['SELECCIÓN', 'OPTIMAL BREAKS'], bar: 'SELECCIÓN OPTIMAL BREAKS', close: 'ESCÚCHALO EN LA WEB', date: '' }
}

/**
 * Guion G · Tema (diseño «Recortes»): portada, ficha, carátula con los datos y cierre, 30 s.
 * Sin tonalidad, con el sello a la vista. La fábrica ajusta cada bloque a compases enteros.
 */
function trackSuperSpec(f: TrackReelFeat, audio: string, desde: number | null = null) {
  const state = trackReelState(f)
  const mix = (f.mix_name || '').trim()
  const title = txt(mix && !/^original( mix)?$/i.test(mix) && !f.title.toLowerCase().includes(mix.toLowerCase()) ? `${f.title} (${mix})` : f.title, 60)
  const artists = txt((Array.isArray(f.artists) ? f.artists : []).map((a) => (a?.name || '').trim()).filter(Boolean).join(', '), 80)
  const label = txt(f.label, 40)
  const bpm = f.bpm && f.bpm > 60 && f.bpm < 200 ? String(Math.round(f.bpm)) : ''
  const num = bpm ? { num: bpm, numPie: 'BPM' } : {}
  const art = (f.artwork_url || '').trim()
  return {
    molde: 'super',
    slug: `tema-${f.id}`,
    lang: 'es',
    kind: 'tema',
    orden: 'sube',
    total: TRACK_REEL_S,
    barra: state.bar,
    lineas: [artists.toUpperCase(), title.toUpperCase(), state.date].filter(Boolean),
    gancho: [state.strip],
    cifras: [],
    marquesina: [
      [state.stamp[0], artists.toUpperCase(), title.toUpperCase()].join(' · '),
      [label.toUpperCase(), state.stamp[1]].filter(Boolean).join(' · '),
    ],
    cierre: { titulo: state.close, url: 'OPTIMALBREAKS.COM', pie: 'ENLACE EN LA BIO', unica: true },
    temas: [
      {
        titulo: title,
        artistas: artists,
        sello: label,
        escuchas: 0,
        portada: art ? (art.startsWith('/') ? `${SITE}${art}` : (bigArt(art) || art)) : null,
        audio,
        bpm: f.bpm || 0,
      },
    ],
    bloques: [
      // `desde`: el trozo que el admin eligió al pulsar «+». Sin él, la fábrica toma el de más energía.
      { tipo: 'gancho', audio: 0, seg: 5.2, ...(desde != null ? { desde } : {}) },
      { tipo: 'ficha', i: 0, seg: 10.4, ...num, sello: state.stamp },
      { tipo: 'podio', i: 0, seg: 8.7, ...num, cinta: state.stamp[1] },
      { tipo: 'cierre', audio: 0 },
    ],
  }
}

/** La fábrica pide el guion. Se apunta qué dice el vídeo y cuándo hay que rehacerlo. */
async function trackFactoryGet(id: string) {
  const m = await trackReelMaterial(id)
  if (!m.track) return NextResponse.json({ error: 'not found' }, { status: 404 })
  // El regalo tiene su vídeo propio (`animGift`), y sin audio que bajar no hay reel de fábrica.
  const audio = isGiftDownloadTrack(m.track.full_audio_url) ? null : trackReelAudio(m.track)
  if (!audio) return NextResponse.json({ error: 'sin audio' }, { status: 422 })
  const state = trackReelState(m.track)
  const { error } = await m.sb
    .from('track_reels')
    .upsert({ track_id: id, tone: state.tone, redo_on: state.redoOn }, { onConflict: 'track_id' })
  if (error) console.error('[blog-reel] track_reels', error.message)
  // El admin elige el trozo al guardar el tema (`featured:<id>` en share_segment_starts).
  const { data: seg } = await m.sb.from('share_segment_starts').select('start_sec').eq('key', `featured:${id}`).maybeSingle()
  const desde = seg && Number.isFinite(Number(seg.start_sec)) && Number(seg.start_sec) >= 0 ? Number(seg.start_sec) : null
  return NextResponse.json({
    spec: trackSuperSpec(m.track, audio, desde),
    reel_status: m.row?.reel_status ?? null,
    reel_url: m.row?.reel_url ?? null,
  })
}

/** La R del tema pregunta si el vídeo está hecho. Solo da la URL si sigue diciendo la verdad. */
async function trackReelGet(id: string) {
  const m = await trackReelMaterial(id)
  if (!m.track) return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE })
  const status = m.row?.reel_status ?? null
  const fresh = status === 'hecho' && !!m.row?.reel_url && m.row.tone === trackReelState(m.track).tone
  return NextResponse.json({ status, url: fresh ? m.row?.reel_url : null }, { headers: NO_STORE })
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params
  const track = trackOfSlug(slug)
  if (track) {
    if (authorized(req)) return trackFactoryGet(track)
    const who = await requireAdminOrClaimedArtist()
    if (!who.ok) return who.response
    return trackReelGet(track)
  }
  const day = dayOfSlug(slug)
  if (day) {
    if (authorized(req)) {
      return req.nextUrl.searchParams.get('caption') === '1' ? dayCaptionGet(day, req.nextUrl.origin) : dayFactoryGet(day)
    }
    const admin = await requireAdmin(req)
    if (!admin.ok) return admin.response
    return dayAdminGet(day)
  }
  if (isPageReel(slug)) {
    if (authorized(req)) return NextResponse.json({ error: 'el guion de esta página lo escribe la fábrica' }, { status: 404 })
    const admin = await requireAdmin(req)
    if (!admin.ok) return admin.response
    if (req.nextUrl.searchParams.get('caption') === '1') {
      const lang = req.nextUrl.searchParams.get('lang') || 'es'
      if (slug === 'concurso') {
        const caption = await buildParkineoContestReelCaption(lang)
        return NextResponse.json({ caption }, { headers: NO_STORE })
      }
      if (EVENT_REEL.test(slug)) {
        const caption = await buildEventReelCaption(slug.slice(7), lang)
        if (!caption) return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE })
        return NextResponse.json({ caption }, { headers: NO_STORE })
      }
      return NextResponse.json({ error: 'caption' }, { status: 404, headers: NO_STORE })
    }
    return pageAdminGet(slug)
  }
  if (!authorized(req)) {
    const admin = await requireAdmin(req)
    if (!admin.ok) return admin.response
    return articleAdminGet(slug)
  }
  const carta = await cartaSpec(slug)
  if (carta) return carta
  const m = await loadMaterial(slug)
  if (!m) return NextResponse.json({ error: 'not found' }, { status: 404 })

  const force = req.nextUrl.searchParams.get('force') === '1'
  const saved = m.post.reel_spec as { escenas?: Escena[]; model?: string } | null
  let escenas = !force && Array.isArray(saved?.escenas) && saved.escenas.length ? saved.escenas : null
  let model = saved?.model || 'guardado'
  if (!escenas) {
    const llm = await llmEscenas(m)
    escenas = llm?.escenas || repartir(fallbackEscenas(m))
    model = llm?.model || 'sin-ia'
    await m.supabase
      .from('blog_posts')
      .update({ reel_spec: { escenas, model, at: new Date().toISOString() }, reel_updated_at: new Date().toISOString() } as never)
      .eq('slug', slug)
  }

  const main = m.main
  return NextResponse.json({
    spec: {
      slug,
      lang: 'es',
      url: 'OPTIMALBREAKS.COM',
      gratis: m.gratis,
      model,
      pista: main
        ? {
            titulo: trackTitle(main).toUpperCase(),
            artistas: artistNames(main).join(' × ').toUpperCase(),
            sello: (main.label || '').toUpperCase(),
            bpm: main.bpm || 0,
            portada: bigArt(main.artwork_url) || m.imagenes[0]?.url || null,
          }
        : null,
      audio: m.audio,
      imagenes: m.imagenes,
      escenas,
    },
    reel_status: m.post.reel_status ?? null,
    reel_url: m.post.reel_url ?? null,
  })
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params
  const day = dayOfSlug(slug)
  const trackAsk = trackOfSlug(slug)
  if (!authorized(req)) {
    const admin = await requireAdmin(req)
    if (!admin.ok) return admin.response
    const asked = (await req.json().catch(() => ({}))) as { status?: string }
    if (asked.status !== 'pedir') return NextResponse.json({ error: 'status' }, { status: 400 })
    if (day) return dayAdminOrder(day)
    if (!trackAsk) return isPageReel(slug) ? pageAdminOrder(slug) : articleAdminOrder(slug)
    const { error } = await createServiceSupabase()
      .from('track_reels')
      .upsert(
        { track_id: trackAsk, reel_status: 'pedir', reel_updated_at: new Date().toISOString() },
        { onConflict: 'track_id' },
      )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, status: 'pedir' })
  }
  const body = (await req.json().catch(() => ({}))) as { status?: string; url?: string }
  const track = trackOfSlug(slug)
  if (track) {
    const state = TRACK_STATUSES.includes(String(body.status)) ? String(body.status) : null
    if (!state) return NextResponse.json({ error: 'status' }, { status: 400 })
    if (state === 'hecho' && !/^https:\/\//.test(String(body.url || ''))) return NextResponse.json({ error: 'url' }, { status: 400 })
    const { error } = await createServiceSupabase()
      .from('track_reels')
      .upsert(
        {
          track_id: track,
          reel_status: state,
          reel_updated_at: new Date().toISOString(),
          ...(state === 'hecho' ? { reel_url: String(body.url) } : {}),
        },
        { onConflict: 'track_id' },
      )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, status: state })
  }
  const status = ['en_cola', 'hecho', 'fallo', 'pedir'].includes(String(body.status)) ? String(body.status) : null
  if (!status) return NextResponse.json({ error: 'status' }, { status: 400 })
  const patch: Record<string, unknown> = { reel_status: status, reel_updated_at: new Date().toISOString() }
  if (status === 'hecho') {
    if (!/^https:\/\//.test(String(body.url || ''))) return NextResponse.json({ error: 'url' }, { status: 400 })
    patch.reel_url = body.url
  }
  if (isPageReel(slug)) {
    const { error } = await createServiceSupabase()
      .from('page_reels')
      .upsert(
        { slug, reel_status: status, reel_updated_at: new Date().toISOString(), ...(status === 'hecho' ? { reel_url: String(body.url) } : {}) },
        { onConflict: 'slug' },
      )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, status })
  }
  if (day) {
    const { error } = await createServiceSupabase()
      .from('day_reels')
      .upsert(
        {
          day,
          reel_status: status,
          reel_updated_at: new Date().toISOString(),
          ...(status === 'hecho' ? { reel_url: String(body.url) } : {}),
        },
        { onConflict: 'day' },
      )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, status })
  }
  const { error } = await createServiceSupabase().from('blog_posts').update(patch as never).eq('slug', slug)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, status })
}
