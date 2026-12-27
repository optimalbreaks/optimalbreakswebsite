/**
 * Dos pases, cada día, en GitHub Actions. No recorre todos los artistas de la web.
 * 9:00 (pg_cron, migración 121): enlaces del chat y listado de Breaks.
 *   Lo que no es de los 140 queda pendiente; un crédito de esos 140 se publica.
 * 9:30 (pg_cron, migración 121, `artistsOnly`): fichas de los 140, cualquier género.
 *   Un tema que sale el mismo día, sin adelanto, entra ese día.
 * Un id de Beatport que ya está en el catálogo, en la cola o en el paso 2 no se vuelve a meter.
 * Tampoco la misma canción (título + versión + artistas) resubida con otro id.
 */
import { normalizeArtistKey } from '@/lib/artist-slug-map'
import { splitArtistCreditsForRanking } from '@/lib/artist-self-credit'
import {
  chartEditionWeekMondayFromPublish,
  dedupeKeyForFeaturedLink,
  extractNextData,
  canonicalBeatportCatalogUrl,
  isBeatportTrackOrReleaseUrl,
  fetchBeatportPageHtml,
  findAllTracksFromNextData,
  pickFromTrackBlob,
  resolveBeatportImageUrl,
  resolveTracksFromBeatportHtml,
  type BeatportPickInput,
} from '@/lib/beatport-next-data-tracks'
import { loadTopArtistKeys } from '@/lib/community-top-artists'
import { extractRemixerNames } from '@/lib/remixer-credits'
import { revalidatePublicCatalog, revalidatePublicCharts } from '@/lib/revalidate-public'
import { createServiceSupabase, fetchAllRows } from '@/lib/supabase-admin'
import { fetchAllPagesParallel } from '@/lib/supabase-paginate'
import { trackDisplayIdentityKey } from '@/lib/track-canonical-key'
import { findDiscardedIdentityMatch } from '@/lib/admin-remove-track'
import type { ChartFeaturedArtist, ChartImportLinkRow, ChartImportVia } from '@/types/database'

/** Primer día que entra en la cola. Hasta el 7 oct 2026 el catálogo ya está al día. */
export const BEATPORT_IMPORT_FROM = '2026-10-08'

const GENRE_TRACKS =
  'https://www.beatport.com/genre/breaks-breakbeat-uk-bass/9/tracks'
const PER_PAGE = 150
/** Tope de seguridad. El corte de verdad es el día: la primera página que ya no es entera de hoy. */
const MAX_PAGES = 100
/** Beatport ignora `per_page=150` y manda 100. Con 100 el pase creía que era la última página. */
const BEATPORT_PAGE_CAP = 100
/**
 * Misma pausa que al pegar enlaces (`BEATPORT_BATCH_PAUSE_MS` en
 * `scripts/_append-batch-nr-from-releases.mjs`). Sin ella el Chrome del pase
 * encadena páginas y Cloudflare contesta 403.
 */
const BEATPORT_PAGE_PAUSE_MS = Math.max(
  0,
  Number.parseInt(String(process.env.BEATPORT_BATCH_PAUSE_MS || '4000').trim(), 10) || 4000,
)

function pauseBetweenBeatportPages(): Promise<void> {
  if (BEATPORT_PAGE_PAUSE_MS <= 0) return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, BEATPORT_PAGE_PAUSE_MS))
}
/** Página de Beatport de otra persona. No bajar su catálogo. */
const SKIP_BEATPORT_IDS = new Set(['186585'])

export type GenreImportResult = {
  ok: boolean
  skipped?: string
  seen: number
  queued: number
  auto_approved: number
  skipped_known: number
  error?: string
  /** La página no trae temas de hoy (listado) o desde el 8 oct (ficha). No es un fallo. */
  empty?: boolean
  /** El listado de Breaks ya mezcló días anteriores. No se pide la página siguiente. */
  day_done?: boolean
  /** Temas que tiene el listado entero (página que manda el favorito). */
  listing_total?: number
}

type EditionState = { id: string; nextSort: number; keys: Set<string> }

export function madridToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function startedOnMadridToday(startedAt: string | null | undefined, today: string): boolean {
  const started = startedAt ? new Date(startedAt) : null
  if (!started || Number.isNaN(started.getTime())) return false
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(started)
  return day === today
}

/**
 * Pase terminado y correcto, con fecha de Madrid de hoy, cuyo scope entra en la lista.
 * Null es un pase de antes de la columna: cuenta como listado de Breaks, no como fichas.
 */
async function hasOkRunToday(scopes: Array<string | null>): Promise<boolean> {
  const sb = createServiceSupabase()
  const today = madridToday()
  const { data, error } = await sb
    .from('chart_import_runs')
    .select('started_at, scope')
    .eq('ok', true)
    .not('finished_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(16)
  if (error) throw new Error(error.message)
  return (data ?? []).some((row) => {
    if (!startedOnMadridToday(row.started_at, today)) return false
    const scope = row.scope ?? null
    return scopes.includes(scope)
  })
}

/** El listado de Breaks de hoy ya terminó bien. Un pase solo de fichas no cuenta. */
export async function hasOkImportRunToday(): Promise<boolean> {
  return hasOkRunToday([null, 'breaks', 'full'])
}

/** Las fichas de los 140 de hoy ya se leyeron. El listado de las 9:00 no cuenta. */
export async function hasOkArtistsRunToday(): Promise<boolean> {
  return hasOkRunToday(['artists', 'full'])
}

/**
 * Cuántos primeros del tablero de artistas lee el pase (ficha Beatport, cualquier género).
 * El tablero público sigue siendo el Top 100. El 15 oct 2026 se subió de 100 a 140:
 * hasta ahí los créditos siguen en la misma franja que el puesto 100.
 */
export const FOLLOW_BOARD_LIMIT = 140

/**
 * Fuera del corte de 140, pero el pase de las 13:00 lee su ficha y publica sus créditos.
 * 15 oct 2026: Dubaxface y AceNoise. 12 nov 2026: Wiguez, Periko y Tedy Leon.
 * 6 dic 2026: Jordi Slate (en Beatport y en la ficha; no «Slade»).
 * 9 dic 2026: DJ Žaibas (Beatport escribe «Dj žaibas»).
 * 12 dic 2026: Ruler (ficha `/artists/ruler`, Beatport 825720).
 * El tablero público no cambia: sigue siendo el Top 100, y el corte de lectura sigue en 140.
 */
const EXTRA_FOLLOW_NAMES = [
  'Dubaxface',
  'AceNoise',
  'Wiguez',
  'Periko',
  'Tedy Leon',
  // 25 nov 2026: 10 votos o más, fuera del corte de 140, con enlace de Beatport en la ficha.
  'Sekret Chadow',
  'The Pattern Sound',
  'Tommy Who',
  'Jem Haynes',
  'Vkyng',
  'CUDE',
  'Godfader',
  'Rennie Pilgrem',
  'Menges',
  'Queen of Breakbeat (Dirty D)',
  'Timonk',
  'Müme',
  'Wutam',
  'Bamer 29',
  'The Crystal Method',
  'BlidZer',
  'Barklysh',
  'DJ Genesis',
  'DJ Zuko',
  'DJ Nitro',
  'Chevy One',
  'DJ Magic Mike',
  'Inner Realms',
  'Rapela',
  'Infiniti',
  'Alrodant',
  'Thierry D',
  'JDOUBLE',
  'Atomic Hooligan',
  'Twook',
  'Lee Coombs',
  'Deejay Shaolin',
  'Dub Pistols',
  'Helicopter',
  'Coofu',
  'Zzeta',
  'Amber Jane',
  'Nokaut',
  'Analog Hustlers',
  'Blackdryft',
  'DexterBeat',
  'ILS',
  'Andy Vibes',
  'Digital Base',
  'SulivanZ',
  'Pyramid',
  'Phrenetic',
  'Kid Ellipsis',
  'BLIM',
  'Yinx',
  'Afrika Bambaataa',
  'TOMY',
  'Drumattic Twins',
  'Soul of Man',
  'Aspect One',
  'DJ Karpin',
  'SKULL BREAKERZ',
  'Xana',
  'Beatloud',
  'DJ Justin Johnson',
  'DOPE-M',
  'Dominic B UK',
  'X Prod',
  'Le Duke',
  'Bodhi',
  'Amnexiac',
  'The Hotheadz',
  'Bass Master',
  // 6 dic 2026: fuera del corte. El pase publica su ficha entera, cualquier género.
  'Jordi Slate',
  // 9 dic 2026. En Beatport el crédito es «Dj žaibas»; la clave queda igual.
  'DJ Žaibas',
  // 12 dic 2026: fuera del corte. El pase publica su ficha entera, cualquier género.
  'Ruler',
]

/** Tedy Leon no tiene ficha. Sin esta página el nombre no abre Beatport. */
const EXTRA_FOLLOW_PAGES: { slug: string; id: string }[] = [
  { slug: 'tedy-leon', id: '507057' },
  // 27 dic 2026: la ficha sigue la cuenta que publica ahora (1035102). Esta es la página antigua DJ Nitro.
  { slug: 'dj-nitro', id: '439' },
]

/**
 * El mismo artista, escrito con espacio o sin él. El tablero guarda el crédito
 * «WelderB»; la ficha y Beatport dicen «Welder B». Sin esto el pase de las 13:00 no abre la página.
 */
const FOLLOW_KEY_ALIASES: string[][] = [
  ['welderb', 'welder b'],
  // El listado de Breaks acredita Nitro (ESP). La ficha pública es DJ Nitro.
  ['dj nitro', 'nitro esp', 'nitro spain'],
]

function expandFollowAliases(keys: Set<string>): void {
  for (const group of FOLLOW_KEY_ALIASES) {
    if (!group.some((key) => keys.has(key))) continue
    for (const key of group) keys.add(key)
  }
}

async function loadFollowKeys(sb: ReturnType<typeof createServiceSupabase>): Promise<Set<string>> {
  const keys = await loadTopArtistKeys(sb, FOLLOW_BOARD_LIMIT)
  for (const name of EXTRA_FOLLOW_NAMES) {
    const key = normalizeArtistKey(name)
    if (key) keys.add(key)
  }
  expandFollowAliases(keys)
  return keys
}

export function madridHour(): number {
  const h = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(new Date())
  return Number(h)
}

/** Minutos desde medianoche en Madrid. El repaso del PC mira 9:30 y 10:00, no solo la hora. */
export function madridClockMinutes(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const hour = Number(parts.find((p) => p.type === 'hour')?.value)
  const minute = Number(parts.find((p) => p.type === 'minute')?.value)
  return hour * 60 + minute
}

/** Antes de las 9:00 el pase de hoy todavía no ha leído. A las 9:00 ya ha salido el aviso. */
export function chatLinkPassWhen(d = new Date()): 'hoy' | 'mañana' {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)
  const hour = Number(parts.find((p) => p.type === 'hour')?.value)
  if (hour < 9) return 'hoy'
  return 'mañana'
}

const CHAT_LINKS_PER_PASS = 40

export type ChatLinkEnqueue = {
  queued: string[]
  already: string[]
  waiting: string[]
  invalid: string[]
  when: 'hoy' | 'mañana'
}

async function filedBeatportTrack(
  sb: ReturnType<typeof createServiceSupabase>,
  id: string,
): Promise<boolean> {
  const [featured, queue] = await Promise.all([
    sb.from('chart_featured_tracks').select('id').like('link_url', `%/${id}`).limit(1),
    sb
      .from('chart_import_queue')
      .select('id')
      .eq('beatport_track_id', id)
      .in('status', ['pending', 'approved', 'discarded'])
      .limit(1),
  ])
  return Boolean(featured.data?.length || queue.data?.length)
}

/**
 * El chat no abre Beatport. Deja el enlace para el pase de las 12, que sí tiene Chrome.
 * Un tema que ya está en el catálogo o en Por aprobar no se vuelve a apuntar.
 */
export async function enqueueBeatportChatLinks(urlsText: string): Promise<ChatLinkEnqueue> {
  const sb = createServiceSupabase()
  const out: ChatLinkEnqueue = {
    queued: [],
    already: [],
    waiting: [],
    invalid: [],
    when: chatLinkPassWhen(),
  }
  const seen = new Set<string>()
  for (const raw of urlsText.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean)) {
    let parsed: URL
    try {
      parsed = new URL(raw)
    } catch {
      out.invalid.push(raw)
      continue
    }
    if (!isBeatportTrackOrReleaseUrl(raw)) {
      out.invalid.push(raw)
      continue
    }
    const canonical = canonicalBeatportCatalogUrl(raw)
    if (!canonical || seen.has(canonical)) continue
    seen.add(canonical)
    const kind = /\/release\//i.test(parsed.pathname) ? 'release' : 'track'
    const id = parsed.pathname.match(/\/(\d+)\/?$/)?.[1]
    if (!id) {
      out.invalid.push(raw)
      continue
    }
    if (kind === 'track' && (await filedBeatportTrack(sb, id))) {
      out.already.push(raw)
      continue
    }
    const { data: existing } = await sb
      .from('chart_import_links')
      .select('status')
      .eq('link_url', canonical)
      .maybeSingle()
    if (existing?.status === 'pending') {
      out.waiting.push(raw)
      continue
    }
    if (existing?.status === 'done') {
      out.already.push(raw)
      continue
    }
    const { error } = await sb.from('chart_import_links').insert({
      link_url: canonical,
      beatport_id: id,
      kind,
      status: 'pending',
    })
    if (error) {
      if (/duplicate|unique/i.test(error.message)) out.waiting.push(raw)
      else throw new Error(error.message)
      continue
    }
    out.queued.push(raw)
  }
  return out
}

/**
 * Lo primero del pase: abre los enlaces que dejó el chat y los publica.
 * La ventana del 8 oct no aplica: el enlace es explícito. Si la ficha no se lee,
 * se queda pendiente para el día siguiente.
 */
async function publishPendingChatLinks(
  sb: ReturnType<typeof createServiceSupabase>,
  cache: Map<string, EditionState>,
  known: KnownTracks,
  readTracks: (url: string) => Promise<BeatportPickInput[]>,
  say: (line: string) => void,
): Promise<number> {
  const { data, error } = await sb
    .from('chart_import_links')
    .select('id, link_url, kind')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(CHAT_LINKS_PER_PASS)
  if (error) throw new Error(error.message)
  const rows = (data || []) as Pick<ChartImportLinkRow, 'id' | 'link_url' | 'kind'>[]
  if (!rows.length) return 0
  say(`Enlaces del chat: ${rows.length}`)
  let inserted = 0
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    if (!row) continue
    if (i > 0) await pauseBetweenBeatportPages()
    try {
      const tracks = await readTracks(row.link_url)
      if (!tracks.length) {
        await sb.from('chart_import_links').update({ error: 'La ficha no trajo temas' }).eq('id', row.id)
        say(`  sin temas: ${row.link_url}`)
        continue
      }
      let failed = 0
      for (const pick of tracks) {
        const id = beatportIdFromLink(pick.link_url)
        if (id && known.ids.has(id)) continue
        const identity = trackDisplayIdentityKey(pick.title, pick.mix_name, pick.artists)
        if (identity && known.identities.has(identity)) continue
        try {
          const pub = await publishFeaturedPick(sb, cache, pick)
          if (id) known.ids.add(id)
          if (identity) known.identities.add(identity)
          if (pub.status === 'inserted') {
            inserted += 1
            say(`  Publicado (chat): ${pick.artists.map((a) => a.name).join(', ')} — ${pick.title}`)
          }
        } catch (e) {
          failed += 1
          say(`  ${shortImportError(e instanceof Error ? e.message : String(e))}`)
        }
      }
      if (failed > 0) {
        await sb.from('chart_import_links').update({ error: 'No se pudo publicar' }).eq('id', row.id)
        continue
      }
      await sb
        .from('chart_import_links')
        .update({ status: 'done', read_at: new Date().toISOString(), error: null })
        .eq('id', row.id)
    } catch (e) {
      await sb
        .from('chart_import_links')
        .update({ error: shortImportError(e instanceof Error ? e.message : String(e)) })
        .eq('id', row.id)
      say(`  no se leyó: ${row.link_url}`)
    }
  }
  return inserted
}

function shortImportError(raw: string): string {
  if (/libnss3\.so/.test(raw)) {
    return 'El navegador del servidor no ha arrancado (falta libnss3). Beatport no se ha leído.'
  }
  const line = raw.split('\n').map((s) => s.trim()).find(Boolean) || raw
  return line.length > 240 ? `${line.slice(0, 237)}…` : line
}

function beatportIdFromLink(url: string): string {
  const m = String(url || '').match(/\/track\/[^/]+\/(\d+)/i)
  return m ? m[1] : ''
}

function genreTracksUrl(page: number, fromDate: string): string {
  const q = new URLSearchParams({
    page: String(page),
    per_page: String(PER_PAGE),
    publish_date: `${fromDate}:`,
  })
  return `${GENRE_TRACKS}?${q.toString()}`
}

function artistTracksUrl(slug: string, id: string, fromDate: string, page: number): string {
  const q = new URLSearchParams({
    page: String(page),
    per_page: String(PER_PAGE),
    publish_date: `${fromDate}:`,
  })
  return `https://www.beatport.com/artist/${slug}/${id}/tracks?${q.toString()}`
}

function tracksFromNext(nd: unknown, pageUrl: string, fromDate: string): { count: number; tracks: BeatportPickInput[] } {
  const queries =
    (nd as { props?: { pageProps?: { dehydratedState?: { queries?: { queryKey?: unknown[]; state?: { data?: { count?: number; results?: Record<string, unknown>[] } } }[] } } } })
      ?.props?.pageProps?.dehydratedState?.queries || []
  const q = queries.find((item) => Array.isArray(item.queryKey) && item.queryKey[0] === 'tracks')
  const data = q?.state?.data
  const results = Array.isArray(data?.results) ? data.results : []
  const tracks: BeatportPickInput[] = []
  for (const raw of results) {
    const release = (raw.release as Record<string, unknown> | undefined) || {}
    const label =
      (raw.label as { name?: string } | undefined) ||
      (release.label as { name?: string } | undefined)
    const normalized = {
      ...raw,
      release: { ...release, ...(label ? { label } : {}) },
    }
    const pick = pickFromTrackBlob(normalized)
    if (pick?.title && pick.release_date && pick.release_date >= fromDate) tracks.push(pick)
  }
  if (!tracks.length) {
    const parsed = findAllTracksFromNextData(
      nd as Parameters<typeof findAllTracksFromNextData>[0],
      pageUrl,
    ).filter((p) => p.release_date && p.release_date >= fromDate)
    return { count: Number(data?.count) || parsed.length, tracks: parsed }
  }
  return { count: Number(data?.count) || tracks.length, tracks }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} no respondió en ${Math.round(ms / 1000)} s`)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

async function readGenrePageFetch(url: string, fromDate: string): Promise<{ count: number; tracks: BeatportPickInput[] } | null> {
  try {
    const html = await fetchBeatportPageHtml(url)
    if (!html.includes('__NEXT_DATA__')) return null
    const nd = extractNextData(html)
    if (!nd) return null
    return tracksFromNext(nd, url, fromDate)
  } catch {
    return null
  }
}

async function openBrowserReader(): Promise<{
  read: (url: string, fromDate: string) => Promise<{ count: number; tracks: BeatportPickInput[] }>
  readTracks: (url: string) => Promise<BeatportPickInput[]>
  close: () => Promise<void>
}> {
  const { chromium } = await import('playwright-core')
  const browser = process.env.VERCEL
    ? await (async () => {
        // Fluid Compute no pone AWS_LAMBDA_JS_RUNTIME. Sin eso, Chromium 131
        // no descomprime al2023.tar.br y el binario muere por libnss3.so.
        const runtime = process.env.AWS_LAMBDA_JS_RUNTIME || ''
        if (!runtime.includes('20.x') && !runtime.includes('22.x')) {
          process.env.AWS_LAMBDA_JS_RUNTIME = 'nodejs22.x'
        }
        const { existsSync, rmSync } = await import('node:fs')
        if (existsSync('/tmp/chromium') && !existsSync('/tmp/al2023/lib/libnss3.so')) {
          rmSync('/tmp/chromium', { force: true })
        }
        const mod = await import('@sparticuz/chromium')
        const bin = mod.default ?? mod
        bin.setGraphicsMode = false
        // Sparticuz mete `--single-process` (vale para Puppeteer) y
        // `--headless='shell'` con comillas. Playwright con eso arranca el
        // proceso y lo cierra antes del primer contexto.
        const args = (bin.args as string[]).filter(
          (arg) => arg !== '--single-process' && !arg.startsWith('--headless'),
        )
        return chromium.launch({
          args: [...args, '--headless=new', '--disable-blink-features=AutomationControlled'],
          executablePath: await bin.executablePath(),
          headless: false,
        })
      })()
    : await chromium.launch({
        channel: 'chrome',
        headless: true,
        args: ['--disable-blink-features=AutomationControlled', '--disable-dev-shm-usage', '--no-sandbox'],
      })
  async function readNextData(url: string, gotoMs: number, waitMs: number): Promise<unknown> {
    const ctx = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      locale: 'en-US',
      viewport: { width: 1366, height: 800 },
    })
    const page = await ctx.newPage()
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: gotoMs })
      const deadline = Date.now() + waitMs
      while (Date.now() < deadline) {
        const has = await page.evaluate(() => !!document.querySelector('script#__NEXT_DATA__')).catch(() => false)
        if (has) break
        await page.waitForTimeout(1200)
      }
      if (url.includes('/search')) {
        const searchDeadline = Date.now() + 12000
        while (Date.now() < searchDeadline) {
          const ready = await page
            .evaluate(() => {
              const el = document.querySelector('script#__NEXT_DATA__')
              return !!el?.textContent?.includes('"track_id"')
            })
            .catch(() => false)
          if (ready) break
          await page.waitForTimeout(400)
        }
      }
      const nd = await page.evaluate(() => {
        const el = document.querySelector('script#__NEXT_DATA__')
        if (!el?.textContent) return null
        return JSON.parse(el.textContent) as unknown
      })
      if (!nd) throw new Error('Beatport no devolvió la ficha (challenge o página vacía)')
      return nd
    } finally {
      await page.close().catch(() => undefined)
      await ctx.close().catch(() => undefined)
    }
  }
  return {
    read: async (url, fromDate) => {
      const nd = await readNextData(url, 90000, 35000)
      return tracksFromNext(nd, url, fromDate)
    },
    readTracks: async (url: string) => {
      let nd: unknown
      try {
        nd = await readNextData(url, 45000, 35000)
      } catch {
        nd = await readNextData(url, 45000, 20000)
      }
      return findAllTracksFromNextData(
        nd as Parameters<typeof findAllTracksFromNextData>[0],
        url,
      )
    },
    close: () => browser.close(),
  }
}

/**
 * Lee pistas de una URL de Beatport. Primero el HTML (rápido). Si Cloudflare
 * responde 403, abre Chrome una sola vez y reutiliza el navegador.
 * El chat y el import de New Releases lo necesitan: el fetch pelado no pasa.
 * `browser: false` se queda en el fetch: en Vercel el Chrome también recibe el challenge
 * y la petición moría por tiempo («Load failed» en el chat, 16 oct 2026).
 */
export function createBeatportPageLoader(opts?: { browser?: boolean }): {
  load: (url: string) => Promise<BeatportPickInput[]>
  close: () => Promise<void>
} {
  let session: Awaited<ReturnType<typeof openBrowserReader>> | null = null
  const browser = opts?.browser !== false
  return {
    async load(url: string) {
      const target = canonicalBeatportCatalogUrl(url)
      try {
        const html = await fetchBeatportPageHtml(target)
        const tracks = resolveTracksFromBeatportHtml(html, target)
        if (tracks.length || !browser) return tracks
      } catch {
        if (!browser) return []
      }
      if (!session) session = await openBrowserReader()
      return session.readTracks(target)
    },
    async close() {
      if (session) await session.close()
      session = null
    },
  }
}

function matchesTop100(pick: BeatportPickInput, keys: Set<string>): boolean {
  const names = new Set<string>()
  for (const artist of pick.artists) {
    const key = normalizeArtistKey(artist.name)
    if (key) names.add(key)
    for (const part of splitArtistCreditsForRanking(artist.name)) {
      const k = normalizeArtistKey(part)
      if (k) names.add(k)
    }
  }
  for (const remixer of extractRemixerNames(pick.mix_name)) {
    const k = normalizeArtistKey(remixer)
    if (k) names.add(k)
  }
  for (const key of names) {
    if (keys.has(key)) return true
  }
  return false
}

type KnownTracks = {
  /** Ids de Beatport ya en catálogo o en la cola. */
  ids: Set<string>
  /**
   * Misma canción con otro id: título + versión + artistas (`trackDisplayIdentityKey`).
   * Thierry D volvió a subir en octubre 14 cortes que ya estaban desde abril–agosto;
   * el id era nuevo y la cola los dio por nuevos (8 oct 2026).
   */
  identities: Set<string>
}

async function loadKnownTracks(sb: ReturnType<typeof createServiceSupabase>): Promise<KnownTracks> {
  type Credit = { title: string | null; mix_name: string | null; artists: unknown }
  const [featured, queued] = await Promise.all([
    fetchAllRows<Credit & { link_url: string | null }>((from, to) =>
      sb
        .from('chart_featured_tracks')
        .select('link_url, title, mix_name, artists')
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAllRows<Credit & { beatport_track_id: string }>((from, to) =>
      sb
        .from('chart_import_queue')
        .select('beatport_track_id, title, mix_name, artists')
        .order('created_at', { ascending: true })
        .range(from, to),
    ),
  ])
  if (featured.error) throw new Error(featured.error.message)
  if (queued.error) throw new Error(queued.error.message)
  const ids = new Set<string>()
  const identities = new Set<string>()
  const remember = (row: Credit) => {
    const key = trackDisplayIdentityKey(row.title, row.mix_name, row.artists)
    if (key) identities.add(key)
  }
  for (const row of featured.data) {
    const id = beatportIdFromLink(row.link_url || '')
    if (id) ids.add(id)
    remember(row)
  }
  for (const row of queued.data) {
    if (row.beatport_track_id) ids.add(row.beatport_track_id)
    remember(row)
  }
  return { ids, identities }
}

async function editionFor(
  sb: ReturnType<typeof createServiceSupabase>,
  cache: Map<string, EditionState>,
  week: string,
): Promise<EditionState> {
  const hit = cache.get(week)
  if (hit) return hit
  const { data: edition, error } = await sb.from('chart_editions').select('id').eq('week_date', week).maybeSingle()
  if (error) throw new Error(error.message)
  let editionId = edition?.id as string | undefined
  if (!editionId) {
    const { data: inserted, error: insErr } = await sb
      .from('chart_editions')
      .insert({
        week_date: week,
        title: `40 Breaks Vitales — ${week}`,
        description_en: `Weekly new releases for ${week}.`,
        description_es: `Novedades de la semana del ${week}.`,
        sources: [],
        is_published: true,
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    if (insErr || !inserted?.id) throw new Error(insErr?.message || 'No se pudo crear la semana')
    editionId = inserted.id as string
  }
  const { data: rows, error: rowErr } = await fetchAllRows<{ link_url?: string; sort_order?: number }>((from, to) =>
    sb
      .from('chart_featured_tracks')
      .select('link_url, sort_order')
      .eq('chart_edition_id', editionId)
      .order('id', { ascending: true })
      .range(from, to),
  )
  if (rowErr) throw new Error(rowErr.message)
  const keys = new Set<string>()
  let maxSo = 0
  for (const r of rows) {
    const k = dedupeKeyForFeaturedLink(String(r.link_url || ''))
    if (k) keys.add(k)
    maxSo = Math.max(maxSo, Number(r.sort_order) || 0)
  }
  const state = { id: editionId, nextSort: maxSo + 1, keys }
  cache.set(week, state)
  return state
}

/**
 * Misma canción ya publicada (título + versión + artistas), aunque Beatport
 * le haya dado otro id en un álbum. No se crea otra fila y no se mueve la
 * fecha del primer lanzamiento. Un mix con nombre propio sí es otro corte.
 * Radio Edit también: no es el Original Mix.
 */
export async function findFeaturedIdentityMatch(
  sb: ReturnType<typeof createServiceSupabase>,
  pick: { title: string; mix_name?: string | null; artists: unknown },
): Promise<{ id: string } | null> {
  const identity = trackDisplayIdentityKey(pick.title, pick.mix_name, pick.artists)
  const title = String(pick.title || '').trim().replace(/[%_\\]/g, '')
  if (!identity || !title) return null
  const { data, error } = await sb
    .from('chart_featured_tracks')
    .select('id, title, mix_name, artists')
    .ilike('title', title)
    .limit(40)
  if (error) throw new Error(error.message)
  const hit = (data || []).find(
    (row) => trackDisplayIdentityKey(row.title, row.mix_name, row.artists) === identity,
  )
  return hit?.id ? { id: String(hit.id) } : null
}

export async function publishFeaturedPick(
  sb: ReturnType<typeof createServiceSupabase>,
  cache: Map<string, EditionState>,
  pick: BeatportPickInput,
): Promise<{ status: 'inserted'; id: string } | { status: 'duplicate' }> {
  const week = chartEditionWeekMondayFromPublish(pick.release_date)
  if (!week) throw new Error('Sin fecha de lanzamiento')
  const state = await editionFor(sb, cache, week)
  const key = dedupeKeyForFeaturedLink(pick.link_url)
  if (state.keys.has(key)) return { status: 'duplicate' }
  if (await findFeaturedIdentityMatch(sb, pick)) return { status: 'duplicate' }
  const beatportId = beatportIdFromLink(pick.link_url)
  if (beatportId) {
    const { data: discarded } = await sb
      .from('chart_import_queue')
      .select('id')
      .eq('beatport_track_id', beatportId)
      .eq('status', 'discarded')
      .limit(1)
    if (discarded?.length) return { status: 'duplicate' }
  }
  if (await findDiscardedIdentityMatch(sb, pick)) return { status: 'duplicate' }
  const artists = pick.artists as ChartFeaturedArtist[]
  const { data: inserted, error } = await sb.from('chart_featured_tracks').insert({
    chart_edition_id: state.id,
    sort_order: state.nextSort,
    title: pick.title,
    mix_name: pick.mix_name || '',
    artists,
    label: pick.label || '',
    platform: 'beatport',
    link_url: pick.link_url,
    link_label: '',
    artwork_url: resolveBeatportImageUrl(pick.artwork_url) || null,
    sample_url: pick.sample_url || null,
    bpm: pick.bpm,
    music_key: pick.music_key || '',
    release_year: pick.release_year,
    release_date: pick.release_date,
    spotify_url: null,
    tidal_url: null,
    note_en: '',
    note_es: '',
  }).select('id').single()
  if (error) {
    if (/duplicate|unique/i.test(error.message)) return { status: 'duplicate' }
    throw new Error(error.message)
  }
  if (!inserted?.id) throw new Error('No se pudo publicar el tema')
  state.keys.add(key)
  state.nextSort += 1
  return { status: 'inserted', id: inserted.id as string }
}

async function rememberQueue(
  sb: ReturnType<typeof createServiceSupabase>,
  pick: BeatportPickInput,
  status: 'pending' | 'approved',
  via: ChartImportVia | null,
  userId: string | null,
): Promise<void> {
  const id = beatportIdFromLink(pick.link_url)
  const { error } = await sb.from('chart_import_queue').insert({
    beatport_track_id: id,
    link_url: pick.link_url,
    title: pick.title,
    mix_name: pick.mix_name || '',
    artists: pick.artists as ChartFeaturedArtist[],
    label: pick.label || '',
    artwork_url: resolveBeatportImageUrl(pick.artwork_url) || null,
    sample_url: pick.sample_url || null,
    bpm: pick.bpm,
    music_key: pick.music_key || '',
    release_date: pick.release_date,
    release_year: pick.release_year,
    status,
    via,
    decided_at: status === 'approved' ? new Date().toISOString() : null,
    decided_by: status === 'approved' ? userId : null,
  })
  if (error && !/duplicate|unique/i.test(error.message)) throw new Error(error.message)
}

/** Fichas de Beatport de los 140 primeros. Un id, una página. Sin DJ Tokyo (id mezclado). */
async function followedBeatportArtists(
  sb: ReturnType<typeof createServiceSupabase>,
  topKeys: Set<string>,
): Promise<{ slug: string; id: string }[]> {
  const rows = await fetchAllPagesParallel<{
    slug: string
    name: string | null
    name_display: string | null
    beatport_id: number | null
  }>(
    () => sb.from('artists').select('id', { count: 'exact', head: true }).not('beatport_id', 'is', null),
    (from, to) =>
      sb
        .from('artists')
        .select('slug, name, name_display, beatport_id')
        .not('beatport_id', 'is', null)
        .order('slug', { ascending: true })
        .range(from, to),
  )
  const out = new Map<string, { slug: string; id: string }>()
  const want = (name: string | null | undefined) => {
    if (!name) return false
    const key = normalizeArtistKey(name)
    if (key && topKeys.has(key)) return true
    return splitArtistCreditsForRanking(name).some((part) => topKeys.has(normalizeArtistKey(part)))
  }
  for (const row of rows) {
    if (!row.beatport_id || !row.slug) continue
    const id = String(row.beatport_id)
    if (SKIP_BEATPORT_IDS.has(id)) continue
    if (!want(row.name) && !want(row.name_display) && !want(row.slug.replace(/-/g, ' '))) continue
    out.set(id, { slug: row.slug, id })
  }
  if (topKeys.has('vazteria x')) out.set('227121', { slug: 'vazteria-x', id: '227121' })
  for (const page of EXTRA_FOLLOW_PAGES) {
    if (!out.has(page.id)) out.set(page.id, page)
  }
  return [...out.values()]
}

/** Página 1 de temas de los 140 primeros, más los fichados aparte (Dubaxface, AceNoise). El favorito pide la 2 y la 3 si hace falta. */
export async function top100ArtistTrackPageUrls(): Promise<string[]> {
  const sb = createServiceSupabase()
  const keys = await loadFollowKeys(sb)
  const artists = await followedBeatportArtists(sb, keys)
  return artists.map((artist) => artistTracksUrl(artist.slug, artist.id, BEATPORT_IMPORT_FROM, 1))
}

/** Una ficha /artist/…/tracks de los 140 primeros publica todos los temas nuevos, como la vía 1 del pase. */
async function publishesWholeArtistPage(
  sb: ReturnType<typeof createServiceSupabase>,
  url: string,
  keys: Set<string>,
): Promise<boolean> {
  let id = ''
  try {
    const match = new URL(url).pathname.match(/\/artist\/[^/]+\/(\d+)\/tracks\/?$/i)
    if (!match?.[1]) return false
    id = match[1]
  } catch {
    return false
  }
  if (SKIP_BEATPORT_IDS.has(id)) return false
  if (EXTRA_FOLLOW_PAGES.some((page) => page.id === id)) return true
  if (id === '227121') return keys.has('vazteria x')
  const { data } = await sb
    .from('artists')
    .select('slug, name, name_display')
    .eq('beatport_id', Number(id))
    .limit(1)
  const row = data?.[0]
  if (!row) return false
  const want = (name: string | null | undefined) => {
    if (!name) return false
    const key = normalizeArtistKey(name)
    if (key && keys.has(key)) return true
    return splitArtistCreditsForRanking(name).some((part) => keys.has(normalizeArtistKey(part)))
  }
  return want(row.name) || want(row.name_display) || want(row.slug?.replace(/-/g, ' '))
}

const STOPPED_BY_EDITOR = 'Parado por el editor.'

function pickLabel(pick: BeatportPickInput): string {
  const who = (pick.artists || []).map((a) => a?.name).filter(Boolean).join(', ')
  const mix = pick.mix_name ? ` (${pick.mix_name})` : ''
  return `${who || '—'} — ${pick.title}${mix}`
}

/** «Parar» de la ventana cierra la fila del pase; el pase lo ve entre página y página. */
async function importRunStopped(sb: ReturnType<typeof createServiceSupabase>, runId: string): Promise<boolean> {
  const { data } = await sb.from('chart_import_runs').select('finished_at').eq('id', runId).maybeSingle()
  return Boolean(data?.finished_at)
}

/**
 * Cierra un pase abierto que ya no avanza. Un pase sano de fichas tarda ~20–25 min
 * y va subiendo `seen`. Colgado: 40 min abierto, o 15 min con `seen` a 0.
 */
export async function closeHungBeatportRuns(): Promise<number> {
  const sb = createServiceSupabase()
  const { data, error } = await sb
    .from('chart_import_runs')
    .select('id, started_at, seen')
    .is('finished_at', null)
  if (error) throw new Error(error.message)
  const now = Date.now()
  let closed = 0
  for (const row of data ?? []) {
    const started = row.started_at ? Date.parse(row.started_at) : NaN
    if (!Number.isFinite(started)) continue
    const age = now - started
    const seen = row.seen ?? 0
    const hung = age >= 40 * 60 * 1000 || (age >= 15 * 60 * 1000 && seen === 0)
    if (!hung) continue
    const { error: closeErr } = await sb
      .from('chart_import_runs')
      .update({
        finished_at: new Date().toISOString(),
        ok: false,
        error: 'Cerrado: pase colgado, se relanza desde el PC.',
      })
      .eq('id', row.id)
      .is('finished_at', null)
    if (closeErr) throw new Error(closeErr.message)
    closed += 1
  }
  return closed
}

/** Hay un pase abierto que todavía puede estar leyendo. */
export async function hasLiveBeatportRun(): Promise<boolean> {
  const sb = createServiceSupabase()
  const { data, error } = await sb
    .from('chart_import_runs')
    .select('id, started_at, seen')
    .is('finished_at', null)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data?.started_at) return false
  const age = Date.now() - Date.parse(data.started_at)
  if (!Number.isFinite(age) || age < 0) return false
  const seen = data.seen ?? 0
  if (age >= 40 * 60 * 1000) return false
  if (age >= 15 * 60 * 1000 && seen === 0) return false
  return true
}

/** Para cualquier pase abierto (el de este botón o el de GitHub). Lo ya guardado se queda. */
export async function stopOpenImportRuns(): Promise<number> {
  const sb = createServiceSupabase()
  const { data, error } = await sb
    .from('chart_import_runs')
    .update({ finished_at: new Date().toISOString(), ok: false, error: STOPPED_BY_EDITOR })
    .is('finished_at', null)
    .select('id')
  if (error) throw new Error(error.message)
  return data?.length ?? 0
}

export async function runBeatportGenreImport(opts: {
  trigger: 'cron' | 'manual'
  userId?: string | null
  /** Fichas de los 140 primeros desde esta fecha, cualquier género. El cron usa el 8 oct. */
  artistSince?: string
  /**
   * Tiempo máximo leyendo Beatport. En Vercel la función muere a los 300 s y,
   * si la matan, el pase queda abierto y sin nada escrito (9 oct 2026). Con
   * presupuesto se para antes, guarda lo leído y deja constancia de que fue parcial.
   * El pase completo corre en GitHub Actions, sin este límite.
   */
  budgetMs?: number
  /**
   * Leer las fichas de los 140 primeros además del listado de Breaks.
   * El cron de las 9:00 no lo pone: esas fichas van en el pase de las 9:30.
   */
  artists?: boolean
  /**
   * Solo las fichas de los 140. Sin listado de Breaks y sin enlaces del chat.
   * Es el pase de las 9:30 (antes 13:00): un tema que sale el mismo día, sin adelanto, entra ese día.
   */
  artistsOnly?: boolean
  /** Solo estas fichas de Beatport (id numérico). No lee el listado de Breaks. */
  artistIds?: string[]
  /**
   * Recorre todas las páginas de la ficha desde el 8 oct, no solo las 3 del pase diario.
   * El cron no lo pone: lo nuevo del día cabe en las primeras páginas.
   */
  artistAllPages?: boolean
  /** Cada paso del pase, para la ventana de «Traer ahora». */
  log?: (line: string) => void
}): Promise<GenreImportResult> {
  const say = (line: string) => {
    console.log(line)
    opts.log?.(line)
  }
  const startedAt = Date.now()
  const onlyArtistIds = (opts.artistIds ?? []).map((id) => id.trim()).filter(Boolean)
  const artistsOnly = Boolean(opts.artistsOnly) || onlyArtistIds.length > 0
  const readArtists = artistsOnly || Boolean(opts.artists) || Boolean(opts.artistSince)
  const outOfTime = () => opts.budgetMs != null && Date.now() - startedAt > opts.budgetMs
  const sb = createServiceSupabase()
  const empty = { seen: 0, queued: 0, auto_approved: 0, skipped_known: 0 }
  // El listado de las 9:00 trae el día en Madrid y los adelantos (fecha futura).
  // artistSince no abre el pasado de ese listado: es de las fichas.
  const genreFrom = madridToday()
  const doGenre = !artistsOnly && madridToday() >= BEATPORT_IMPORT_FROM
  const artistFrom = readArtists ? (opts.artistSince || BEATPORT_IMPORT_FROM) : ''
  const scope = artistsOnly ? 'artists' : readArtists ? 'full' : 'breaks'

  if (!doGenre && !artistFrom) {
    return { ok: true, skipped: 'before-start', ...empty }
  }

  const { data: openRun } = await sb
    .from('chart_import_runs')
    .select('id, started_at')
    .is('finished_at', null)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (openRun?.started_at && Date.now() - Date.parse(openRun.started_at) < 15 * 60 * 1000) {
    say('Ya hay un pase en marcha (GitHub o este botón). Páralo o espera a que acabe.')
    return { ok: true, skipped: 'already-running', ...empty }
  }

  const { data: run, error: runErr } = await sb
    .from('chart_import_runs')
    .insert({ trigger: opts.trigger, ok: false, scope })
    .select('id')
    .single()
  if (runErr || !run?.id) {
    return { ok: false, error: runErr?.message || 'No se pudo abrir el pase', ...empty }
  }

  const result: GenreImportResult = { ok: false, ...empty }
  let published = 0
  let partial: string | null = null
  const stopped = async () => {
    if (!(await importRunStopped(sb, run.id))) return false
    partial = STOPPED_BY_EDITOR
    say('Parado por el editor. Lo leído hasta aquí queda guardado.')
    return true
  }
  try {
    say(artistsOnly
      ? `Pase de fichas de los ${FOLLOW_BOARD_LIMIT} primeros (sin listado de Breaks).`
      : readArtists
        ? `Pase con listado de Breaks y fichas de los ${FOLLOW_BOARD_LIMIT} primeros.`
        : `Pase con el listado de Breaks. Las fichas de los ${FOLLOW_BOARD_LIMIT} primeros van a las 9:30.`)
    if (BEATPORT_PAGE_PAUSE_MS > 0) {
      say(`Pausa de ${BEATPORT_PAGE_PAUSE_MS / 1000} s entre páginas de Beatport.`)
    }
    const known = await loadKnownTracks(sb)
    const fresh: BeatportPickInput[] = []
    const fromArtist = new Set<string>()
    const take = (pick: BeatportPickInput, auto: boolean) => {
      const id = beatportIdFromLink(pick.link_url)
      if (!id) return
      const identity = trackDisplayIdentityKey(pick.title, pick.mix_name, pick.artists)
      if (known.ids.has(id) || (identity && known.identities.has(identity))) {
        result.skipped_known += 1
        known.ids.add(id)
        return
      }
      known.ids.add(id)
      if (identity) known.identities.add(identity)
      fresh.push(pick)
      if (auto) fromArtist.add(id)
    }
    const rankKeys = await loadFollowKeys(sb)
    const cache = new Map<string, EditionState>()
    const noteProgress = async () => {
      await sb
        .from('chart_import_runs')
        .update({
          seen: result.seen,
          queued: result.queued,
          auto_approved: result.auto_approved,
          skipped_known: result.skipped_known,
        })
        .eq('id', run.id)
    }
    const persistFresh = async (label: string) => {
      if (!fresh.length) return
      const batch = fresh.splice(0)
      for (const pick of batch) {
        const id = beatportIdFromLink(pick.link_url)
        if (fromArtist.has(id) || matchesTop100(pick, rankKeys)) {
          const pub = await publishFeaturedPick(sb, cache, pick)
          await rememberQueue(sb, pick, 'approved', 'auto_top100', opts.userId ?? null)
          if (pub.status === 'inserted') {
            result.auto_approved += 1
            published += 1
            say(`  Publicado: ${pickLabel(pick)}`)
          }
        } else {
          await rememberQueue(sb, pick, 'pending', null, null)
          result.queued += 1
          say(`  Por aprobar: ${pickLabel(pick)}`)
        }
      }
      say(`${label}: en cola ${result.queued}, publicados ${result.auto_approved}, ya conocidos ${result.skipped_known}`)
      await noteProgress()
    }
    let browser: Awaited<ReturnType<typeof openBrowserReader>> | null = null
    const dropBrowser = async () => {
      const dying = browser
      browser = null
      if (!dying) return
      await Promise.race([
        dying.close().catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 5000)),
      ])
    }
    const readLimited = async (url: string, fromDate: string) => {
      if (!browser) browser = await withTimeout(openBrowserReader(), 30_000, 'Chrome')
      try {
        return await withTimeout(browser.read(url, fromDate), 40_000, 'Beatport')
      } catch (err) {
        await dropBrowser()
        throw err
      }
    }
    let beatportReads = 0
    const paceBeatport = async () => {
      beatportReads += 1
      if (beatportReads === 1) return
      await pauseBetweenBeatportPages()
    }
    try {
      if (!artistsOnly) {
        try {
          published += await publishPendingChatLinks(sb, cache, known, async (url) => {
            if (!browser) browser = await withTimeout(openBrowserReader(), 30_000, 'Chrome')
            try {
              return await withTimeout(browser.readTracks(url), 40_000, 'Beatport')
            } catch (err) {
              await dropBrowser()
              throw err
            }
          }, say)
        } catch (e) {
          say(`Enlaces del chat: ${shortImportError(e instanceof Error ? e.message : String(e))}`)
        }
      }
      // El listado de Breaks es lo que llena «por aprobar». Se lee y se guarda
      // antes del Top 100: el 14 oct 2026 el pase se quedó en las fichas, GitHub
      // lo cortó a los 40 min y la cola salió vacía porque el guardado era al final.
      if (doGenre) {
        say('Listado de Breaks')
        let total = Infinity
        for (let page = 1; page <= MAX_PAGES && (page - 1) * BEATPORT_PAGE_CAP < total; page++) {
          if (outOfTime()) {
            partial = partial || `Tiempo agotado en la página ${page} del listado de Breaks. El pase de GitHub lo completa.`
            break
          }
          if (await stopped()) break
          const url = genreTracksUrl(page, genreFrom)
          say(`Breaks página ${page}: leyendo…`)
          await paceBeatport()
          let payload = await withTimeout(readGenrePageFetch(url, genreFrom), 12_000, 'Fetch de Breaks').catch(() => null)
          if (!payload) {
            say(`Breaks página ${page}: Beatport no contesta a la lectura directa; pruebo con Chrome (hasta 40 s)…`)
            await paceBeatport()
            try {
              payload = await readLimited(url, genreFrom)
            } catch (err) {
              say(`Breaks página ${page}: ${err instanceof Error ? err.message : err}`)
              await paceBeatport()
              try {
                payload = await readLimited(url, genreFrom)
              } catch (err2) {
                say(`Breaks página ${page} (2º intento): ${err2 instanceof Error ? err2.message : err2}`)
                partial = partial || 'El listado de Breaks no respondió.'
                break
              }
            }
          }
          say(`Breaks página ${page}: ${payload.tracks.length} de hoy`)
          total = payload.count
          result.seen += payload.tracks.length
          for (const pick of payload.tracks) take(pick, false)
          if (payload.tracks.length < BEATPORT_PAGE_CAP) {
            say(payload.tracks.length
              ? 'En esta página se acaban los de hoy. No sigo con el listado.'
              : 'Esta página ya no trae temas de hoy. Paro.')
            break
          }
        }
        await persistFresh('Breaks')
      }
      if (!readArtists) say(`Fichas de los ${FOLLOW_BOARD_LIMIT} primeros: van en el pase de las 9:30.`)
      if (artistFrom && readArtists && !outOfTime() && partial !== STOPPED_BY_EDITOR) {
        const followedAll = await followedBeatportArtists(sb, rankKeys)
        const followed = onlyArtistIds.length
          ? followedAll.filter((artist) => onlyArtistIds.includes(artist.id))
          : followedAll
        say(onlyArtistIds.length
          ? `Fichas pedidas: ${followed.map((artist) => artist.slug).join(', ') || 'ninguna'} (${followed.length} de ${onlyArtistIds.length})`
          : `Los ${FOLLOW_BOARD_LIMIT} primeros con ficha Beatport, más los de fuera del corte: ${followed.length}`)
        let artistsRead = 0
        for (const artist of followed) {
          if (outOfTime()) {
            partial = `Tiempo agotado: leídas ${artistsRead} de ${followed.length} fichas. El pase de GitHub lo completa.`
            break
          }
          if (await stopped()) break
          artistsRead += 1
          say(`Ficha ${artistsRead}/${followed.length} ${artist.slug}`)
          let total = Infinity
          const artistPageCap = opts.artistAllPages ? MAX_PAGES : 3
          for (let page = 1; page <= artistPageCap && (page - 1) * BEATPORT_PAGE_CAP < total; page++) {
            const url = artistTracksUrl(artist.slug, artist.id, artistFrom, page)
            let payload: { count: number; tracks: BeatportPickInput[] }
            await paceBeatport()
            try {
              payload = await readLimited(url, artistFrom)
            } catch (err) {
              say(`  salto ${artist.slug}: ${err instanceof Error ? err.message : err}`)
              break
            }
            total = payload.count
            result.seen += payload.tracks.length
            for (const pick of payload.tracks) take(pick, true)
            if (!payload.tracks.length) break
            if (payload.tracks.length < BEATPORT_PAGE_CAP) break
          }
          if (fresh.length) await persistFresh(artist.slug)
        }
      }
    } finally {
      await dropBrowser()
    }
    // Parcial = lo leído se guarda, pero el pase no cuenta como completo.
    result.ok = !partial
    if (partial) result.error = partial
  } catch (e) {
    result.ok = false
    result.error = shortImportError(e instanceof Error ? e.message : String(e))
  }

  await sb
    .from('chart_import_runs')
    .update({
      finished_at: new Date().toISOString(),
      ok: result.ok,
      seen: result.seen,
      queued: result.queued,
      auto_approved: result.auto_approved,
      skipped_known: result.skipped_known,
      error: result.error ?? null,
    })
    .eq('id', run.id)

  if (published > 0) await revalidateAfterPublish()
  return result
}

// Un tema publicado se ve en /charts (tag public-charts) y en «En Optimal
// Breaks» de la ficha del artista y del sello (tag public-catalog). Las dos.
async function revalidateAfterPublish() {
  try {
    revalidatePublicCharts()
    revalidatePublicCatalog()
  } catch {
    const secret = (process.env.REVALIDATE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
    if (secret) {
      await fetch('https://www.optimalbreaks.com/api/revalidate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ secret, catalog: true }),
      }).catch(() => undefined)
    }
  }
}

/** Listado de Breaks de hoy en Madrid (y adelantos). No abre el pasado. */
export async function breaksListingUrlForEditor(): Promise<string> {
  return genreTracksUrl(1, madridToday())
}

/**
 * Página de Beatport que el editor manda desde su propio Chrome con el botón
 * de favoritos (14 oct 2026: Cloudflare cerró la puerta al pase automático).
 * La lee él, que pasa la verificación. El listado de Breaks se reparte como el pase:
 * Uno de los 140 primeros en los créditos → publicado; el resto → «Por aprobar».
 * Una ficha de temas de uno de esos artistas publica todos los temas nuevos.
 */
export async function ingestBeatportPage(opts: {
  url: string
  nextData: unknown
  userId: string | null
  log?: (line: string) => void
}): Promise<GenreImportResult> {
  const say = (line: string) => opts.log?.(line)
  const empty = { seen: 0, queued: 0, auto_approved: 0, skipped_known: 0 }
  let host = ''
  try {
    host = new URL(opts.url).hostname
  } catch {
    /* url mala */
  }
  if (!/(^|\.)beatport\.com$/i.test(host)) {
    return { ok: false, error: 'Esa página no es de Beatport.', ...empty }
  }
  const isBreaksListing = /\/genre\/breaks-breakbeat-uk-bass\/9\/tracks/i.test(opts.url)
  const fromDate = isBreaksListing ? madridToday() : BEATPORT_IMPORT_FROM
  const { tracks, count } = tracksFromNext(opts.nextData, opts.url, fromDate)
  const dayDone = isBreaksListing && tracks.length < BEATPORT_PAGE_CAP
  if (!tracks.length) {
    return {
      ok: true,
      empty: true,
      day_done: dayDone,
      error: isBreaksListing
        ? 'En esa página no hay temas de hoy.'
        : 'En esa página no hay temas publicados desde el 8 oct 2026.',
      listing_total: count,
      ...empty,
    }
  }

  const sb = createServiceSupabase()
  const { data: run, error: runErr } = await sb
    .from('chart_import_runs')
    .insert({ trigger: 'manual', ok: false })
    .select('id')
    .single()
  if (runErr || !run?.id) {
    return { ok: false, error: runErr?.message || 'No se pudo abrir el pase', ...empty }
  }

  const result: GenreImportResult = {
    ok: false,
    ...empty,
    seen: tracks.length,
    listing_total: count,
    day_done: dayDone,
  }
  let published = 0
  let wasStopped = false
  try {
    say(isBreaksListing
      ? `Página de Beatport recibida: ${tracks.length} temas de hoy.`
      : `Página de Beatport recibida: ${tracks.length} temas desde el 8 oct.`)
    const known = await loadKnownTracks(sb)
    const rankKeys = await loadFollowKeys(sb)
    const publishAll = await publishesWholeArtistPage(sb, opts.url, rankKeys)
    const cache = new Map<string, EditionState>()
    for (const [i, pick] of tracks.entries()) {
      if (i > 0 && i % 25 === 0 && (await importRunStopped(sb, run.id))) {
        wasStopped = true
        say('Parado por el editor. Lo leído hasta aquí queda guardado.')
        break
      }
      const id = beatportIdFromLink(pick.link_url)
      if (!id) continue
      const identity = trackDisplayIdentityKey(pick.title, pick.mix_name, pick.artists)
      if (known.ids.has(id) || (identity && known.identities.has(identity))) {
        result.skipped_known += 1
        continue
      }
      known.ids.add(id)
      if (identity) known.identities.add(identity)
      if (publishAll || matchesTop100(pick, rankKeys)) {
        const pub = await publishFeaturedPick(sb, cache, pick)
        await rememberQueue(sb, pick, 'approved', 'auto_top100', opts.userId)
        if (pub.status === 'inserted') {
          result.auto_approved += 1
          published += 1
          say(`  Publicado: ${pickLabel(pick)}`)
        }
      } else {
        await rememberQueue(sb, pick, 'pending', null, null)
        result.queued += 1
        say(`  Por aprobar: ${pickLabel(pick)}`)
      }
    }
    if (result.skipped_known) say(`Ya estaban en la web o en la cola: ${result.skipped_known}.`)
    result.ok = !wasStopped
    if (wasStopped) result.error = STOPPED_BY_EDITOR
  } catch (e) {
    result.error = shortImportError(e instanceof Error ? e.message : String(e))
  }

  await sb
    .from('chart_import_runs')
    .update({
      finished_at: new Date().toISOString(),
      ok: result.ok,
      seen: result.seen,
      queued: result.queued,
      auto_approved: result.auto_approved,
      skipped_known: result.skipped_known,
      error: result.error ?? null,
    })
    .eq('id', run.id)

  if (published > 0) await revalidateAfterPublish()
  return result
}

/**
 * Quita de New Releases la fila que acaba de crear «Incluir».
 * Solo si el id de Beatport coincide: un duplicado que ya estaba en la web no se toca.
 */
async function unpublishMatchingPick(
  sb: ReturnType<typeof createServiceSupabase>,
  publishedId: string,
  linkUrl: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const want = beatportIdFromLink(linkUrl)
  if (!want) return { ok: false, error: 'Ese tema no tiene id de Beatport' }
  const { data, error } = await sb
    .from('chart_featured_tracks')
    .select('id, link_url')
    .eq('id', publishedId)
    .maybeSingle()
  if (error) return { ok: false, error: error.message }
  if (!data) return { ok: true }
  const got = beatportIdFromLink(String(data.link_url || ''))
  if (got !== want) return { ok: false, error: 'El tema publicado no coincide con la cola' }
  const { error: delErr } = await sb.from('chart_featured_tracks').delete().eq('id', publishedId)
  if (delErr) return { ok: false, error: delErr.message }
  return { ok: true }
}

export async function decideImport(
  id: string,
  action: 'approve' | 'discard' | 'restore',
  userId: string,
  publishedId?: string | null,
): Promise<{ ok: true; published_id: string | null } | { ok: false; error: string }> {
  const sb = createServiceSupabase()
  const { data: row, error } = await sb.from('chart_import_queue').select('*').eq('id', id).maybeSingle()
  if (error) return { ok: false, error: error.message }
  if (!row) return { ok: false, error: 'No está en la cola' }

  if (action === 'restore') {
    if (row.status !== 'discarded' && row.status !== 'approved') {
      return { ok: false, error: 'Ese tema ya no se puede deshacer' }
    }
    if (row.status === 'approved') {
      if (row.via !== 'admin') return { ok: false, error: 'Ese tema lo publicó el pase automático' }
      if (publishedId) {
        const removed = await unpublishMatchingPick(sb, publishedId, row.link_url)
        if (!removed.ok) return removed
      }
    }
    const { error: upErr } = await sb
      .from('chart_import_queue')
      .update({ status: 'pending', via: null, decided_at: null, decided_by: null })
      .eq('id', id)
    if (upErr) return { ok: false, error: upErr.message }
    if (row.status === 'approved' && publishedId) {
      revalidatePublicCharts()
      revalidatePublicCatalog()
    }
    return { ok: true, published_id: null }
  }

  if (row.status !== 'pending') return { ok: false, error: 'Ese tema ya está decidido' }

  if (action === 'discard') {
    const { error: upErr } = await sb
      .from('chart_import_queue')
      .update({
        status: 'discarded',
        via: 'admin',
        decided_at: new Date().toISOString(),
        decided_by: userId,
      })
      .eq('id', id)
    if (upErr) return { ok: false, error: upErr.message }
    return { ok: true, published_id: null }
  }

  const pick: BeatportPickInput = {
    title: row.title,
    mix_name: row.mix_name || '',
    artists: row.artists?.length ? row.artists : [{ name: 'Unknown' }],
    label: row.label || '',
    platform: 'beatport',
    link_url: row.link_url,
    link_label: '',
    artwork_url: row.artwork_url || '',
    sample_url: row.sample_url || '',
    bpm: row.bpm,
    music_key: row.music_key || '',
    release_year: row.release_year,
    release_date: row.release_date,
    note_en: '',
    note_es: '',
  }
  let insertedId: string | null = null
  try {
    const pub = await publishFeaturedPick(sb, new Map(), pick)
    if (pub.status === 'inserted') insertedId = pub.id
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  const { error: upErr } = await sb
    .from('chart_import_queue')
    .update({
      status: 'approved',
      via: 'admin',
      decided_at: new Date().toISOString(),
      decided_by: userId,
    })
    .eq('id', id)
  if (upErr) return { ok: false, error: upErr.message }
  // Sin el tag del catálogo, la ficha del artista tardaba hasta 5 min en
  // enseñar el tema que /charts ya mostraba (Dub Elements, 9 oct 2026).
  revalidatePublicCharts()
  revalidatePublicCatalog()
  return { ok: true, published_id: insertedId }
}
