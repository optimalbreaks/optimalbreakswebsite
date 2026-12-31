/**
 * OPTIMAL BREAKS — Agente redactor de artículos de blog (OpenAI → blog_posts)
 *
 * Índice: scripts/guia-base-datos.mjs → run blog-agent -- …
 *
 * Uso:
 *   npm run db:blog:agent -- que-es-el-breakbeat "¿Qué es el breakbeat?"
 *   npm run db:blog:agent -- slug "Título ES" [--brief notas.txt] [--featured] [--no-search]
 *   npm run db:blog:agent -- slug "Título" --json-only
 *   npm run db:blog:agent -- slug "Título" --save-json
 *   npm run db:blog:agent -- slug --from-json
 *   npm run db:blog:agent -- slug --from-json data/blog/slug.json
 *   npm run db:blog:agent -- --quincena [YYYY-MM-DD último día] [--solo-datos] [--borrador] [--forzar] [--brief notas.txt]
 *   npm run db:blog:agent -- --agenda [YYYY-MM-DD primer día] [--solo-datos] [--borrador] [--forzar [--mantener-textos]]
 *
 *   npm run db:blog:agent -- --trimestre 2026-07 [mismas opciones]
 *   npm run db:blog:agent -- --mes [YYYY-MM] [mismas opciones]
 *   npm run db:blog:agent -- --anio [YYYY] [--textos textos.json] [mismas opciones]
 *
 * --mes (desde oct 2026 sustituye a la quincena): los temas con release en ese mes natural
 * (por defecto, el mes en curso). Slug `mes-breakbeat-<desde>-<hasta>`, ranking de 20,
 * escuchas y votos desde siempre (un adelanto de fin de mes ya suena antes de salir).
 * Se publica al momento aunque el mes no haya cerrado; sin foto de 72 h, la ficha va en directo.
 *   npm run db:blog:agent -- --semana [YYYY-MM-DD lunes] [mismas opciones]
 *
 * --semana: «A día de hoy: los lanzamientos de breakbeat que se esperan…». Los temas con
 * release en esa semana ISO (por defecto, el lunes que viene). Mismo digest que la quincena
 * (kind `semana`, ficha en /blog, no en /topreleases ni en Temazos 2026) más `picks`: los
 * temas con «+» de contacto@eskaladigital.com («La selección de Optimal Breaks»). Escuchas
 * y votos desde siempre, porque un adelanto se oye y se vota antes de salir.
 *
 * --anio (31 dic 2026): «El breakbeat de 2026 en cifras». El mismo digest para el año natural
 * (por defecto, el año en curso en Madrid): temas con salida del 1 de enero al 31 de diciembre,
 * rankings de 20, escuchas y votos como en el trimestre. Añade `festivals`: los diez festivales
 * del año con más artistas del Top 100 en el cartel (a igualdad, el cartel más largo). Kind
 * `anio`, slug `breakbeat-<año>-en-cifras`, ficha en /blog (no entra en /topreleases ni en
 * «Temazos»). --textos <json> usa esos textos ({ excerpt_es, excerpt_en, tags, copy_es, copy_en, caption_es?, caption_en? })
 * y no llama a OpenAI; vale también para mes y trimestre.
 *
 * --quincena: resumen de los 14 días que acaban ese día (por defecto, hoy en Madrid).
 * --trimestre: el mismo artículo para tres meses (primer mes: 01, 04, 07 o 10). Slug
 * `trimestre-breakbeat-<desde>-<hasta>`, título por estación («del verano de 2026»),
 * rankings de 20 y escuchas sin filtro de fecha (se registran desde el 6 oct 2026).
 * La fecha de publicación no es el día del script: 4 días después si cierra el 30 jun
 * (4 jul) y 5 días en los otros cierres (el verano, el 5 oct), a las 10:00 en Madrid.
 * Lanzamientos, Top 100, escuchas, votos (misma regla que /top100, vía
 * /api/public/charts/community-monthly?since&until de producción), sonido,
 * debutantes; solo de temas que salieron en esos 14 días (sin sesiones ni
 * adelantos). Los datos van a `blog_posts.digest` y la ficha
 * los pinta con gráficos y carátulas (FortnightDigest); el modelo solo escribe
 * frases cortas por bloque. Se publica al momento (--borrador para no publicar).
 * Al publicar, los temas del ranking se añaden a la lista de Spotify «Temazos 2026»
 * (`scripts/spotify-temazos.mjs`). Sin token guardado, avisa y sigue.
 * No pisa una quincena publicada salvo con --forzar. --mantener-textos (con --forzar)
 * refresca los datos y conserva título y frases ya publicados. --solo-datos imprime los datos y sale.
 *
 * --agenda: las citas de los 14 días que empiezan ese día (por defecto, hoy en Madrid).
 * Slug `agenda-breakbeat-<desde>-<hasta>`. El digest guarda el texto y las coordenadas
 * de cada ciudad (Nominatim; events.coords no se toca) para el mapa por provincias; la
 * ficha lee los eventos en vivo (AgendaDigest) y el vídeo R/F es el reel de carteles.
 * No pisa una agenda publicada salvo con --forzar. --forzar --mantener-textos refresca
 * los lugares y conserva textos y fecha.
 *
 * Modelo por defecto: gpt-5.6-terra (override: OPENAI_BLOG_MODEL o OPENAI_MODEL).
 * Búsqueda web: OpenAI web_search; SerpAPI solo como respaldo.
 * Requiere OPENAI_API_KEY. Para BD: NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
 */

import { spawnSync } from 'child_process'
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'fs'
import { resolve, dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { createClient } from '@supabase/supabase-js'
import { loadEnvLocal, supabaseApiCredentials } from './lib/artist-upsert.mjs'
import { pingPublicRevalidate } from './lib/ping-public-revalidate.mjs'
import {
  fetchWebResearchContext,
  openAiChatCompletionsBody,
  resolveOpenAiModel,
} from './lib/openai-editorial.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')

const SYSTEM_PROMPT_PATH = join(__dirname, 'prompts', 'blog-agente-system.txt')
const VALID_CATEGORIES = ['article', 'ranking', 'retrospective', 'interview', 'review', 'opinion']

loadEnvLocal()

/** Los temas del artículo (quincena o trimestre) entran en la lista «Temazos 2026». */
function syncTemazosPlaylist() {
  const script = join(__dirname, 'spotify-temazos.mjs')
  const r = spawnSync(process.execPath, ['--import', 'tsx', script], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, OB_TEMAZOS_OPTIONAL: '1' },
  })
  if (r.status) console.warn(`[blog-agent] La lista Temazos 2026 no se actualizó (código ${r.status}).`)
}

function loadSystemPrompt() {
  if (!existsSync(SYSTEM_PROMPT_PATH)) {
    console.error('Falta el prompt:', SYSTEM_PROMPT_PATH)
    process.exit(1)
  }
  return readFileSync(SYSTEM_PROMPT_PATH, 'utf8').trim()
}

function escHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function inlineFormat(s) {
  // Marcadores temporales para imágenes, links internos y https antes de ** y escape
  const marked = s
    .replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/gi, '\0IMG\0$1\0$2\0')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, '\0EXT\0$1\0$2\0')
    .replace(/\[([^\]]+)\]\((\/[a-z0-9/_-]*)\)/gi, '\0LINK\0$1\0$2\0')
  const parts = marked.split(/\*\*/)
  let html = parts.map((p, i) => (i % 2 ? `<strong>${escHtml(p)}</strong>` : escHtml(p))).join('')
  html = html.replace(
    /\0LINK\0([^\0]+)\0(\/[^\0]+)\0/g,
    (_, label, href) => `<a href="${escHtml(href)}">${escHtml(label)}</a>`,
  )
  html = html.replace(
    /\0EXT\0([^\0]+)\0([^\0]+)\0/g,
    (_, label, href) =>
      `<a href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">${escHtml(label)}</a>`,
  )
  html = html.replace(
    /\0IMG\0([^\0]*)\0([^\0]+)\0/g,
    (_, alt, src) => `<img src="${escHtml(src)}" alt="${escHtml(alt)}" />`,
  )
  return html
}

/** Misma lógica ligera que import-blog-from-csv (markdown → HTML para BD). */
function markdownishToHtml(src) {
  if (!src || !src.trim()) return '<p></p>'
  const lines = src.replace(/\r\n/g, '\n').split('\n')
  const out = []
  let para = []

  function flushPara() {
    if (para.length) {
      out.push(`<p>${para.map(inlineFormat).join(' ')}</p>`)
      para = []
    }
  }

  let i = 0
  while (i < lines.length) {
    const raw = lines[i]
    const t = raw.trim()
    if (!t) {
      flushPara()
      i++
      continue
    }
    if (t === '---') {
      flushPara()
      out.push('<hr/>')
      i++
      continue
    }
    const imgBlock = t.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)$/i)
    if (imgBlock) {
      flushPara()
      out.push(`<img src="${escHtml(imgBlock[2])}" alt="${escHtml(imgBlock[1])}" />`)
      i++
      continue
    }
    if (t.startsWith('#### ')) {
      flushPara()
      out.push(`<h4>${inlineFormat(t.slice(5))}</h4>`)
      i++
      continue
    }
    if (t.startsWith('### ')) {
      flushPara()
      out.push(`<h3>${inlineFormat(t.slice(4))}</h3>`)
      i++
      continue
    }
    if (t.startsWith('## ')) {
      flushPara()
      out.push(`<h2>${inlineFormat(t.slice(3))}</h2>`)
      i++
      continue
    }
    if (t.startsWith('# ') && !t.startsWith('##')) {
      flushPara()
      out.push(`<h2>${inlineFormat(t.slice(2))}</h2>`)
      i++
      continue
    }
    if (t.startsWith('- ') || t.startsWith('* ')) {
      flushPara()
      const items = []
      while (i < lines.length) {
        const L = lines[i].trim()
        if (!L) break
        if (!(L.startsWith('- ') || L.startsWith('* '))) break
        items.push(`<li>${inlineFormat(L.slice(2))}</li>`)
        i++
      }
      out.push(`<ul>${items.join('')}</ul>`)
      continue
    }
    para.push(t)
    i++
  }
  flushPara()
  return out.join('\n')
}

function excerptFromBody(html, max = 220) {
  const plain = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (plain.length <= max) return plain
  const cut = plain.slice(0, max)
  const sp = cut.lastIndexOf(' ')
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut) + '…'
}

function buildUserPrompt({ slug, titleHint, brief, research, featured }) {
  let s = `Genera el JSON del artículo de blog siguiendo el prompt de sistema (redactor Optimal Breaks).

slug (kebab-case EXACTO): ${slug}
Título orientativo (ES; puedes afinar wording SEO sin cambiar el sentido): ${titleHint}
`
  if (featured) {
    s += `\nis_featured: true (pillar / home).\n`
  }
  if (research) {
    s += `
CONTEXTO DE BÚSQUEDA WEB (puede contener errores; contrasta y no inventes cifras exactas sin soporte):
---
${research}
---
`
  } else {
    s +=
      '\nNo hay contexto web adicional; usa conocimiento fiable hasta tu fecha de corte y sé conservador.\n'
  }
  if (brief) {
    s += `
BRIEF / NOTAS DEL EDITOR (máxima prioridad si hay conflicto):
---
${brief}
---
`
  }
  s += `
CHECKLIST:
- Solo un objeto JSON parseable; sin markdown fuera del JSON.
- slug EXACTO: "${slug}"
- body_md_es y body_md_en en markdown ligero (## / ### / ** / listas / [texto](/ruta)); SIN HTML.
- No repetir el título como primera línea del cuerpo.
- Enlaces internos relativos cuando aporten: /history /artists /labels /scenes /charts /mixes.
`
  return s
}

async function openAiJson({ system, user }) {
  const key = process.env.OPENAI_API_KEY?.trim()
  if (!key) throw new Error('Falta OPENAI_API_KEY en .env.local')
  const model = resolveOpenAiModel('OPENAI_BLOG_MODEL')
  console.log(`[blog-agent] Modelo redacción: ${model}`)

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(
      openAiChatCompletionsBody({
        model,
        temperature: 0.35,
        maxCompletionTokens: 16_000,
        responseFormat: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    ),
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`OpenAI ${res.status}: ${err}`)
  }
  const data = await res.json()
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('Respuesta OpenAI vacía')
  let raw = content.trim()
  if (raw.startsWith('```')) {
    raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  }
  try {
    return JSON.parse(raw)
  } catch (e) {
    throw new Error(`JSON del modelo no parseable: ${e.message}`)
  }
}

function uniqueTags(arr) {
  if (!Array.isArray(arr)) return ['breakbeat']
  const seen = new Set()
  const out = []
  for (const x of arr) {
    const t = String(x ?? '')
      .trim()
      .toLowerCase()
    if (!t || seen.has(t)) continue
    seen.add(t)
    out.push(t)
  }
  return out.length ? out.slice(0, 12) : ['breakbeat']
}

function normalizePost(obj, expectedSlug, { featured }) {
  const slug =
    String(obj.slug || expectedSlug)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/^-|-$/g, '') || expectedSlug

  const bodyMdEs = String(obj.body_md_es || obj.content_md_es || '').replace(/&amp;/g, '&').trim()
  const bodyMdEn = String(obj.body_md_en || obj.content_md_en || '').replace(/&amp;/g, '&').trim()
  if (!bodyMdEs || !bodyMdEn) {
    throw new Error('Faltan body_md_es / body_md_en en la respuesta del modelo')
  }

  const content_es = markdownishToHtml(bodyMdEs)
  const content_en = markdownishToHtml(bodyMdEn)

  let excerpt_es = String(obj.excerpt_es || '').trim()
  let excerpt_en = String(obj.excerpt_en || '').trim()
  if (!excerpt_es) excerpt_es = excerptFromBody(content_es)
  if (!excerpt_en) excerpt_en = excerptFromBody(content_en)

  const category = VALID_CATEGORIES.includes(obj.category) ? obj.category : 'article'

  return {
    slug,
    title_es: String(obj.title_es || '').trim() || expectedSlug,
    title_en: String(obj.title_en || '').trim() || expectedSlug,
    excerpt_es,
    excerpt_en,
    content_es,
    content_en,
    category,
    tags: uniqueTags(obj.tags),
    author: String(obj.author || 'Optimal Breaks').trim() || 'Optimal Breaks',
    is_published: obj.is_published !== false,
    is_featured: featured || obj.is_featured === true,
    published_at: (() => {
      const raw = String(obj.published_at || '').trim()
      const parsed = Date.parse(raw)
      return raw && Number.isFinite(parsed) ? new Date(parsed).toISOString() : new Date().toISOString()
    })(),
    image_url: String(obj.image_url || '').trim() || null,
    og_image_url: String(obj.og_image_url || '').trim() || null,
    beatport_tracks: Array.isArray(obj.beatport_tracks) ? obj.beatport_tracks : [],
    beatport_release_url: String(obj.beatport_release_url || '').trim() || null,
    // Guardamos markdown fuente en JSON local (no columna BD)
    _body_md_es: bodyMdEs,
    _body_md_en: bodyMdEn,
  }
}

// ── Artículo quincenal ──────────────────────────────────────────────────

const SITE_URL = (
  process.env.SITE_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  'https://www.optimalbreaks.com'
).replace(/\/$/, '')

const AGGREGATOR_LABELS = new Set([
  'distrokid', 'tunecore', 'cd baby', 'amuse', 'routenote',
  'united masters', 'unitedmasters', 'artistfy', 'create music group',
])

const madridDay = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' })

function addDaysYmd(ymd, days) {
  const dt = new Date(`${ymd}T12:00:00Z`)
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

/** Trimestre: la fecha del artículo es unos días después de cerrar el periodo, a las 10:00 en Madrid. */
function fechaPublicacionTrimestre(until) {
  const days = until.slice(5) === '06-30' ? 4 : 5
  return `${addDaysYmd(until, days)}T08:00:00.000Z`
}

const normName = (s) =>
  String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

function normUrl(u) {
  const s = String(u || '').trim().toLowerCase()
  if (!s) return ''
  try {
    const url = new URL(s)
    return `${url.host}${url.pathname.replace(/\/$/, '')}`
  } catch {
    return s.replace(/[?#].*$/, '').replace(/\/$/, '')
  }
}

const artistNames = (a) =>
  Array.isArray(a) ? a.map((x) => (x && typeof x === 'object' ? x.name : x)).map((x) => String(x || '').trim()).filter(Boolean) : []

const inc = (m, k, v = 1) => m.set(k, (m.get(k) || 0) + v)
const ranked = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n)

function fechaLarga(ymd, lang) {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  })
}

const SEASONS = {
  '01': { es: 'del invierno', en: 'winter' },
  '04': { es: 'de la primavera', en: 'spring' },
  '07': { es: 'del verano', en: 'summer' },
  '10': { es: 'del otoño', en: 'autumn' },
}

/** `--trimestre 2026-07` → del 1 de julio al 30 de septiembre; el anterior, abril–junio. */
function trimestreDe(ym) {
  const m = /^(\d{4})-(01|04|07|10)$/.exec(ym || '')
  if (!m) throw new Error('--trimestre espera el primer mes del trimestre: 2026-01, 2026-04, 2026-07 o 2026-10')
  const from = `${ym}-01`
  const next = new Date(Date.UTC(Number(m[1]), Number(m[2]) + 2, 1))
  const prev = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 4, 1))
  return { from, until: addDaysYmd(next.toISOString().slice(0, 10), -1), prevFrom: prev.toISOString().slice(0, 10) }
}

/** `--anio 2026` → del 1 de enero al 31 de diciembre; el anterior, el año de antes. */
function anioDe(y) {
  const m = /^(\d{4})$/.exec(y || '')
  if (!m) throw new Error('--anio espera el año: 2026')
  return { from: `${y}-01-01`, until: `${y}-12-31`, prevFrom: `${Number(y) - 1}-01-01` }
}

/** `--mes 2026-10` → del 1 al 31 de octubre; el anterior empieza el 1 de septiembre. */
function mesDe(ym) {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ym || '')
  if (!m) throw new Error('--mes espera el mes: 2026-10')
  const next = new Date(Date.UTC(Number(m[1]), Number(m[2]), 1))
  const prev = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 2, 1))
  return { from: `${ym}-01`, until: addDaysYmd(next.toISOString().slice(0, 10), -1), prevFrom: prev.toISOString().slice(0, 10) }
}

const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** Título fijo: la página recalcula escuchas y votos en directo y los líderes cambian. «Mejores» no: suena a premio. Antes del 6 oct 2026 no hay escuchas, así que el título dice votados. */
const PLAYS_SINCE = '2026-10-06'
function tituloQuincena(from, until, lang, kind = 'quincena') {
  const heard = until >= PLAYS_SINCE
  if (kind === 'anio') {
    return lang === 'es' ? `El breakbeat de ${from.slice(0, 4)} en cifras` : `Breakbeat in ${from.slice(0, 4)}, by the numbers`
  }
  if (kind === 'trimestre') {
    const s = SEASONS[from.slice(5, 7)]
    if (lang === 'es') return `${heard ? 'Los más escuchados' : 'Los más votados'} ${s.es} de ${from.slice(0, 4)}`
    return `The most ${heard ? 'played' : 'voted'} tracks of ${s.en} ${from.slice(0, 4)}`
  }
  if (kind === 'mes') {
    const mi = Number(from.slice(5, 7)) - 1
    const en = new Date(`${from}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })
    if (lang === 'es') return `${heard ? 'Los más escuchados' : 'Los más votados'} de ${MESES_ES[mi]} de ${from.slice(0, 4)}`
    return `The most ${heard ? 'played' : 'voted'} tracks of ${en} ${from.slice(0, 4)}`
  }
  const sameYear = from.slice(0, 4) === until.slice(0, 4)
  const sameMonth = sameYear && from.slice(5, 7) === until.slice(5, 7)
  const d = (ymd, opts) =>
    new Date(`${ymd}T12:00:00Z`).toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-GB', { ...opts, timeZone: 'UTC' })
  const start = d(from, sameMonth ? { day: 'numeric' } : sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' })
  const end = fechaLarga(until, lang)
  if (kind === 'semana') {
    return lang === 'es'
      ? `A día de hoy: los lanzamientos de breakbeat que se esperan del ${start} al ${end}`
      : `As of today: the breakbeat releases expected from ${start} to ${end}`
  }
  if (lang === 'es') return `${heard ? 'Los más escuchados' : 'Los más votados'} del ${start} al ${end}`
  return `The most ${heard ? 'played' : 'voted'} tracks, ${start} to ${end}`
}

function normCredit(s) {
  return String(s || '')
    .replace(/&/g, ' and ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function creditKeysOf(f) {
  const raw = Array.isArray(f.artists)
    ? f.artists.map((x) => (x && typeof x === 'object' ? x.name : x)).filter(Boolean).join(', ')
    : String(f.artists || '')
  const keys = []
  for (const part of raw.split(',')) {
    for (const n of part.split(/\s+(?:&|and|x|vs\.?)\s+/i)) {
      const k = normCredit(n)
      if (k) keys.push(k)
    }
  }
  const mix = String(f.mix_name || '').trim()
  if (/remix/i.test(mix)) {
    const stripped = mix
      .replace(/\s*(?:\d{4}\s+)?(?:extended\s+|club\s+|radio\s+|vip\s+|breakbeat\s+|breaks\s+|break\s+|dub\s+)?remix(?:es)?(?:\s*\([^)]*\))?\s*$/i, '')
      .trim()
    for (const part of stripped.split(',')) {
      for (const n of part.split(/\s+(?:&|and|x|vs\.?)\s+/i)) {
        const k = normCredit(n)
        if (k && k !== 'original' && k !== 'vip') keys.push(k)
      }
    }
  }
  return keys
}

function addSkipName(map, userId, name) {
  const k = normCredit(name)
  if (!userId || !k) return
  if (!map.has(userId)) map.set(userId, new Set())
  map.get(userId).add(k)
}

/** Fichaje, familiar y claim. El sello marcado no entra: su escucha sigue contando en el tema. */
async function loadSelfListenSkip(sb) {
  const map = new Map()
  const [marks, family, claimed] = await Promise.all([
    fetchAllRows(sb, 'editorial_artist_marks', 'id, user_id, artist_name'),
    fetchAllRows(sb, 'editorial_family_marks', 'id, user_id, artist_name'),
    fetchAllRows(sb, 'artists', 'id, claimed_by, name, name_display, slug', (q) => q.not('claimed_by', 'is', null)),
  ])
  for (const r of marks) addSkipName(map, r.user_id, r.artist_name)
  for (const r of family) addSkipName(map, r.user_id, r.artist_name)
  for (const a of claimed) {
    addSkipName(map, a.claimed_by, a.name)
    addSkipName(map, a.claimed_by, a.name_display)
    addSkipName(map, a.claimed_by, String(a.slug || '').replace(/-/g, ' '))
  }
  return map
}

function isSelfListen(skip, userId, f) {
  if (!userId) return false
  const keys = skip.get(userId)
  if (!keys) return false
  return creditKeysOf(f).some((k) => keys.has(k))
}

async function fetchAllRows(sb, table, select, apply = (q) => q) {
  const out = []
  for (let from = 0; ; from += 500) {
    const { data, error } = await apply(sb.from(table).select(select)).order('id').range(from, from + 499)
    if (error) throw new Error(`${table}: ${error.message}`)
    out.push(...(data || []))
    if (!data || data.length < 500) break
  }
  return out
}

async function fetchCommunityTop(params) {
  const res = await fetch(`${SITE_URL}/api/public/charts/community-monthly?${params}`)
  if (!res.ok) throw new Error(`Top 100 ${res.status} (${SITE_URL})`)
  return res.json()
}

/** Cuenta editorial: sus «+» son «La selección de Optimal Breaks» del artículo de la próxima semana. */
const EDITOR_EMAIL = 'contacto@eskaladigital.com'

/** Lunes ISO de la semana de `ymd`. Sin fecha: el lunes que viene (hora de Madrid). */
function semanaDe(ymd) {
  if (ymd) {
    const d = new Date(`${ymd}T12:00:00Z`)
    return addDaysYmd(ymd, -((d.getUTCDay() + 6) % 7))
  }
  const today = madridDay(Date.now())
  const d = new Date(`${today}T12:00:00Z`)
  return addDaysYmd(today, 7 - ((d.getUTCDay() + 6) % 7))
}

async function editorUserId(sb) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error(`auth.users: ${error.message}`)
    const hit = data.users.find((u) => u.email?.toLowerCase() === EDITOR_EMAIL)
    if (hit) return hit.id
    if (data.users.length < 1000) break
  }
  throw new Error(`No encuentro la cuenta ${EDITOR_EMAIL}`)
}

/** Temas de `tracks` con «+» del editor (por id de fila o por URL). */
async function editorPicks(sb, tracks) {
  const uid = await editorUserId(sb)
  const ids = tracks.map((f) => f.id)
  const urls = [...new Set(tracks.map((f) => f.link_url).filter(Boolean))]
  const saved = new Set()
  for (let i = 0; i < Math.max(ids.length, urls.length); i += 100) {
    const [a, b] = await Promise.all([
      ids.slice(i, i + 100).length
        ? sb.from('saved_chart_tracks').select('track_id').eq('user_id', uid).eq('track_source', 'featured').in('track_id', ids.slice(i, i + 100))
        : { data: [] },
      urls.slice(i, i + 100).length
        ? sb.from('saved_chart_tracks').select('canonical_url').eq('user_id', uid).in('canonical_url', urls.slice(i, i + 100))
        : { data: [] },
    ])
    if (a.error || b.error) throw new Error(`saved_chart_tracks: ${(a.error || b.error).message}`)
    for (const r of a.data || []) saved.add(r.track_id)
    for (const r of b.data || []) saved.add(normUrl(r.canonical_url))
  }
  return tracks
    .filter((f) => saved.has(f.id) || (f.link_url && saved.has(normUrl(f.link_url))))
    .sort((x, y) => String(x.release_date).localeCompare(String(y.release_date)) || x.title.localeCompare(y.title))
}

/** Temas destacados del artículo de la próxima semana (home y ficha). */
const WEEK_HIGHLIGHTS = 20

/** Mismo recuento que la ficha de la quincena (src/lib/fortnight-live.ts). Requiere `--import tsx`. */
async function loadLiveRanking(from, until, topN) {
  const mod = await import('../src/lib/fortnight-live.ts')
  const fn = mod.loadFortnightLive || mod.default?.loadFortnightLive
  if (typeof fn !== 'function') throw new Error('No se pudo cargar src/lib/fortnight-live.ts')
  return fn(from, until, topN)
}

async function computeQuincena(untilArg, trimestre = null, semana = null, mes = null, anio = null) {
  const creds = supabaseApiCredentials()
  if (!creds) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY')
  const sb = createClient(creds.url, creds.key, { auth: { persistSession: false } })

  const kind = anio ? 'anio' : trimestre ? 'trimestre' : mes ? 'mes' : semana ? 'semana' : 'quincena'
  const period = anio ? anioDe(anio) : trimestre ? trimestreDe(trimestre) : mes ? mesDe(mes) : null
  const until = period ? period.until : semana ? addDaysYmd(semana, 6) : untilArg
  const from = period ? period.from : semana || addDaysYmd(until, -13)
  const prevFrom = period ? period.prevFrom : addDaysYmd(from, semana ? -7 : -14)
  const TOP = trimestre || mes || anio ? 20 : 10
  // Gramática del brief: la quincena / el mes / el trimestre / la semana que viene.
  const G = anio
    ? { del: 'del año', en: 'en el año', esta: 'este año', ant: 'Año anterior', ant_l: 'año anterior', NOM: 'AÑO' }
    : trimestre
    ? { del: 'del trimestre', en: 'en el trimestre', esta: 'este trimestre', ant: 'Trimestre anterior', ant_l: 'trimestre anterior', NOM: 'TRIMESTRE' }
    : mes
      ? { del: 'del mes', en: 'en el mes', esta: 'este mes', ant: 'Mes anterior', ant_l: 'mes anterior', NOM: 'MES' }
      : semana
      ? { del: 'de la semana', en: 'en la semana', esta: 'la semana que viene', ant: 'Semana en curso', ant_l: 'semana en curso', NOM: 'PRÓXIMA SEMANA' }
      : { del: 'de la quincena', en: 'en la quincena', esta: 'esta quincena', ant: 'Quincena anterior', ant_l: 'quincena anterior', NOM: 'QUINCENA' }
  const inWin = (d) => d >= from && d <= until
  // Un adelanto se escucha antes de salir: la semana que viene y el mes cuentan todas las escuchas.
  // El año cuenta todas las escuchas guardadas, como la página en directo (sin corte de fecha).
  const sinceIso = semana || mes ? `${PLAYS_SINCE}T00:00:00Z` : `${addDaysYmd(from, -1)}T00:00:00Z`

  const [editions, featAll, artistRows, labelRows] = await Promise.all([
    fetchAllRows(sb, 'chart_editions', 'id, is_published, week_date'),
    fetchAllRows(
      sb,
      'chart_featured_tracks',
      'id, chart_edition_id, title, mix_name, artists, label, bpm, music_key, release_date, release_year, link_url, platform, artwork_url, sample_url, full_audio_url, spotify_url, tidal_url, bandcamp_url',
      (q) => q.not('release_date', 'is', null),
    ),
    fetchAllRows(sb, 'artists', 'id, slug, name, name_display, country'),
    fetchAllRows(sb, 'labels', 'id, slug, name'),
  ])
  const unpublished = new Set(editions.filter((e) => e.is_published === false).map((e) => e.id))
  const weekBy = new Map(editions.map((e) => [e.id, e.week_date]))
  const feat = featAll
    .filter((f) => !unpublished.has(f.chart_edition_id))
    .map((f) => ({ ...f, names: artistNames(f.artists) }))
  const win = feat.filter((f) => inWin(f.release_date))
  const prev = feat.filter((f) => f.release_date >= prevFrom && f.release_date < from)
  const artistBy = new Map()
  for (const a of artistRows) {
    for (const n of [a.name, a.name_display]) if (n && !artistBy.has(normName(n))) artistBy.set(normName(n), a)
  }
  const labelBy = new Map(labelRows.map((l) => [normName(l.name), l]))
  const artistLink = (n) => (artistBy.get(normName(n)) ? `[${n}](/artists/${artistBy.get(normName(n)).slug})` : n)
  const labelLink = (n) => (labelBy.get(normName(n)) ? `[${n}](/labels/${labelBy.get(normName(n)).slug})` : n)
  const trackLine = (f) =>
    `${f.names.map(artistLink).join(', ')} — «${f.title}»${f.mix_name && !/^original mix$/i.test(f.mix_name) ? ` (${f.mix_name})` : ''}${f.label ? ` [${f.label}]` : ''}`

  // Lanzamientos: un disco = mismo sello, mismo día y mismo primer artista.
  const releases = new Map()
  for (const f of win) {
    const key = `${normName(f.label)}|${f.release_date}|${normName(f.names[0])}`
    if (!releases.has(key)) releases.set(key, [])
    releases.get(key).push(f)
  }
  const perArtistTracks = new Map()
  const perArtistReleases = new Map()
  for (const [key, tracks] of releases) {
    const seen = new Set()
    for (const f of tracks) for (const n of f.names) {
      inc(perArtistTracks, n)
      if (!seen.has(n)) { seen.add(n); if (!perArtistReleases.has(n)) perArtistReleases.set(n, new Set()); perArtistReleases.get(n).add(key) }
    }
  }
  const topArtists = [...perArtistTracks.entries()]
    .map(([n, t]) => ({ n, t, r: perArtistReleases.get(n)?.size || 0 }))
    .sort((a, b) => b.t - a.t || b.r - a.r)
    .slice(0, 10)
  const albums = [...releases.values()].filter((t) => t.length >= 6)
    .sort((a, b) => b.length - a.length)
    .map((t) => `${t[0].names.slice(0, 2).map(artistLink).join(', ')} — ${t.length} temas en ${t[0].label || 'sello sin nombre'} (${t[0].release_date})`)

  const labels = new Map()
  for (const f of win) if (f.label && !AGGREGATOR_LABELS.has(normName(f.label))) inc(labels, f.label)
  const remixers = new Map()
  for (const f of win) {
    const mix = normName(f.mix_name)
    if (!/remix|rmx|edit|bootleg|refix|rework/.test(mix)) continue
    for (const n of f.names) if (normName(n) && mix.includes(normName(n))) inc(remixers, n)
  }

  // Beatport da algunos tempos a la mitad o a dos tercios del real: solo los valores centrales
  // (vallas de Tukey, Q1 − 1,5·RIC a Q3 + 1,5·RIC). Mismo cálculo que `centralBpms` en src/lib/fortnight-live.ts.
  const centralBpms = (values) => {
    const v = values.filter((x) => x > 0).sort((x, y) => x - y)
    if (v.length < 8) return v
    const q = (p) => { const i = (v.length - 1) * p; const lo = Math.floor(i); return v[lo] + (v[Math.min(v.length - 1, lo + 1)] - v[lo]) * (i - lo) }
    const range = Math.max(q(0.75) - q(0.25), 2)
    return v.filter((x) => x >= q(0.25) - 1.5 * range && x <= q(0.75) + 1.5 * range)
  }
  const bpms = centralBpms(win.map((f) => Number(f.bpm)).filter(Boolean))
  const prevBpms = centralBpms(prev.map((f) => Number(f.bpm)).filter(Boolean))
  const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : null)
  const bands = new Map()
  for (const b of bpms) { const lo = Math.floor(b / 5) * 5; inc(bands, `${lo}–${lo + 4}`) }
  const keys = new Map()
  for (const f of win) if (f.music_key) inc(keys, f.music_key)

  const seenBefore = new Set(feat.filter((f) => f.release_date < from).flatMap((f) => f.names.map(normName)))
  const debutantes = [...perArtistTracks.keys()].filter((n) => !seenBefore.has(normName(n)))

  const countries = new Map()
  for (const n of perArtistTracks.keys()) {
    const c = String(artistBy.get(normName(n))?.country || '').toUpperCase()
    if (!c) continue
    for (const part of c.split(/[\/,]/).map((x) => x.trim()).filter(Boolean)) {
      const iso = { UK: 'GB', USA: 'US', SPAIN: 'ES', ESPAÑA: 'ES', AUSTRALIA: 'AU', RUSSIA: 'RU', GERMANY: 'DE', FRANCE: 'FR', ITALY: 'IT' }[part]
      inc(countries, iso || part)
    }
  }

  // Top 100 de artistas (all-time) y votos de la quincena, con la misma ruta pública.
  const [board, votes] = await Promise.all([
    fetchCommunityTop(anio ? 'limit=5&artists=100' : 'limit=5'),
    // La semana que viene: los votos llegan antes del lanzamiento, desde siempre hasta el domingo.
    fetchCommunityTop(semana ? `limit=100&until=${until}` : `limit=100&since=${from}&until=${until}`),
  ])
  const votesReady = votes.scope === 'window'
  if (!votesReady) {
    votes.top_tracks = []
    votes.top_artists = []
    votes.totals = null
  }
  const top100 = board.top_artists || []
  const tracksByArtist = (list) => {
    const m = new Map()
    for (const f of list) for (const n of f.names) {
      const k = normName(n)
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(f)
    }
    return m
  }
  const winByArtist = tracksByArtist(win)
  const top100Releases = top100
    .filter((a) => winByArtist.has(normName(a.name)))
    .map((a) => `#${a.rank} ${artistLink(a.name)}: ${[...new Set(winByArtist.get(normName(a.name)).map((f) => `«${f.title}»${f.mix_name && !/^original mix$/i.test(f.mix_name) ? ` (${f.mix_name})` : ''}`))].slice(0, 6).join(', ')}`)

  // Escuchas de la quincena (previews y temas completos en la web).
  // La del fichado, el familiar o el reclamado en un tema que le acredita no cuenta.
  const [plays, selfListenSkip] = await Promise.all([
    fetchAllRows(sb, 'track_play_events', 'id, canonical_key, user_id, created_at', (q) => q.gte('created_at', sinceIso)),
    loadSelfListenSkip(sb),
  ])
  // Las escuchas se registran desde el 6 oct 2026: un trimestre anterior cuenta todas, no las de sus días.
  const playsWin = trimestre || mes || semana || anio ? plays : plays.filter((p) => inWin(madridDay(p.created_at)))
  const featByKey = new Map(feat.filter((f) => f.link_url).map((f) => [normUrl(f.link_url), f]))
  const playCount = new Map()
  for (const p of playsWin) {
    const f = featByKey.get(p.canonical_key.replace(/\/$/, ''))
    if (f && !isSelfListen(selfListenSkip, p.user_id, f)) inc(playCount, f.id)
  }
  const featById = new Map(feat.map((f) => [f.id, f]))
  const playedWin = ranked(new Map([...playCount].filter(([id]) => inWin(featById.get(id).release_date))), TOP)

  // Votos de la quincena, solo de temas que salieron en la quincena.
  const votedWin = (votes.top_tracks || [])
    .filter((t) => {
      const f = featByKey.get(t.canonical_key)
      return inWin(f ? f.release_date : t.release_date)
    })
    .slice(0, TOP)

  const exclusives = win.filter((f) => f.full_audio_url)
  // Los 20 destacados que vienen (igual que el top 20 de la quincena): la selección de la casa
  // primero y, si no llega, el resto de la semana. Manda votos + escuchas de los adelantos;
  // a igualdad, el que sale antes.
  const housePicks = []
  if (semana) {
    const voteUsers = new Map((votes.top_tracks || []).map((t) => [t.canonical_key, t.unique_users || 0]))
    const scoreOf = (f) => (playCount.get(f.id) || 0) + (f.link_url ? voteUsers.get(normUrl(f.link_url)) || 0 : 0)
    const byScore = (list) =>
      [...list].sort((a, b) => scoreOf(b) - scoreOf(a) || String(a.release_date).localeCompare(String(b.release_date)) || a.title.localeCompare(b.title))
    const marked = await editorPicks(sb, win)
    const markedIds = new Set(marked.map((f) => f.id))
    for (const f of [...byScore(marked), ...byScore(win.filter((f) => !markedIds.has(f.id)))]) {
      if (housePicks.length >= WEEK_HIGHLIGHTS) break
      housePicks.push(f)
    }
  }

  // Temas que se podrán escuchar dentro del artículo (Beatport con preview).
  const voteKeys = votedWin.map((t) => t.canonical_key)
  const pick = []
  const addPick = (f) => {
    if (!f || pick.includes(f) || !f.sample_url || !/beatport\.com/i.test(f.link_url || '')) return
    pick.push(f)
  }
  exclusives.forEach(addPick)
  playedWin.forEach(([id]) => addPick(featById.get(id)))
  voteKeys.forEach((k) => { const f = featByKey.get(k); if (f && inWin(f.release_date)) addPick(f) })
  for (const a of top100) for (const f of winByArtist.get(normName(a.name)) || []) if (pick.length < 20) addPick(f)
  const beatportTracks = pick.slice(0, 20).map((f, i) => ({
    position: i + 1,
    title: f.title,
    mix_name: f.mix_name || '',
    artists: f.names.map((name) => ({ name, beatport_url: '' })),
    label: f.label || '',
    bpm: f.bpm ?? null,
    key: f.music_key || '',
    beatport_url: f.link_url,
    artwork_url: f.artwork_url || null,
    sample_url: f.sample_url || null,
    release_year: f.release_year ?? null,
    release_date: f.release_date || null,
    spotify_url: f.spotify_url ?? null,
    tidal_url: f.tidal_url ?? null,
    bandcamp_url: f.bandcamp_url ?? null,
  }))

  // Festivales del año: más artistas del Top 100 de artistas en el cartel; a igualdad, el cartel más largo.
  const festivals = anio ? await loadYearFestivals(sb, from, until, top100) : []

  const L = []
  const sec = (title, lines) => {
    if (!lines.length) return
    L.push(`\n### ${title}`)
    for (const l of lines) L.push(`- ${l}`)
  }
  L.push(`${G.NOM}: del ${from} al ${until} (ambos incluidos). ${G.ant}: del ${prevFrom} al ${addDaysYmd(from, -1)}.`)
  if (trimestre) L.push(`Temporada: ${SEASONS[from.slice(5, 7)].es.replace(/^de la |^del /, '')} de ${from.slice(0, 4)}.`)
  if (semana) {
    const perDay = new Map()
    for (const f of win) inc(perDay, f.release_date)
    sec('Calendario: temas por día de salida', [...perDay.entries()].sort().map(([d, c]) => `${d}: ${c}`))
    sec(
      `Los ${housePicks.length} destacados que vienen (de ${win.length} temas): la selección de Optimal Breaks, ordenada por votos y escuchas de los adelantos`,
      housePicks.map((f, i) => `${i + 1}. ${f.release_date} · ${trackLine(f)}`),
    )
  }
  sec('Panorama de lanzamientos (New Releases de /charts, fecha de salida en tienda)', [
    `${win.length} temas, ${perArtistTracks.size} artistas acreditados (remixers incluidos), ${new Set(win.map((f) => f.label).filter(Boolean)).size} sellos, ${releases.size} discos/lanzamientos.`,
    // La semana que viene aún se llena con cada anuncio: compararla con la actual engaña.
    ...(semana ? [] : [`${G.ant}: ${prev.length} temas.`]),
  ])
  sec('Artistas con más temas (t = temas, r = discos)', topArtists.map((a) => `${artistLink(a.n)}: ${a.t} temas en ${a.r} lanzamiento(s)`))
  sec(`Discos largos ${G.del} (6 temas o más: son álbumes, no ráfagas de singles)`, albums.slice(0, 6))
  sec('Estrellas del Top 100 de artistas (tablero de /top100, puesto actual) con temas nuevos', top100Releases.slice(0, 20))
  sec('Sellos con más temas (sin agregadores tipo DistroKid)', ranked(labels, 8).map(([n, c]) => `${labelLink(n)}: ${c}`))
  sec(`Remixers ${G.del}`, ranked(remixers, 6).filter(([, c]) => c >= 1).map(([n, c]) => `${artistLink(n)}: ${c} remix(es)`))
  sec(`Lo más escuchado en la web de lo que salió ${G.esta} (puesto; reproducciones)`, playedWin.map(([id, c], i) => `${i + 1}. ${trackLine(featById.get(id))} — ${c}`))
  sec(
    `Lo más votado («+» en Mis Tracks) ${G.en} de lo que salió ${G.en}, mismas reglas que el Top 100`,
    votedWin.map((t, i) => `${i + 1}. ${t.artists} — «${t.title}»${t.mix_name && !/^original mix$/i.test(t.mix_name) ? ` (${t.mix_name})` : ''} — ${t.unique_users} usuario(s)`),
  )
  sec('Radiografía sonora', [
    `BPM medio ${avg(bpms) ?? '—'} (${G.ant_l} ${avg(prevBpms) ?? '—'}), sobre ${bpms.length} temas con BPM.`,
    `Tramos: ${ranked(bands, 5).map(([b, c]) => `${b} BPM: ${c}`).join('; ')}.`,
    `Tonalidades más repetidas: ${ranked(keys, 5).map(([k, c]) => `${k} (${c})`).join(', ')}.`,
  ])
  sec(
    `Debutantes: ${debutantes.length} artistas publican por primera vez en el catálogo`,
    debutantes.length ? [debutantes.slice(0, 30).map(artistLink).join(', ')] : [],
  )
  sec('Países de los artistas con ficha (código ISO)', countries.size ? [ranked(countries, 6).map(([c, n]) => `${c}: ${n}`).join(', ')] : [])
  sec('Exclusivas: tema completo cedido por el artista, se escucha entero gratis en la web', exclusives.map(trackLine))
  sec(
    'Festivales del año con más artistas del Top 100 de artistas en el cartel (fecha · sitio · cartel · del Top 100)',
    festivals.map((f, i) => `${i + 1}. ${f.name} — ${f.date} · ${[f.city, f.country].filter(Boolean).join(', ')} · ${f.lineup} artistas · ${f.top100} del Top 100`),
  )

  const data = L.join('\n')
  const scopeRule = semana
    ? `- El artículo trata SOLO de los temas que salen la semana que viene (del ${from} al ${until}): nada ha salido todavía. Habla en futuro o en presente de anuncio («sale el viernes», «llega», «se espera»). Son adelantos: las fechas pueden moverse; no prometas nada. Nada de sesiones ni de lo que ya salió.
- «picks» presenta los ${WEEK_HIGHLIGHTS} destacados que vienen (la selección de Optimal Breaks): 1–2 frases, cita 2–3 nombres de esa lista. No digas cuál va primero.
- Si un día concentra casi todo (normalmente el viernes), dilo en el intro.`
    : mes
      ? `- El artículo trata SOLO de los temas con fecha de salida en ${MESES_ES[Number(from.slice(5, 7)) - 1]} de ${from.slice(0, 4)}: qué sale, quién lo firma, qué se escucha y se vota. El mes puede estar aún en curso: los últimos días llegan como adelantos que ya suenan en la web. No digas que el mes ha terminado. Nada de sesiones ni de temas de otros meses.`
      : anio
        ? `- El artículo es el balance de ${from.slice(0, 4)}: los temas con fecha de salida en el año, quién los firma, qué se ha escuchado y votado, y los festivales del año. Las escuchas son todas las guardadas en la web hasta hoy (la web las cuenta desde el segundo semestre): no digas que cubren el año entero. «festivals»: 1–2 frases sobre los festivales de la lista, sin repetir cifras.`
      : `- El artículo trata SOLO de los temas que han salido en ${trimestre ? `estos tres meses (${SEASONS[from.slice(5, 7)].es.replace(/^de la |^del /, '')})` : 'estas dos semanas'}: qué ha salido, quién lo firma, qué se ha escuchado y votado. Nada de sesiones, ni de adelantos, ni de lo que saldrá.`
  const brief = `ARTÍCULO ${anio ? 'ANUAL' : trimestre ? 'TRIMESTRAL' : mes ? 'MENSUAL' : semana ? 'DE LA PRÓXIMA SEMANA (A DÍA DE HOY)' : 'QUINCENAL'} DE OPTIMAL BREAKS — DATOS DE LA WEB (fuente única; no inventes ni redondees cifras)
${data}

QUÉ ESCRIBES: SOLO TEXTOS CORTOS
La página ya pinta los datos con gráficos, carátulas, rankings y fotos. Tú pones la voz: frases de revista musical, con gancho, que digan lo que el gráfico no dice (quién destaca, qué sorprende, qué conviene escuchar).
${scopeRule}
- Un texto por bloque: intro, ${semana ? 'picks, ' : ''}artists, top100, labels, sound, debut${anio ? ', festivals' : ''}. released, played y voted van vacíos: la página los escribe sola con el recuento en directo.
- Escuchas y votos cambian cada día: ni en el intro ni en el excerpt digas quién va primero en escuchas o votos.
- intro: 2 frases como máximo. Los demás: 1–2 frases, 40 palabras como máximo cada uno.
- No repitas listas ni cifras que ya enseña el gráfico; cita como mucho 1–3 nombres por bloque.
- En «artists», di si el primero lo es por un álbum largo.
- Escuchas y votos vienen de una comunidad pequeña: puestos, no cifras.
- Texto plano: sin markdown, sin enlaces, sin comillas tipográficas dobles anidadas.
- Nada que no esté en los datos (ni estilo, ni biografía, ni país). Si un bloque no tiene datos, cadena vacía.

Devuelve SOLO este JSON:
{
  "excerpt_es": "1 frase, 150–200 caracteres",
  "excerpt_en": "...",
  "tags": ["${semana ? 'próxima semana' : kind}", "new releases", "breakbeat", "${semana ? 'adelantos' : 'top 100'}", "… 2–4 nombres propios"],
  "copy_es": { "intro": "", ${semana ? '"picks": "", ' : ''}"released": "", "played": "", "voted": "", "artists": "", "top100": "", "labels": "", "sound": "", "debut": ""${anio ? ', "festivals": ""' : ''} },
  "copy_en": { mismas claves, en inglés }
}`

  // Audio del ▶ del artículo: mismo orden que buildFeaturedBundle de /charts.
  const proxied = (u) => {
    try {
      const host = new URL(u).hostname.toLowerCase()
      if (host === 'geo-samples.beatport.com' || host === 'geo-media.beatport.com') return `/api/audio-proxy?url=${encodeURIComponent(u)}`
    } catch { /* url cruda */ }
    return u
  }
  const audioSrc = (f) => {
    if (f.platform === 'bandcamp' && f.link_url) return `/api/bandcamp-preview?track=${encodeURIComponent(f.link_url)}`
    if (f.full_audio_url) return f.full_audio_url
    if (f.sample_url && f.platform !== 'soundcloud') return proxied(f.sample_url)
    return null
  }

  const toTrack = (f, value = 0) => ({
    title: f.title,
    mix_name: f.mix_name || null,
    artists: f.names.join(', '),
    artwork_url: f.artwork_url || null,
    label: f.label || null,
    release_date: f.release_date || null,
    value,
    featured_id: f.id,
    week_date: weekBy.get(f.chart_edition_id) || null,
    external_url: f.link_url || null,
    audio_src: audioSrc(f),
    bpm: f.bpm ?? null,
    music_key: f.music_key || null,
    spotify_url: f.spotify_url ?? null,
    tidal_url: f.tidal_url ?? null,
    bandcamp_url: f.bandcamp_url ?? null,
  })
  const slugOf = (n) => artistBy.get(normName(n))?.slug || null

  const coverSeen = new Set()
  const covers = []
  const pushCover = (u) => { if (u && !coverSeen.has(u) && covers.length < 12) { coverSeen.add(u); covers.push(u) } }
  housePicks.forEach((f) => pushCover(f.artwork_url))
  playedWin.forEach(([id]) => pushCover(featById.get(id)?.artwork_url))
  exclusives.forEach((f) => pushCover(f.artwork_url))
  for (const a of top100) for (const f of winByArtist.get(normName(a.name)) || []) pushCover(f.artwork_url)
  win.forEach((f) => pushCover(f.artwork_url))

  // Cabecera: un tema por tarjeta, solo por escuchas. Los votos tienen su lista más abajo.
  const released = [...win]
    .filter((f) => (playCount.get(f.id) || 0) > 0)
    .sort((a, b) => (playCount.get(b.id) || 0) - (playCount.get(a.id) || 0) || String(b.release_date).localeCompare(String(a.release_date)))
    .slice(0, 20)
    .map((f) => toTrack(f, playCount.get(f.id) || 0))

  const voted = votedWin.map((v) => featByKey.has(v.canonical_key) ? toTrack(featByKey.get(v.canonical_key), v.unique_users) : ({
    title: v.title,
    mix_name: v.mix_name || null,
    artists: v.artists,
    artwork_url: v.artwork_url || null,
    label: v.label || null,
    release_date: v.release_date || null,
    value: v.unique_users,
    featured_id: v.primary?.source === 'featured' ? v.primary.id : null,
    week_date: v.primary?.source === 'featured' ? v.primary.week_date || null : null,
    external_url: v.external_url || v.youtube_url || null,
    audio_src: v.sample_url ? proxied(v.sample_url) : null,
    bpm: v.bpm ?? null,
    music_key: v.music_key || null,
    spotify_url: v.spotify_url ?? null,
    tidal_url: v.tidal_url ?? null,
    bandcamp_url: v.bandcamp_url ?? null,
  }))

  const digest = {
    ...(kind !== 'quincena' ? { kind } : {}),
    ...(semana ? { picks: housePicks.map((f) => toTrack(f)) } : {}),
    from,
    until,
    totals: {
      tracks: win.length,
      artists: perArtistTracks.size,
      labels: new Set(win.map((f) => f.label).filter(Boolean)).size,
      releases: releases.size,
      prev_tracks: prev.length,
    },
    covers,
    copy: null,
    released,
    top100: top100
      .filter((a) => winByArtist.has(normName(a.name)))
      .slice(0, 8)
      .map((a) => ({
        rank: a.rank,
        name: a.name,
        slug: a.slug || slugOf(a.name),
        image_url: a.image_url || null,
        tracks: winByArtist.get(normName(a.name)).slice(0, 6).map((f) => toTrack(f)),
      })),
    played: playedWin.map(([id, c]) => toTrack(featById.get(id), c)),
    voted,
    votes_total: votes.totals?.saves ?? 0,
    voters_total: votes.totals?.unique_users ?? 0,
    artists: topArtists.slice(0, 8).map((a) => ({ name: a.n, slug: slugOf(a.n), tracks: a.t, releases: a.r })),
    labels: ranked(labels, 8).map(([n, c]) => ({ name: n, slug: labelBy.get(normName(n))?.slug || null, tracks: c })),
    sound: {
      avg_bpm: avg(bpms) == null ? null : Number(avg(bpms)),
      prev_avg_bpm: avg(prevBpms) == null ? null : Number(avg(prevBpms)),
      bands: [...bands.entries()]
        .filter(([, c]) => c >= 2)
        .sort((a, b) => parseInt(a[0], 10) - parseInt(b[0], 10))
        .map(([band, count]) => ({ band, count })),
      keys: ranked(keys, 6).map(([key, count]) => ({ key, count })),
    },
    debut: debutantes.slice(0, 24).map((n) => ({ name: n, slug: slugOf(n) })),
    debut_total: debutantes.length,
    ...(anio ? { festivals } : {}),
  }

  // «A día de hoy»: la ficha de la semana no recalcula. Se congela el recuento de la página.
  if (semana) {
    const live = await loadLiveRanking(from, until, TOP)
    Object.assign(digest, {
      released: live.released,
      played: live.played,
      voted: live.voted,
      votes_total: live.votes_total,
      voters_total: live.voters_total,
      played_artists: live.played_artists,
      as_of: live.updated_at,
    })
  }

  return {
    kind,
    from,
    until,
    slug: anio ? `breakbeat-${from.slice(0, 4)}-en-cifras` : `${semana ? 'proxima-semana' : kind}-breakbeat-${from}-${until}`,
    titleHint: tituloQuincena(from, until, 'es', kind),
    brief,
    // La semana que viene: la selección ya va en el digest; la lista de abajo la duplicaría.
    beatportTracks: semana ? [] : beatportTracks,
    votesReady,
    digest,
  }
}

const QUINCENA_SYSTEM = `Eres el editor de Optimal Breaks (revista y archivo de breakbeat, bilingüe ES/EN). Escribes los textos cortos del resumen quincenal, mensual o trimestral. Tono: revista musical con criterio, directo, nada de relleno ni frases infladas, sin meta-comentarios sobre datos o fuentes. Devuelves UN objeto JSON válido y nada más.`

const COPY_KEYS = ['intro', 'picks', 'released', 'played', 'voted', 'artists', 'top100', 'labels', 'sound', 'debut']

function cleanCopy(obj) {
  const out = {}
  for (const k of COPY_KEYS) out[k] = String(obj?.[k] ?? '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
  // Solo el año: el texto del bloque de festivales.
  if (obj?.festivals) out.festivals = String(obj.festivals).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
  return out
}

/** HTML de respaldo (buscador, JSON-LD, RSS): la ficha pinta el digest. */
function digestToHtml(digest, lang) {
  const c = digest.copy[lang]
  const h = (title, text) => (text ? `<h2>${escHtml(title)}</h2>\n<p>${escHtml(text)}</p>` : '')
  const es = lang === 'es'
  const q = digest.kind === 'trimestre'
  const m = digest.kind === 'mes'
  const y = digest.kind === 'anio'
  const fests = (digest.festivals || [])
    .map((f) => `<li>${escHtml(f.name)} — ${escHtml(f.date)}${f.city ? ` — ${escHtml(f.city)}` : ''}</li>`)
    .join('\n')
  const picks = (digest.picks || [])
    .map((t) => `<li>${escHtml(t.release_date || '')} — ${escHtml(t.artists)} — ${escHtml(t.title)}${t.label ? ` [${escHtml(t.label)}]` : ''}</li>`)
    .join('\n')
  return [
    c.intro ? `<p>${escHtml(c.intro)}</p>` : '',
    picks ? `<h2>${es ? `Los ${digest.picks.length} destacados que vienen` : `The ${digest.picks.length} highlights on the way`}</h2>\n${c.picks ? `<p>${escHtml(c.picks)}</p>\n` : ''}<ul>\n${picks}\n</ul>` : '',
    h(es ? 'Lo que ha salido' : y ? 'Out this year' : q ? 'Out this quarter' : m ? 'Out this month' : 'Out this fortnight', c.released),
    h(es ? 'Lo más escuchado' : 'Most played', c.played),
    h(es ? 'Lo más votado' : 'Most voted', c.voted),
    h(es ? 'Quién más ha publicado' : 'Who released the most', c.artists),
    h(es ? 'Estrellas del Top 100 con temas nuevos' : 'Top 100 stars with new music', c.top100),
    h(es ? (y ? 'Sellos del año' : q ? 'Sellos del trimestre' : m ? 'Sellos del mes' : 'Sellos de la quincena') : y ? 'Labels of the year' : q ? 'Labels of the quarter' : m ? 'Labels of the month' : 'Labels of the fortnight', c.labels),
    h(es ? 'Radiografía sonora' : 'Sound check', c.sound),
    h(es ? 'Debutantes' : 'Debut artists', c.debut),
    fests ? `<h2>${es ? 'Los festivales del año' : 'Festivals of the year'}</h2>\n${c.festivals ? `<p>${escHtml(c.festivals)}</p>\n` : ''}<ol>\n${fests}\n</ol>` : '',
  ].filter(Boolean).join('\n')
}

async function upsertBlogPost(row, { refusePublished = false } = {}) {
  const creds = supabaseApiCredentials()
  if (!creds) {
    throw new Error(
      'Faltan NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_SECRET_KEY)',
    )
  }
  const sb = createClient(creds.url, creds.key, { auth: { persistSession: false } })
  const payload = {
    slug: row.slug,
    title_en: row.title_en,
    title_es: row.title_es,
    excerpt_en: row.excerpt_en,
    excerpt_es: row.excerpt_es,
    content_en: row.content_en,
    content_es: row.content_es,
    category: row.category,
    tags: row.tags,
    author: row.author,
    is_published: row.is_published,
    is_featured: row.is_featured,
    published_at: row.published_at,
    image_url: row.image_url,
    og_image_url: row.og_image_url,
    beatport_tracks: Array.isArray(row.beatport_tracks) ? row.beatport_tracks : [],
    beatport_release_url: row.beatport_release_url || null,
  }
  if (row.digest !== undefined) payload.digest = row.digest

  const { data: existing, error: findErr } = await sb
    .from('blog_posts')
    .select('id, image_url, og_image_url, published_at, is_published')
    .eq('slug', row.slug)
    .maybeSingle()
  if (findErr) throw new Error(`Buscar blog_posts: ${findErr.message}`)

  if (existing?.id) {
    if (refusePublished && existing.is_published) {
      throw new Error(`/blog/${row.slug} ya está publicado: no se pisa. Despublícalo en el admin para regenerarlo.`)
    }
    // Conservar portada y fecha original si ya existía
    if (existing.image_url && !payload.image_url) payload.image_url = existing.image_url
    if (existing.og_image_url && !payload.og_image_url) payload.og_image_url = existing.og_image_url
    if (existing.published_at && row.digest?.kind !== 'trimestre') payload.published_at = existing.published_at
    const { error } = await sb.from('blog_posts').update(payload).eq('id', existing.id)
    if (error) throw new Error(`UPDATE blog_posts: ${error.message}`)
    await pingPublicRevalidate({ blogSlug: row.slug })
    return { id: existing.id, action: 'update' }
  }

  const { data, error } = await sb.from('blog_posts').insert(payload).select('id').single()
  if (error) throw new Error(`INSERT blog_posts: ${error.message}`)
  await pingPublicRevalidate({ blogSlug: row.slug })
  return { id: data.id, action: 'insert' }
}

function parseArgs(argv) {
  const out = {
    slug: '',
    titleHint: '',
    briefPaths: [],
    briefInline: '',
    featured: false,
    noSearch: false,
    jsonOnly: false,
    saveJson: false,
    stdout: false,
    fromJson: null,
    quincena: null,
    agenda: null,
    soloDatos: false,
  }
  const pos = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--quincena') {
      const next = argv[i + 1]
      out.quincena = next && /^\d{4}-\d{2}-\d{2}$/.test(next) ? argv[++i] : madridDay(Date.now())
    } else if (a === '--trimestre') out.trimestre = argv[++i] || ''
    else if (a === '--mes') {
      const next = argv[i + 1]
      out.mes = next && /^\d{4}-\d{2}$/.test(next) ? argv[++i] : madridDay(Date.now()).slice(0, 7)
    }
    else if (a === '--semana') {
      const next = argv[i + 1]
      out.semana = semanaDe(next && /^\d{4}-\d{2}-\d{2}$/.test(next) ? argv[++i] : null)
    }
    else if (a === '--agenda') {
      const next = argv[i + 1]
      out.agenda = next && /^\d{4}-\d{2}-\d{2}$/.test(next) ? argv[++i] : madridDay(Date.now())
    }
    else if (a === '--anio') {
      const next = argv[i + 1]
      out.anio = next && /^\d{4}$/.test(next) ? argv[++i] : madridDay(Date.now()).slice(0, 4)
    }
    else if (a === '--textos') out.textos = argv[++i] || ''
    else if (a === '--solo-datos') out.soloDatos = true
    else if (a === '--borrador') out.borrador = true
    else if (a === '--forzar') out.forzar = true
    else if (a === '--mantener-textos') out.mantenerTextos = true
    else if (a === '--featured') out.featured = true
    else if (a === '--no-search') out.noSearch = true
    else if (a === '--json-only') out.jsonOnly = true
    else if (a === '--save-json') out.saveJson = true
    else if (a === '--stdout') out.stdout = true
    else if (a === '--from-json') {
      const next = argv[i + 1]
      if (next && !next.startsWith('-')) out.fromJson = argv[++i]
      else out.fromJson = true
    } else if (a.startsWith('--from-json=')) {
      out.fromJson = a.slice('--from-json='.length)
    } else if (a === '--brief' || a === '--notes') {
      const next = argv[++i]
      if (next) out.briefPaths.push(next)
    } else if (a.startsWith('--brief=')) {
      out.briefPaths.push(a.slice('--brief='.length))
    } else if (!a.startsWith('-')) {
      pos.push(a)
    }
  }
  out.slug = (pos[0] || '').trim()
  out.titleHint = (pos[1] || '').trim()
  return out
}

function loadBrief(paths) {
  const parts = []
  for (const p of paths) {
    const abs = resolve(ROOT, p)
    if (!existsSync(abs)) {
      console.warn('[blog-agent] Brief no encontrado:', abs)
      continue
    }
    parts.push(readFileSync(abs, 'utf8').trim())
  }
  return parts.filter(Boolean).join('\n\n---\n\n')
}

async function mainQuincena(args) {
  console.log(
    args.anio
      ? `[blog-agent] Año ${args.anio}: leyendo datos…`
      : args.trimestre
      ? `[blog-agent] Trimestre ${args.trimestre}: leyendo datos…`
      : args.mes
        ? `[blog-agent] Mes ${args.mes}: leyendo datos…`
        : args.semana
        ? `[blog-agent] Semana que empieza el ${args.semana}: leyendo adelantos…`
        : `[blog-agent] Quincena que acaba el ${args.quincena}: leyendo datos…`,
  )
  const q = await computeQuincena(args.quincena, args.trimestre || null, args.semana || null, args.mes || null, args.anio || null)
  const brief = [q.brief, loadBrief(args.briefPaths)].filter(Boolean).join('\n\n---\n\nNOTAS DEL EDITOR:\n')
  if (!q.votesReady) {
    console.warn(`[blog-agent] ${SITE_URL} aún no filtra el Top 100 por fechas: falta desplegar. Sin bloque de votos.`)
  }
  if (args.soloDatos) {
    console.log(brief)
    console.log(`\n[blog-agent] ${q.beatportTracks.length} temas para el reproductor del artículo.`)
    return
  }
  if (!q.votesReady) throw new Error('Despliega antes de generar el artículo (los votos salen de producción).')
  let raw
  if (args.mantenerTextos) {
    const creds = supabaseApiCredentials()
    const sb = createClient(creds.url, creds.key, { auth: { persistSession: false } })
    const { data: old } = await sb.from('blog_posts').select('title_es, title_en, excerpt_es, excerpt_en, tags, digest').eq('slug', q.slug).maybeSingle()
    if (!old?.digest?.copy) throw new Error(`--mantener-textos: ${q.slug} no tiene textos guardados`)
    console.log('[blog-agent] Datos nuevos, mismos textos')
    raw = { ...old, copy_es: old.digest.copy.es, copy_en: old.digest.copy.en, caption_es: old.digest.caption?.es, caption_en: old.digest.caption?.en }
  } else if (args.textos) {
    // Textos ya escritos (JSON con la misma forma que devuelve el modelo): no se llama a OpenAI.
    const file = resolve(process.cwd(), args.textos)
    if (!existsSync(file)) throw new Error(`--textos: no existe ${file}`)
    raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    if (!raw?.copy_es?.intro || !raw?.copy_en?.intro) throw new Error('--textos: faltan copy_es.intro o copy_en.intro')
    console.log(`[blog-agent] Textos de ${args.textos}`)
  } else {
    console.log('[blog-agent] Redactando…')
    raw = await openAiJson({ system: QUINCENA_SYSTEM, user: brief })
  }
  const live = (c) => ({ ...cleanCopy(c), released: '', played: '', voted: '' })
  // Pie de Instagram del reel que va con el artículo (caption_es / caption_en): la R lo copia tal cual.
  const caption = Object.fromEntries(
    [['es', raw.caption_es], ['en', raw.caption_en]].map(([k, v]) => [k, String(v || '').trim().slice(0, 2200)]).filter(([, v]) => v),
  )
  const digest = { ...q.digest, copy: { es: live(raw.copy_es), en: live(raw.copy_en) }, ...(Object.keys(caption).length ? { caption } : {}) }
  const row = {
    slug: q.slug,
    title_es: tituloQuincena(q.from, q.until, 'es', q.kind),
    title_en: tituloQuincena(q.from, q.until, 'en', q.kind),
    excerpt_es: String(raw.excerpt_es || '').trim() || digest.copy.es.intro,
    excerpt_en: String(raw.excerpt_en || '').trim() || digest.copy.en.intro,
    content_es: digestToHtml(digest, 'es'),
    content_en: digestToHtml(digest, 'en'),
    category: q.kind === 'semana' ? 'article' : 'ranking',
    tags: uniqueTags([q.kind === 'semana' ? 'próxima semana' : q.kind === 'anio' ? q.from.slice(0, 4) : q.kind, ...(Array.isArray(raw.tags) ? raw.tags : [])]),
    author: 'Optimal Breaks',
    is_published: !args.borrador,
    is_featured: false,
    published_at: q.kind === 'trimestre' ? fechaPublicacionTrimestre(q.until) : new Date().toISOString(),
    image_url: q.digest.covers[0] || null,
    og_image_url: null,
    beatport_tracks: q.beatportTracks,
    beatport_release_url: null,
    digest,
  }
  if (args.jsonOnly) {
    console.log(JSON.stringify({ title_es: row.title_es, title_en: row.title_en, excerpt_es: row.excerpt_es, tags: row.tags, copy: digest.copy }, null, 2))
    console.log('[blog-agent] --json-only: sin BD')
    return
  }
  const result = await upsertBlogPost(row, { refusePublished: !args.forzar })
  console.log(`[blog-agent] ${row.is_published ? 'Publicado' : 'Borrador'} (${result.action}) — ${row.title_es}`)
  console.log(`[blog-agent] ${SITE_URL}/es/blog/${row.slug}`)
  if (row.is_published && q.kind !== 'semana' && q.kind !== 'anio') syncTemazosPlaylist()
}

const AGENDA_SYSTEM = `Eres el editor de Optimal Breaks (revista y archivo de breakbeat, bilingüe ES/EN). Escribes el texto corto del artículo de agenda: las citas de breakbeat de los próximos 14 días. Tono: revista musical, directo, con gancho, cerca de «te los vas a perder» sin usar esa frase como título. No cites el número exacto de eventos (la ficha lo calcula en vivo y cambia). No inventes citas, ciudades ni lineups: solo lo que viene en la lista. Devuelves UN objeto JSON válido y nada más, con esta forma:
{"excerpt_es":"","excerpt_en":"","copy_es":{"intro":"","nights":""},"copy_en":{"intro":"","nights":""}}
excerpt: una frase para la tarjeta del blog. intro: dos o tres frases. nights: un párrafo que nombre dos o tres citas de la lista, con su ciudad.`

function ymdOf(iso) {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(iso || ''))
  return m ? m[1] : null
}

function tagNorm(tag) {
  return String(tag || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
}

function eventCancelled(tags) {
  return (tags || []).some((tag) => {
    const n = tagNorm(tag)
    return n === 'cancelado' || n === 'cancelled' || n === 'canceled'
  })
}

function eventPostponed(tags) {
  return (tags || []).some((tag) => {
    const n = tagNorm(tag)
    return n === 'aplazado' || n === 'postponed' || n === 'rescheduled' || n === 'reprogramado'
  })
}

function eventLineup(row) {
  const names = []
  const seen = new Set()
  const push = (raw) => {
    const t = String(raw || '').trim()
    if (!t || seen.has(t.toLowerCase())) return
    seen.add(t.toLowerCase())
    names.push(t)
  }
  for (const n of row.lineup || []) push(n)
  for (const st of row.stages || []) for (const n of st?.lineup || []) push(n)
  return names
}

/** Nombres sueltos de un cartel: «A vs B», «A b2b B», «A & B» o «Grupo (A & B)» cuentan cada uno. */
function lineupSingles(names) {
  const out = []
  for (const raw of names) {
    const parts = String(raw || '')
      .replace(/[()]/g, ' & ')
      .split(/\s+(?:vs\.?|b2b|b3b|feat\.?|ft\.?|&|\+)\s+/i)
    for (const p of parts) {
      const t = p.trim()
      if (t) out.push(t)
    }
  }
  return out
}

/**
 * Festivales del año (artículo `--anio`): los diez con más artistas del Top 100 de artistas
 * en el cartel; a igualdad, el cartel más largo y, después, el que fue antes. Festival =
 * `event_type` festival, etiqueta «festival» o «festival»/«fest» en el nombre. Sin cancelados.
 */
async function loadYearFestivals(sb, from, until, board) {
  const next = addDaysYmd(until, 1)
  const rows = await fetchAllRows(
    sb,
    'events',
    'id,slug,name,date_start,date_end,city,venue,country,lineup,stages,image_url,tags,event_type',
    (q) => q.gte('date_start', from).lt('date_start', next),
  )
  const rankBy = new Map(board.filter((a) => a.rank <= 100).map((a) => [normName(a.name), a.rank]))
  const out = []
  for (const row of rows) {
    if (!row.slug || !row.name || eventCancelled(row.tags)) continue
    const isFestival =
      row.event_type === 'festival' ||
      (row.tags || []).some((t) => tagNorm(t) === 'festival') ||
      /\bfest(ival)?\b/i.test(row.name)
    if (!isFestival) continue
    // Un «A vs B» son dos artistas: el cartel se cuenta nombre a nombre.
    const lineup = [...new Set(lineupSingles(eventLineup(row)).map(normName).filter(Boolean))]
    const ranks = [...new Set(lineup.map((n) => rankBy.get(n)).filter(Boolean))].sort((a, b) => a - b)
    if (!ranks.length) continue
    out.push({
      slug: row.slug,
      name: row.name,
      date: ymdOf(row.date_start),
      date_end: ymdOf(row.date_end) && ymdOf(row.date_end) !== ymdOf(row.date_start) ? ymdOf(row.date_end) : null,
      city: String(row.city || '').trim() || null,
      country: String(row.country || '').trim() || null,
      image_url: row.image_url || null,
      lineup: lineup.length,
      top100: ranks.length,
      best_rank: ranks[0],
    })
  }
  out.sort((a, b) => b.top100 - a.top100 || b.lineup - a.lineup || String(a.date).localeCompare(String(b.date)))
  return out.slice(0, 10)
}

function eventPlace(row) {
  const parts = [row.venue, row.city, row.country].map((s) => String(s || '').trim()).filter(Boolean)
  const out = []
  const seen = new Set()
  for (const p of parts) {
    const k = p.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    out.push(p)
  }
  return out.join(' · ') || String(row.location || '').trim()
}

function tituloAgenda(from, until, lang) {
  const sameYear = from.slice(0, 4) === until.slice(0, 4)
  const sameMonth = sameYear && from.slice(5, 7) === until.slice(5, 7)
  const d = (ymd, opts) =>
    new Date(`${ymd}T12:00:00Z`).toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-GB', { ...opts, timeZone: 'UTC' })
  const start = d(from, sameMonth ? { day: 'numeric' } : sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' })
  const end = fechaLarga(until, lang)
  return lang === 'es'
    ? `Los eventos de breakbeat del ${start} al ${end}`
    : `Breakbeat events, ${start} to ${end}`
}

function agendaTemplate(events) {
  const named = events.slice(0, 3).map((e) => `${e.name}${e.city ? ` (${e.city})` : ''}`).join(', ')
  return {
    excerpt_es: 'Los eventos de breakbeat de las próximas dos semanas. Te los vas a perder.',
    excerpt_en: "The breakbeat events of the next two weeks. You're gonna miss them.",
    copy_es: {
      intro: 'Las próximas dos semanas de breakbeat, en la agenda. Te los vas a perder.',
      nights: named ? `Entre las citas: ${named}.` : 'Esta quincena la agenda está vacía.',
    },
    copy_en: {
      intro: "The next two weeks of breakbeat, on the agenda. You're gonna miss them.",
      nights: named ? `Among the nights: ${named}.` : 'The agenda is empty this fortnight.',
    },
  }
}

function cleanAgendaSide(obj) {
  return {
    intro: String(obj?.intro ?? '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(),
    nights: String(obj?.nights ?? '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(),
  }
}

function agendaToHtml(copy, events, lang) {
  const es = lang === 'es'
  const items = events.map((e) => {
    const who = e.lineup.slice(0, 8).join(', ')
    const mark = e.postponed ? (es ? ' (aplazado)' : ' (postponed)') : ''
    return `<li><strong>${escHtml(e.date)} — ${escHtml(e.name)}</strong>${mark}${e.place ? ` (${escHtml(e.place)})` : ''}${who ? `: ${escHtml(who)}` : ''}</li>`
  }).join('\n')
  return [
    copy.intro ? `<p>${escHtml(copy.intro)}</p>` : '',
    `<h2>${es ? 'Las citas' : 'The nights'}</h2>`,
    copy.nights ? `<p>${escHtml(copy.nights)}</p>` : '',
    items ? `<ul>\n${items}\n</ul>` : `<p>${es ? 'Esta quincena la agenda está vacía.' : 'The agenda is empty this fortnight.'}</p>`,
  ].filter(Boolean).join('\n')
}

async function loadAgendaRows(from, until) {
  const creds = supabaseApiCredentials()
  if (!creds) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_SECRET_KEY)')
  const sb = createClient(creds.url, creds.key, { auth: { persistSession: false } })
  const select = 'id,slug,name,date_start,date_end,city,venue,country,location,lineup,stages,image_url,tags,coords'
  const next = addDaysYmd(until, 1)
  const starting = await fetchAllRows(sb, 'events', select, (q) => q.gte('date_start', from).lt('date_start', next))
  const running = await fetchAllRows(sb, 'events', select, (q) => q.lt('date_start', from).gte('date_end', from))
  const byId = new Map()
  for (const row of [...starting, ...running]) byId.set(row.id, row)
  const events = []
  for (const row of byId.values()) {
    if (eventCancelled(row.tags)) continue
    const date = ymdOf(row.date_start)
    if (!date || !row.slug || !row.name) continue
    const dateEnd = ymdOf(row.date_end)
    const end = dateEnd || date
    if (end < from || date > until) continue
    events.push({
      slug: row.slug,
      name: row.name,
      date,
      dateEnd: dateEnd && dateEnd !== date ? dateEnd : null,
      place: eventPlace(row),
      city: String(row.city || '').trim(),
      country: String(row.country || '').trim(),
      lineup: eventLineup(row),
      postponed: eventPostponed(row.tags),
      image: row.image_url || null,
      hasCoords: Number.isFinite(Number(row.coords?.lat)) && Number.isFinite(Number(row.coords?.lng)) && !!(row.coords?.lat || row.coords?.lng),
    })
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'es'))
  return events
}

/**
 * Cartel de portada: más artistas del Top 100 de artistas en el cartel, mejor puesto,
 * cartel más largo (mismo orden que `compareAgendaHighlights` en src/lib/agenda-nights.ts).
 */
async function agendaCoverImage(events) {
  const key = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()
  const rank = new Map()
  try {
    const res = await fetch(`${SITE_URL}/api/public/charts/community-monthly?limit=100&artists=100`)
    const json = res.ok ? await res.json() : null
    for (const a of json?.top_artists || []) rank.set(key(a.name), a.rank)
  } catch (err) {
    console.warn(`[blog-agent] Sin tablero de artistas para la portada: ${err.message}`)
  }
  const scored = events.filter((e) => e.image).map((e) => {
    const ranks = new Set()
    for (const entry of e.lineup) {
      const clean = entry.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
      for (const part of [clean, ...clean.split(/\s+(?:vs\.?|b2b|&|x|and|y|ft\.?|feat\.?|featuring)\s+|,|\//i)]) {
        const r = rank.get(key(part))
        if (r) ranks.add(r)
      }
    }
    return { e, stars: ranks.size, best: ranks.size ? Math.min(...ranks) : 999 }
  })
  scored.sort((a, b) => b.stars - a.stars || a.best - b.best || b.e.lineup.length - a.e.lineup.length || a.e.date.localeCompare(b.e.date))
  return scored[0]?.e.image || null
}

/** Igual que `agendaPlaceKey` (src/lib/agenda-nights.ts). */
function agendaPlaceKey(city, country) {
  const n = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
  return `${n(city)}|${n(country)}`
}

/** Coordenadas de cada ciudad sin `events.coords` (Nominatim, 1 petición/s). Solo para el mapa del artículo. */
async function geocodeAgendaPlaces(events, previous = {}) {
  const places = {}
  for (const e of events) {
    if (e.hasCoords || !e.city) continue
    const key = agendaPlaceKey(e.city, e.country)
    if (places[key]) continue
    if (previous[key]) {
      places[key] = previous[key]
      continue
    }
    const q = [e.city, e.country].filter(Boolean).join(', ')
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`, {
        headers: { 'User-Agent': 'OptimalBreaks/1.0 (contacto@eskaladigital.com)', 'Accept-Language': 'es' },
      })
      const hit = res.ok ? (await res.json())[0] : null
      if (hit) places[key] = { lat: Math.round(Number(hit.lat) * 1e4) / 1e4, lng: Math.round(Number(hit.lon) * 1e4) / 1e4 }
      else console.warn(`[blog-agent] Sin coordenadas para «${q}»`)
    } catch (err) {
      console.warn(`[blog-agent] Geocodificación fallida para «${q}»: ${err.message}`)
    }
    await new Promise((r) => setTimeout(r, 1100))
  }
  return places
}

async function mainAgenda(args) {
  const from = args.agenda
  const until = addDaysYmd(from, 13)
  console.log(`[blog-agent] Agenda del ${from} al ${until}: leyendo eventos…`)
  const events = await loadAgendaRows(from, until)
  const lines = events.map((e) => {
    const who = e.lineup.slice(0, 8).join(', ')
    return `- ${e.date}${e.dateEnd ? `→${e.dateEnd}` : ''} | ${e.name} | ${e.city || e.place || '—'} | ${who || 'sin lineup'}${e.postponed ? ' | APLAZADO' : ''}`
  })
  const brief = [
    `AGENDA ${from} — ${until}`,
    `${events.length} citas (no cites este número en el texto).`,
    lines.join('\n') || '(ninguna cita en estas dos semanas)',
    loadBrief(args.briefPaths),
  ].filter(Boolean).join('\n\n')
  if (args.soloDatos) {
    console.log(brief)
    return
  }
  const slug = `agenda-breakbeat-${from}-${until}`
  const creds = supabaseApiCredentials()
  const sb = createClient(creds.url, creds.key, { auth: { persistSession: false } })
  const { data: old } = await sb.from('blog_posts').select('excerpt_es, excerpt_en, digest, published_at').eq('slug', slug).maybeSingle()
  console.log('[blog-agent] Geocodificando ciudades para el mapa…')
  const places = await geocodeAgendaPlaces(events, old?.digest?.places || {})
  const fallback = agendaTemplate(events)
  let raw = fallback
  if (args.mantenerTextos) {
    if (!old?.digest?.copy) throw new Error(`--mantener-textos: ${slug} no tiene textos guardados`)
    console.log('[blog-agent] Datos nuevos, mismos textos')
    raw = { excerpt_es: old.excerpt_es, excerpt_en: old.excerpt_en, copy_es: old.digest.copy.es, copy_en: old.digest.copy.en }
  } else {
    try {
      console.log('[blog-agent] Redactando…')
      raw = await openAiJson({ system: AGENDA_SYSTEM, user: brief })
    } catch (e) {
      console.warn(`[blog-agent] Sin texto del modelo, uso la plantilla: ${e.message}`)
    }
  }
  const copy = {
    es: cleanAgendaSide(raw.copy_es) ,
    en: cleanAgendaSide(raw.copy_en),
  }
  if (!copy.es.intro) copy.es = fallback.copy_es
  if (!copy.en.intro) copy.en = fallback.copy_en
  const digest = { kind: 'agenda', from, until, copy, places }
  const row = {
    slug,
    title_es: tituloAgenda(from, until, 'es'),
    title_en: tituloAgenda(from, until, 'en'),
    excerpt_es: String(raw.excerpt_es || '').trim() || copy.es.intro,
    excerpt_en: String(raw.excerpt_en || '').trim() || copy.en.intro,
    content_es: agendaToHtml(copy.es, events, 'es'),
    content_en: agendaToHtml(copy.en, events, 'en'),
    category: 'article',
    tags: uniqueTags(['agenda', 'eventos', 'breakbeat']),
    author: 'Optimal Breaks',
    is_published: !args.borrador,
    is_featured: false,
    published_at: (args.mantenerTextos && old?.published_at) || new Date().toISOString(),
    image_url: await agendaCoverImage(events),
    og_image_url: null,
    beatport_tracks: [],
    beatport_release_url: null,
    digest,
  }
  if (args.jsonOnly) {
    console.log(JSON.stringify({ title_es: row.title_es, title_en: row.title_en, excerpt_es: row.excerpt_es, slug: row.slug, nights: events.length, copy }, null, 2))
    console.log('[blog-agent] --json-only: sin BD')
    return
  }
  const result = await upsertBlogPost(row, { refusePublished: !args.forzar })
  console.log(`[blog-agent] ${row.is_published ? 'Publicado' : 'Borrador'} (${result.action}) — ${row.title_es}`)
  console.log(`[blog-agent] ${events.length} citas`)
  console.log(`[blog-agent] ${SITE_URL}/es/blog/${row.slug}`)
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  // --semana congela el recuento con src/lib/fortnight-live.ts (TypeScript): se relanza con tsx.
  if (args.semana && !process.env.OB_BLOG_TSX) {
    const r = spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, OB_BLOG_TSX: '1' },
    })
    process.exit(r.status ?? 1)
  }
  if (args.agenda) return mainAgenda(args)
  if (args.quincena || args.trimestre || args.mes || args.semana || args.anio) return mainQuincena(args)
  if (!args.slug || (!args.titleHint && !args.fromJson)) {
    console.error(
      'Uso: node scripts/generar-blog-agente.mjs <slug> "Título ES" [--featured] [--brief archivo.txt] [--no-search] [--json-only] [--save-json] [--from-json [ruta]]',
    )
    process.exit(1)
  }

  if (args.fromJson) {
    const jsonPath =
      args.fromJson === true
        ? join(ROOT, 'data', 'blog', `${args.slug}.json`)
        : resolve(ROOT, args.fromJson)
    if (!existsSync(jsonPath)) {
      throw new Error(`No existe ${jsonPath}`)
    }
    console.log('[blog-agent] --from-json:', jsonPath)
    const raw = JSON.parse(readFileSync(jsonPath, 'utf8'))
    const row = normalizePost(raw, args.slug, { featured: args.featured })
    if (args.jsonOnly) {
      console.log('[blog-agent] --json-only: sin BD')
      return
    }
    const result = await upsertBlogPost(row)
    console.log(
      `[blog-agent] OK ${result.action} id=${result.id} → /es/blog/${row.slug} — ${row.title_es}`,
    )
    console.log(
      `[blog-agent] Portada: ${row.image_url || 'null'} (si falta, npm run blog:refresh-images o artwork Beatport)`,
    )
    return
  }

  const system = loadSystemPrompt()
  const brief = loadBrief(args.briefPaths)

  let research = ''
  if (!args.noSearch) {
    const isDefinition = /qu[eé]\s+es\b|what is\b|definici[oó]n/i.test(args.titleHint)
    const q = isDefinition
      ? `${args.titleHint} breakbeat definición qué es`
      : `${args.titleHint} breakbeat Beatport`
    const blogPrompt = isDefinition
      ? `Investiga en la web: ${q}

Devuelve SOLO un resumen factual en texto plano (sin markdown) útil para un artículo enciclopédico sobre breakbeat:
- Definición musical (ritmo, BPM aproximados, contraste con four-on-the-floor)
- Orígenes (breaks, funk/soul, Kool Herc, Amen break si aplica)
- Líneas principales: UK hardcore/rave, big beat, nu skool, Florida breaks, jungle/DnB adyacente, UK bass
- Escenas territoriales relevantes (UK, EE. UU., España/Andalucía) si aparecen en fuentes serias
Incluye URL de fuente junto a datos clave. No inventes.`
      : `Investiga en la web el tema de este artículo editorial de Optimal Breaks: ${args.titleHint}

Devuelve SOLO un resumen factual en texto plano (sin markdown):
- Artista(s), sello, fecha de publicación, catálogo, tracklist, BPM/género si aparecen
- Singles previos que formen parte del disco, charts o apoyo editorial de Beatport
- Contexto de escena (breakbeat, UK bass, Andalucía) y URLs oficiales junto a cada dato
No inventes. Si es un álbum, prioriza la ficha de tienda (Beatport) y la discografía del artista.`
    const web = await fetchWebResearchContext(q, {
      prompt: blogPrompt,
      logPrefix: '[blog-agent]',
    })
    research = web.context
    if (web.source === 'serpapi') console.log('[blog-agent] Fallback SerpAPI…')
  }

  const user = buildUserPrompt({
    slug: args.slug,
    titleHint: args.titleHint,
    brief,
    research,
    featured: args.featured,
  })

  console.log('[blog-agent] Redactando…')
  const raw = await openAiJson({ system, user })
  const row = normalizePost(raw, args.slug, { featured: args.featured })

  const jsonOut = {
    slug: row.slug,
    title_es: row.title_es,
    title_en: row.title_en,
    excerpt_es: row.excerpt_es,
    excerpt_en: row.excerpt_en,
    body_md_es: row._body_md_es,
    body_md_en: row._body_md_en,
    category: row.category,
    tags: row.tags,
    author: row.author,
    is_featured: row.is_featured,
    is_published: row.is_published,
    image_url: row.image_url || null,
    beatport_release_url: row.beatport_release_url || null,
    beatport_tracks: Array.isArray(row.beatport_tracks) ? row.beatport_tracks : [],
  }

  if (args.stdout) {
    process.stdout.write(JSON.stringify(jsonOut, null, 2) + '\n')
  }

  if (args.jsonOnly || args.saveJson) {
    const dir = join(ROOT, 'data', 'blog')
    mkdirSync(dir, { recursive: true })
    const path = join(dir, `${row.slug}.json`)
    writeFileSync(path, JSON.stringify(jsonOut, null, 2) + '\n', 'utf8')
    console.log('[blog-agent] JSON:', path)
  }

  if (args.jsonOnly) {
    console.log('[blog-agent] --json-only: sin BD')
    return
  }

  const result = await upsertBlogPost(row)
  console.log(
    `[blog-agent] OK ${result.action} id=${result.id} → /es/blog/${row.slug} — ${row.title_es}`,
  )
  console.log(
    `[blog-agent] Portada: ${row.image_url || 'null'} (si falta, npm run blog:refresh-images o artwork Beatport)`,
  )
}

main().catch((e) => {
  console.error('[blog-agent]', e.message || e)
  process.exit(1)
})
