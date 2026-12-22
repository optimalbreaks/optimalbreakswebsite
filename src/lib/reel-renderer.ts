// ============================================
// OPTIMAL BREAKS — Reel de Instagram por canción (render en el navegador)
//
// Genera un MP4 (30 s) para los botones de `TrackShareButton` (admins y
// artistas con ficha): «R» → reel vertical 1080×1920 para Instagram; «F» →
// vídeo horizontal 1920×1080 para Facebook; «IG» → Story (imagen fija + audio,
// `renderStillVideo`). Si el tema tiene preview, el vídeo lleva incrustado el
// fragmento elegido en `AudioSegmentPicker` (AAC; ver `share-audio.ts`). Si
// la música oficial está en Instagram, el admin baja a cero el audio original
// y pone la de la plataforma; si no está, publica con nuestro audio.
//
// Todo ocurre en el cliente: Canvas 2D dibuja cada fotograma y WebCodecs
// (VideoEncoder H.264) + `mp4-muxer` lo empaquetan, más rápido que tiempo
// real y sin coste de servidor (Vercel no tiene ffmpeg). Si el navegador no
// tiene WebCodecs, cae a MediaRecorder (tiempo real). Sesiones y páginas, sin
// audio, siguen en 15 s (valor por defecto de `durationSec`).
//
// Los datos (título, artistas, carátula ya recortada como data URL) los da
// `/api/og/story?…&format=json`, la misma lógica que la imagen de Story.
// Estética fanzine: papel, tinta, rojo, amarillo — igual que la Story IG.
// ============================================

import { bakeSetBackground, dominantColor, drawSetFrame, type SetAssets } from './set-reel-design'
import { segmentChannels, videoHasAudibleAudio, type ShareAudioSegment } from './share-audio'
import { madridCalendarDate, releaseBadge, type ReleaseBadge } from './share-track'

export type ReelData = {
  title: string
  artists: string
  meta: string
  kicker: string
  /** data: URL (o mismo origen) de la carátula cuadrada. */
  artwork: string | null
  /** Había carátula (o cartel) y el servidor no pudo bajarla: el vídeo sale sin ella. */
  artworkFailed?: boolean
  lang: 'es' | 'en'
  /** Pulso visual. Sin audio, solo marca el ritmo de la animación. */
  bpm?: number
  /** Fecha de release (YYYY-MM-DD): sello de tinta sobre la funda + cinta superior. */
  releaseDate?: string | null
  /** Año del tema cuando no hay fecha completa (vinilos): basta para «ARCHIVE PICK». */
  year?: number | null
  /** Etiqueta del sello de fecha en lugar de RELEASED / OUT ON (sesiones: «LIVE ON»). */
  stampLabel?: string | null
  /**
   * `set` = sesión de festival (/mixes/<slug>): diseño propio «pase de festival»
   * (`set-reel-design.ts`) con cartel del evento, color del festival y entrada.
   */
  variant?: 'track' | 'set'
  /**
   * Exclusiva (`full_audio_url`): banner en el centro de la funda. El tema se
   * oye entero en la web; el resto de reels son un preview.
   */
  fullTrack?: boolean
  /** Cartel del evento (data URL, vertical) para las sesiones. */
  poster?: string | null
  festival?: string | null
  edition?: string | null
  city?: string | null
  downloadable?: boolean
}

export type ReelFormat = 'vertical' | 'horizontal'

export type ReelOptions = {
  /** `vertical` 1080×1920 (Instagram, por defecto) u `horizontal` 1920×1080 (Facebook). */
  format?: ReelFormat
  durationSec?: number
  fps?: number
  onProgress?: (ratio: number) => void
  /** Audio del tema + arranque elegido. Sin él, el vídeo sale mudo. */
  audio?: ShareAudioSegment | null
}

export type ReelResult = {
  blob: Blob
  mime: string
  ext: 'mp4' | 'webm'
  /** Se pidió audio pero el vídeo final no suena (el navegador no pudo incrustarlo). */
  audioMissing?: boolean
  /** Carátulas o carteles que no cargaron: en el vídeo salen como recuadro negro o sin funda. */
  artMissing?: number
  /** Había un vídeo hecho en la fábrica y no se pudo bajar: este es el del navegador. */
  factoryMissing?: boolean
}

// Tamaño del lienzo del render en curso (lo fija `renderReel` según el formato).
// Un render cada vez: los botones R y F no se lanzan en paralelo.
let W = 1080
let H = 1920
const PAPER = '#e8dcc8'
const INK = '#1a1a1a'
const RED = '#d62828'
const YELLOW = '#f4c430'
const HEAD = "900 {s}px Unbounded, 'Arial Black', system-ui, sans-serif"
const MONO = "{w} {s}px 'Courier Prime', 'Courier New', monospace"

// ---------- utilidades de animación ----------
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3)
const easeBack = (x: number) => {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}
function hash(a: number, b: number) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return s - Math.floor(s)
}
const font = (tpl: string, size: number, weight = 700) =>
  tpl.replace('{s}', String(Math.round(size))).replace('{w}', String(weight))

/** Parte un texto en líneas que caben en `maxW`, bajando el tamaño si hace falta. */
function fitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  tpl: string,
  maxW: number,
  sizes: number[],
  maxLines: number,
): { lines: string[]; size: number } {
  const words = text.split(/\s+/).filter(Boolean)
  for (const size of sizes) {
    ctx.font = font(tpl, size)
    const lines: string[] = []
    let cur = ''
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w
      if (ctx.measureText(next).width <= maxW) cur = next
      else {
        if (cur) lines.push(cur)
        cur = w
      }
    }
    if (cur) lines.push(cur)
    const fits = lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxW)
    if (fits) return { lines, size }
  }
  // Último recurso: el tamaño más pequeño y recorte con «…».
  const size = sizes[sizes.length - 1]
  ctx.font = font(tpl, size)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (ctx.measureText(next).width <= maxW) cur = next
    else {
      lines.push(cur)
      cur = w
      if (lines.length === maxLines) break
    }
  }
  if (lines.length < maxLines && cur) lines.push(cur)
  let last = lines[maxLines - 1] ?? ''
  while (last && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1)
  if (lines.length >= maxLines) lines[maxLines - 1] = `${last}…`
  return { lines: lines.slice(0, maxLines), size }
}

/** Texto con interletrado manual (Safari no tiene `ctx.letterSpacing` en todas las versiones). */
function spacedText(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, spacing: number) {
  const widths = [...text].map((ch) => ctx.measureText(ch).width)
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1)
  let x = cx - total / 2
  ;[...text].forEach((ch, i) => {
    ctx.fillText(ch, x, y)
    x += widths[i] + spacing
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('artwork load failed'))
    img.src = src
  })
}

function makeGrain(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const d = g.createImageData(256, 256)
  for (let i = 0; i < d.data.length; i += 4) {
    const v = Math.random() * 255
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v
    d.data[i + 3] = 255
  }
  g.putImageData(d, 0, 0)
  return c
}

type Assets = {
  art: HTMLImageElement | null
  grain: HTMLCanvasElement
  /** Fondo pre-horneado: carátula desenfocada + semitono + viñeta. */
  bg: HTMLCanvasElement
}

// ---------- layouts ----------
type Layout = {
  /** Zona segura: escala de todo el diseño hacia el centro (el fondo va a sangre). */
  SAFE_SCALE: number
  SAFE_SHIFT_Y: number
  /** Marco papel del «póster» [x, y, w, h] en coordenadas de diseño. */
  FRAME: [number, number, number, number]
  SLEEVE: number
  SLEEVE_X: number
  SLEEVE_Y: number
  VINYL_R: number
  VINYL_SLIDE: number
  /** Pivote del brazo relativo al centro de la funda. */
  ARM_DX: number
  ARM_DY: number
  /** Centro horizontal de la columna de textos. */
  CX: number
  HEADER_Y: number
  KICKER_Y: number
  TEXT_Y: number
  TITLE_MAX_W: number
  TITLE_SIZES: number[]
  TICKER_TOP_Y: number
  TICKER_TOP_ROT: number
  TICKER_BOTTOM_Y: number
  TICKER_BOTTOM_ROT: number
  /** Ecualizador: x inicial, ancho total y línea base. */
  EQ_X: number
  EQ_W: number
  EQ_BASE: number
  /** Etiqueta «NOW PLAYING»: borde derecho y y (relativa al centro de la funda). */
  NOW_RIGHT: number
  NOW_DY: number
  /** Aviso de enlace (centro y textos). */
  LINK_Y: number
  LINK_BIG: string
  /** Sello final «LISTEN NOW» y la URL debajo. */
  STAMP_Y: number
  URL_Y: number
  /** Centro del adhesivo de estado (COMING SOON / NEW RELEASE / ARCHIVE PICK), al pie de la funda. */
  BADGE_X: number
  BADGE_Y: number
}

/**
 * Vertical (Instagram): Instagram amplía el 9:16 en móviles más alargados
 * (iPhone 19,5:9 → recorta ~100 px por lado) y tapa abajo/derecha con su
 * interfaz, así que todo va a escala 0,8 y centrado; el marco
 * (y≈30–1745 de diseño) queda centrado en vertical.
 */
const VERTICAL: Layout = {
  SAFE_SCALE: 0.8,
  SAFE_SHIFT_Y: 58,
  FRAME: [24, 30, 1080 - 48, 1715],
  SLEEVE: 660,
  SLEEVE_X: 110,
  SLEEVE_Y: 330,
  VINYL_R: 312,
  VINYL_SLIDE: 236,
  ARM_DX: 236 + 250,
  ARM_DY: -330,
  CX: 540,
  HEADER_Y: 128,
  KICKER_Y: 194,
  TEXT_Y: 1072,
  TITLE_MAX_W: 820,
  TITLE_SIZES: [64, 58, 52, 46, 40],
  TICKER_TOP_Y: 262,
  TICKER_TOP_ROT: -0.035,
  TICKER_BOTTOM_Y: 1668,
  TICKER_BOTTOM_ROT: 0.03,
  EQ_X: 100,
  EQ_W: 880,
  EQ_BASE: 1626,
  NOW_RIGHT: 1080 - 42,
  NOW_DY: 312 - 40,
  // Los reels no admiten sticker de enlace (solo las historias): el enlace
  // real va en la bio o en el sticker al compartir el reel en la historia.
  LINK_Y: 1505,
  LINK_BIG: 'LINK IN BIO',
  STAMP_Y: 1215,
  URL_Y: 1335,
  BADGE_X: 560,
  BADGE_Y: 970,
}

/**
 * Horizontal (Facebook, 16:9): funda y vinilo a la izquierda, textos en la
 * columna derecha. Facebook no recorta el 16:9, basta un margen pequeño.
 * En Facebook el enlace sí es clicable en el texto del post → «LINK IN POST».
 */
const HORIZONTAL: Layout = {
  SAFE_SCALE: 0.94,
  SAFE_SHIFT_Y: 0,
  FRAME: [28, 28, 1920 - 56, 1080 - 56],
  SLEEVE: 560,
  SLEEVE_X: 150,
  SLEEVE_Y: 262,
  VINYL_R: 266,
  VINYL_SLIDE: 214,
  ARM_DX: 214 + 214,
  ARM_DY: -286,
  CX: 1430,
  HEADER_Y: 228,
  KICKER_Y: 292,
  TEXT_Y: 388,
  TITLE_MAX_W: 760,
  TITLE_SIZES: [60, 54, 48, 42, 38],
  TICKER_TOP_Y: 128,
  TICKER_TOP_ROT: -0.018,
  TICKER_BOTTOM_Y: 990,
  TICKER_BOTTOM_ROT: 0.016,
  EQ_X: 1060,
  EQ_W: 740,
  EQ_BASE: 948,
  NOW_RIGHT: 1010,
  NOW_DY: 266 - 30,
  LINK_Y: 812,
  LINK_BIG: 'LINK IN POST',
  STAMP_Y: 540,
  URL_Y: 650,
  BADGE_X: 590,
  BADGE_Y: 802,
}

let L: Layout = VERTICAL

const MONTHS_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** «12 SEP 2026» + «RELEASED» (pasada) u «OUT ON» (próxima). Null si la fecha no es válida. */
export function releaseStamp(iso: string | null | undefined): { label: string; date: string } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((iso || '').trim())
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  if (y < 1950 || mo < 1 || mo > 12 || d < 1 || d > 31) return null
  return {
    label: m[0] > madridCalendarDate() ? 'OUT ON' : 'RELEASED',
    date: `${d} ${MONTHS_EN[mo - 1]} ${y}`,
  }
}

/** Adhesivo de estado: cartela inclinada con palabra grande y línea de máquina debajo. */
function drawReleaseBadge(ctx: CanvasRenderingContext2D, badge: ReleaseBadge, p: number) {
  const [bg, fg, shadow] =
    badge.tone === 'soon' ? [YELLOW, INK, RED] : badge.tone === 'new' ? [RED, PAPER, INK] : [INK, YELLOW, RED]
  ctx.save()
  ctx.font = font(HEAD, 56)
  const ww = ctx.measureText(badge.word).width
  ctx.font = font(MONO, 26, 700)
  const sw = ctx.measureText(badge.sub).width + badge.sub.length * 5
  const w = Math.max(ww, sw) + 80
  const h = 124
  const s = 1 + 0.8 * (1 - easeOut(p))
  ctx.globalAlpha = Math.min(1, p * 1.6)
  ctx.scale(s, s)
  ctx.fillStyle = shadow
  ctx.fillRect(-w / 2 + 12, -h / 2 + 12, w, h)
  ctx.fillStyle = bg
  ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.strokeStyle = fg
  ctx.lineWidth = 4
  ctx.strokeRect(-w / 2 + 9, -h / 2 + 9, w - 18, h - 18)
  ctx.fillStyle = fg
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.font = font(HEAD, 56)
  ctx.fillText(badge.word, 0, -14)
  ctx.textAlign = 'left' // spacedText coloca cada letra desde su borde izquierdo
  ctx.font = font(MONO, 26, 700)
  spacedText(ctx, badge.sub, 0, 34, 5)
  ctx.restore()
}

/** Sello de tinta roja (fecha de release) con bordes dobles y tinta irregular. */
function drawDateStamp(
  ctx: CanvasRenderingContext2D,
  stamp: { label: string; date: string },
  p: number,
) {
  ctx.save()
  ctx.font = font(HEAD, 40)
  const dw = ctx.measureText(stamp.date).width
  ctx.font = font(MONO, 22, 700)
  const lw = ctx.measureText(stamp.label).width + stamp.label.length * 6
  const w = Math.max(dw, lw) + 56
  const h = 112
  const s = 1 + 0.9 * (1 - easeOut(p))
  ctx.globalAlpha = Math.min(1, p * 1.6)
  ctx.scale(s, s)
  // Papel debajo: legible sobre cualquier carátula
  ctx.fillStyle = 'rgba(232,220,200,0.9)'
  ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.strokeStyle = RED
  ctx.lineWidth = 6
  ctx.strokeRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12)
  ctx.lineWidth = 2
  ctx.strokeRect(-w / 2 + 15, -h / 2 + 15, w - 30, h - 30)
  ctx.fillStyle = RED
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left' // spacedText coloca cada letra desde su borde izquierdo
  ctx.font = font(MONO, 22, 700)
  spacedText(ctx, stamp.label, 0, -h / 2 + 34, 6)
  ctx.textAlign = 'center'
  ctx.font = font(HEAD, 40)
  ctx.fillText(stamp.date, 0, 14)
  // Tinta irregular: motas de papel que «comen» el sello
  ctx.fillStyle = 'rgba(232,220,200,0.55)'
  for (let i = 0; i < 70; i++) {
    const x = (hash(i, 7) - 0.5) * w
    const y = (hash(i, 13) - 0.5) * h
    const r = 1 + hash(i, 21) * 3
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// ---------- piezas de fanzine ----------

/** Cinta adhesiva semitransparente con extremos dentados. */
function drawTape(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rot: number, seed: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.beginPath()
  const teeth = 6
  ctx.moveTo(-w / 2, -h / 2)
  ctx.lineTo(w / 2, -h / 2)
  for (let i = 1; i <= teeth; i++) {
    const yy = -h / 2 + (h * i) / teeth
    ctx.lineTo(w / 2 + (i % 2 ? -7 : 0) * (0.6 + hash(seed, i)), yy)
  }
  ctx.lineTo(-w / 2, h / 2)
  for (let i = teeth - 1; i >= 0; i--) {
    const yy = -h / 2 + (h * i) / teeth
    ctx.lineTo(-w / 2 + (i % 2 ? 7 : 0) * (0.6 + hash(i, seed)), yy)
  }
  ctx.closePath()
  ctx.fillStyle = 'rgba(236,226,206,0.82)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(0,0,0,0.08)'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()
}

/** Cinta de texto en bucle (marquesina) inclinada. */
function drawTicker(
  ctx: CanvasRenderingContext2D,
  y: number,
  rot: number,
  text: string,
  bgCol: string,
  fgCol: string,
  offset: number,
  slideIn: number,
) {
  if (slideIn <= 0) return
  ctx.save()
  ctx.translate(W / 2 + (1 - easeOut(slideIn)) * (rot > 0 ? W : -W), y)
  ctx.rotate(rot)
  const h = 66
  ctx.fillStyle = bgCol
  ctx.fillRect(-W, -h / 2, W * 2, h)
  ctx.fillStyle = INK
  ctx.fillRect(-W, -h / 2, W * 2, 4)
  ctx.fillRect(-W, h / 2 - 4, W * 2, 4)
  ctx.font = font(HEAD, 30)
  ctx.textBaseline = 'middle'
  ctx.fillStyle = fgCol
  const unit = `${text}  •  `
  const uw = ctx.measureText(unit).width
  let x = -W - (((offset % uw) + uw) % uw)
  while (x < W) {
    ctx.fillText(unit, x, 2)
    x += uw
  }
  ctx.restore()
}

/** Sello circular con texto alrededor (gira) y BPM en el centro. */
function drawBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, spin: number, ring: string, center: string, sub: string) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = YELLOW
  ctx.beginPath()
  ctx.arc(8, 8, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = RED
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = PAPER
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(0, 0, r - 12, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2)
  ctx.stroke()
  // texto en círculo
  ctx.save()
  ctx.rotate(spin)
  ctx.font = font(MONO, 22, 700)
  ctx.fillStyle = PAPER
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const chars = [...ring]
  const step = (Math.PI * 2) / chars.length
  chars.forEach((ch, i) => {
    ctx.save()
    ctx.rotate(i * step)
    ctx.translate(0, -(r - 34))
    ctx.fillText(ch, 0, 0)
    ctx.restore()
  })
  ctx.restore()
  ctx.fillStyle = PAPER
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = font(HEAD, center.length > 3 ? 40 : 50)
  ctx.fillText(center, 0, -6)
  ctx.font = font(MONO, 20, 700)
  ctx.fillText(sub, 0, 30)
  ctx.restore()
}

/** Brazo del tocadiscos (pivote arriba a la derecha del vinilo). */
function drawTonearm(ctx: CanvasRenderingContext2D, px: number, py: number, angle: number) {
  ctx.save()
  ctx.translate(px, py)
  // base
  ctx.fillStyle = '#2b2b2b'
  ctx.beginPath()
  ctx.arc(0, 0, 38, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = PAPER
  ctx.beginPath()
  ctx.arc(0, 0, 14, 0, Math.PI * 2)
  ctx.fill()
  ctx.rotate(angle)
  ctx.strokeStyle = PAPER
  ctx.lineCap = 'round'
  ctx.lineWidth = 12
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, 300)
  ctx.lineTo(-40, 360)
  ctx.stroke()
  // cápsula
  ctx.translate(-40, 360)
  ctx.rotate(0.6)
  ctx.fillStyle = RED
  ctx.fillRect(-18, -6, 36, 52)
  ctx.restore()
}

/** Manchas de tinta alrededor de un punto (sello final). */
function drawSplatter(ctx: CanvasRenderingContext2D, cx: number, cy: number, spread: number, seed: number, color: string, p: number) {
  ctx.fillStyle = color
  for (let i = 0; i < 26; i++) {
    const a = hash(seed, i) * Math.PI * 2
    const d = spread * (0.55 + hash(i, seed) * 0.7) * easeOut(p)
    const r = 3 + hash(i + 7, seed) * 13
    ctx.beginPath()
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.2, r * p, 0, Math.PI * 2)
    ctx.fill()
  }
}

/**
 * Banner de exclusiva, en el centro de la funda. Solo si el tema se oye
 * entero en la web: el resto de reels son un preview de tienda.
 */
function drawFullTrackBanner(ctx: CanvasRenderingContext2D, p: number, es: boolean, maxW: number) {
  if (p <= 0) return
  const line1 = es ? 'TEMA ENTERO' : 'FULL TRACK'
  const line2 = es ? 'GRATIS EN NUESTRA WEB' : 'FREE STREAMING ON OUR SITE'
  let size2 = 32
  ctx.font = font(HEAD, size2)
  while (size2 > 18 && ctx.measureText(line2).width > maxW - 80) {
    size2 -= 2
    ctx.font = font(HEAD, size2)
  }
  const size1 = Math.round(size2 * 1.55)
  ctx.font = font(HEAD, size1)
  const w1 = ctx.measureText(line1).width
  ctx.font = font(HEAD, size2)
  const w2 = ctx.measureText(line2).width
  const boxW = Math.max(w1, w2) + 56
  const boxH = size1 + size2 + 36
  const s = 1 + 0.45 * (1 - easeOut(p))
  ctx.save()
  ctx.globalAlpha = Math.min(1, p * 1.5)
  ctx.rotate(-0.03)
  ctx.scale(s, s)
  ctx.fillStyle = INK
  ctx.fillRect(-boxW / 2 + 10, -boxH / 2 + 10, boxW, boxH)
  ctx.fillStyle = YELLOW
  ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH)
  ctx.fillStyle = RED
  ctx.fillRect(-boxW / 2, -boxH / 2, boxW, 12)
  ctx.fillRect(-boxW / 2, boxH / 2 - 12, boxW, 12)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = INK
  ctx.font = font(HEAD, size1)
  ctx.fillText(line1, 0, -size2 * 0.55)
  ctx.fillStyle = RED
  ctx.font = font(HEAD, size2)
  ctx.fillText(line2, 0, size1 * 0.42)
  ctx.restore()
}

/** Dibuja el fotograma del instante `t` (segundos). Determinista salvo el grano. */
export function drawReelFrame(
  ctx: CanvasRenderingContext2D,
  t: number,
  data: ReelData,
  assets: Assets,
  durationSec: number,
) {
  const es = data.lang === 'es'
  const bpm = data.bpm && data.bpm > 60 && data.bpm < 200 ? data.bpm : 132
  const beat = 60 / bpm
  const beatsIn = Math.max(0, t - 2.8) / beat
  const beatPhase = (beatsIn % 1) * beat
  const pulsing = t >= 2.8 && t < durationSec - 3.2
  const kick = pulsing ? Math.exp(-beatPhase / 0.09) : 0
  const bar = Math.floor(beatsIn / 4)
  const endT = durationSec - 3.6
  const baseStamp = releaseStamp(data.releaseDate)
  const stamp = baseStamp && data.stampLabel ? { ...baseStamp, label: data.stampLabel } : baseStamp
  const badge = releaseBadge(data.releaseDate, data.year)
  const {
    SAFE_SCALE,
    SAFE_SHIFT_Y,
    SLEEVE,
    SLEEVE_X,
    SLEEVE_Y,
    VINYL_R,
    VINYL_SLIDE,
    CX,
    TEXT_Y,
    TICKER_TOP_Y,
    TICKER_BOTTOM_Y,
    EQ_BASE,
  } = L
  const SCX = SLEEVE_X + SLEEVE / 2
  const SCY = SLEEVE_Y + SLEEVE / 2

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, W, H)

  // ----- Fondo: carátula difuminada + semitono, deriva lenta -----
  const bgIn = prog(t, 0.1, 1.1)
  if (bgIn > 0) {
    const z = 1.08 + 0.1 * (t / durationSec) + 0.015 * kick
    ctx.save()
    ctx.globalAlpha = bgIn
    ctx.translate(W / 2, H / 2)
    ctx.scale(z, z)
    ctx.rotate(Math.sin(t * 0.4) * 0.015)
    ctx.drawImage(assets.bg, -W / 2, -H / 2, W, H)
    ctx.restore()
  }

  // Letras gigantes fantasma («BREAKS») que suben despacio
  ctx.save()
  ctx.globalAlpha = 0.07 * bgIn
  ctx.font = font(HEAD, 300)
  ctx.textAlign = 'center'
  ctx.strokeStyle = PAPER
  ctx.lineWidth = 4
  ctx.translate(W / 2, 0)
  const span = H + 160
  for (let i = 0; i < Math.ceil(span / 520); i++) {
    const yy = ((i * 520 - t * 40) % span + span) % span
    ctx.strokeText(W > H ? 'BREAKS BREAKS' : 'BREAKS', 0, yy)
  }
  ctx.textAlign = 'start'
  ctx.restore()

  // ----- Golpe de cámara en cada beat (todo menos el marco) -----
  ctx.save()
  const camZ = (1 + 0.01 * kick) * SAFE_SCALE
  ctx.translate(W / 2, H / 2 + SAFE_SHIFT_Y)
  ctx.scale(camZ, camZ)
  ctx.translate(-W / 2, -H / 2)

  // Marco papel del «póster» (dentro de la zona segura) + barra roja
  ctx.strokeStyle = PAPER
  ctx.lineWidth = 14
  // Vertical: dentro del recorte de un iPhone (x≈97–983 px) y sobre el pie de IG.
  const [fx, fy, fw, fh] = L.FRAME
  ctx.strokeRect(fx, fy, fw, fh)
  ctx.fillStyle = RED
  ctx.fillRect(fx - 7, fy - 7, (fw + 14) * easeOut(prog(t, 0, 0.45)), 16)

  // Cabecera OPTIMAL BREAKS (sello)
  {
    const p = prog(t, 0.15, 0.5)
    if (p > 0) {
      const s = 1 + 0.6 * (1 - easeOut(p))
      ctx.save()
      ctx.globalAlpha = p
      ctx.translate(CX, L.HEADER_Y)
      ctx.scale(s, s)
      ctx.font = font(HEAD, 54)
      ctx.textBaseline = 'middle'
      const a = 'OPTIMAL '
      const b = 'BREAKS'
      const wa = ctx.measureText(a).width
      const wb = ctx.measureText(b).width
      const x0 = -(wa + wb) / 2
      ctx.fillStyle = RED
      ctx.fillText(a, x0 + 4, 4)
      ctx.fillStyle = PAPER
      ctx.fillText(a, x0, 0)
      ctx.fillStyle = YELLOW
      ctx.fillText(b, x0 + wa + 4, 4)
      ctx.fillStyle = RED
      ctx.fillText(b, x0 + wa, 0)
      ctx.restore()
    }
  }

  // Kicker en cinta roja recortada
  {
    const p = prog(t, 0.45, 0.8)
    if (p > 0) {
      ctx.save()
      ctx.font = font(MONO, 30, 700)
      const n = Math.max(1, Math.floor(data.kicker.length * prog(t, 0.6, 1.2)))
      const label = data.kicker.slice(0, n)
      const full = ctx.measureText(data.kicker).width + data.kicker.length * 7
      ctx.translate(CX - (1 - easeOut(p)) * W, L.KICKER_Y)
      ctx.rotate(-0.02)
      ctx.fillStyle = INK
      ctx.fillRect(-full / 2 - 28 + 6, -26 + 6, full + 56, 52)
      ctx.fillStyle = RED
      ctx.fillRect(-full / 2 - 28, -26, full + 56, 52)
      ctx.fillStyle = PAPER
      ctx.textBaseline = 'middle'
      spacedText(ctx, label.padEnd(data.kicker.length, ' '), 0, 2, 7)
      ctx.restore()
    }
  }

  // Cinta superior (marquesina)
  drawTicker(
    ctx,
    TICKER_TOP_Y,
    L.TICKER_TOP_ROT,
    [
      'OPTIMAL BREAKS',
      data.kicker,
      badge && badge.word,
      stamp && `${stamp.label} ${stamp.date}`,
      'BREAKBEAT',
    ]
      .filter(Boolean)
      .join('  •  '),
    YELLOW,
    INK,
    t * 160,
    prog(t, 0.6, 1.1),
  )

  // ----- Funda + vinilo + brazo -----
  const enter = prog(t, 0.8, 1.55)
  if (enter > 0) {
    const dropY = (1 - easeBack(enter)) * -1300
    const jolt = pulsing && Math.floor(beatsIn) % 4 === 0 ? Math.exp(-beatPhase / 0.12) : 0
    const rot = ((-5 * (1 - easeOut(prog(t, 0.8, 2.0))) + (bar % 2 ? 1.2 : -1.2) * jolt) * Math.PI) / 180
    const slide = VINYL_SLIDE * easeOut(prog(t, 1.9, 2.8))
    const spin = t * 0.62 * Math.PI * 2
    const pulse = 0.012 * kick

    ctx.save()
    ctx.translate(SCX, SCY + dropY)
    ctx.rotate(rot)
    ctx.scale(1 + pulse, 1 + pulse)

    if (slide > 1) {
      ctx.save()
      ctx.translate(slide, 0)
      ctx.rotate(spin)
      ctx.fillStyle = '#0b0b0b'
      ctx.beginPath()
      ctx.arc(0, 0, VINYL_R, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'
      ctx.lineWidth = 2
      for (let r = 132; r < VINYL_R - 8; r += 8) {
        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.rotate(-spin)
      const sheen = ctx.createLinearGradient(-VINYL_R, -VINYL_R, VINYL_R, VINYL_R)
      sheen.addColorStop(0.35, 'rgba(255,255,255,0)')
      sheen.addColorStop(0.5, 'rgba(255,255,255,0.16)')
      sheen.addColorStop(0.65, 'rgba(255,255,255,0)')
      ctx.fillStyle = sheen
      ctx.beginPath()
      ctx.arc(0, 0, VINYL_R - 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.rotate(spin)
      ctx.save()
      ctx.beginPath()
      ctx.arc(0, 0, 120, 0, Math.PI * 2)
      ctx.clip()
      if (assets.art) ctx.drawImage(assets.art, -120, -120, 240, 240)
      else {
        ctx.fillStyle = RED
        ctx.fillRect(-120, -120, 240, 240)
      }
      ctx.restore()
      ctx.fillStyle = PAPER
      ctx.beginPath()
      ctx.arc(0, 0, 10, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    const half = SLEEVE / 2
    ctx.fillStyle = YELLOW
    ctx.fillRect(-half + 18, -half + 18, SLEEVE, SLEEVE)
    ctx.fillStyle = PAPER
    ctx.fillRect(-half, -half, SLEEVE, SLEEVE)
    const inset = 12
    if (assets.art) {
      ctx.drawImage(assets.art, -half + inset, -half + inset, SLEEVE - inset * 2, SLEEVE - inset * 2)
    } else {
      ctx.fillStyle = '#000'
      ctx.fillRect(-half + inset, -half + inset, SLEEVE - inset * 2, SLEEVE - inset * 2)
      ctx.fillStyle = PAPER
      ctx.font = font(HEAD, 200)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('OB', 0, 0)
      ctx.textAlign = 'start'
    }

    // Cintas adhesivas que «pegan» la funda
    const tp1 = prog(t, 1.55, 1.7)
    const tp2 = prog(t, 1.68, 1.83)
    if (tp1 > 0) {
      const s = 1 + 0.5 * (1 - easeOut(tp1))
      ctx.save()
      ctx.globalAlpha = tp1
      ctx.translate(-half + 30, -half + 10)
      ctx.scale(s, s)
      drawTape(ctx, 0, 0, 200, 54, -0.72, 1)
      ctx.restore()
    }
    if (tp2 > 0) {
      const s = 1 + 0.5 * (1 - easeOut(tp2))
      ctx.save()
      ctx.globalAlpha = tp2
      ctx.translate(half - 40, half - 4)
      ctx.scale(s, s)
      drawTape(ctx, 0, 0, 200, 54, -0.72, 2)
      ctx.restore()
    }

    // Exclusiva: banner en el centro de la funda. Se queda todo el vídeo.
    if (data.fullTrack) {
      const bp = prog(t, 1.7, 2.05)
      if (bp > 0) drawFullTrackBanner(ctx, bp, es, SLEEVE - 36)
    }

    // Sello de fecha de release: golpe sobre la esquina superior derecha de la funda
    if (stamp) {
      const sp = prog(t, 2.2, 2.42)
      if (sp > 0) {
        ctx.save()
        ctx.translate(half - 170, -half + 92)
        ctx.rotate(-0.12)
        drawDateStamp(ctx, stamp, sp)
        ctx.restore()
      }
    }
    ctx.restore()

    // Brazo del tocadiscos sobre el vinilo
    const armP = prog(t, 2.5, 3.0)
    if (armP > 0) {
      const ang = 0.9 - 0.62 * easeOut(armP) + (pulsing ? Math.sin(t * 2.4) * 0.008 : 0)
      drawTonearm(ctx, SCX + L.ARM_DX, SCY + L.ARM_DY + dropY, ang)
    }

    // Adhesivo de estado al pie de la funda (por salir / novedad / archivo)
    if (badge) {
      const bp = prog(t, 2.45, 2.7)
      if (bp > 0) {
        const s = 1 + 0.025 * kick
        ctx.save()
        ctx.translate(L.BADGE_X, L.BADGE_Y + dropY)
        ctx.rotate(-0.06)
        ctx.scale(s, s)
        drawReleaseBadge(ctx, badge, bp)
        ctx.restore()
      }
    }
  }

  // «● SONANDO» parpadeando al ritmo
  if (t >= 2.9 && t < endT) {
    const on = !pulsing || beatPhase < beat * 0.6
    ctx.save()
    ctx.globalAlpha = prog(t, 2.9, 3.1)
    ctx.font = font(MONO, 22, 700)
    ctx.textBaseline = 'middle'
    const label = es ? 'SONANDO' : 'NOW PLAYING'
    const lw = ctx.measureText(label).width + label.length * 4 + 56
    const lx = L.NOW_RIGHT - lw
    const ly = SCY + L.NOW_DY
    ctx.fillStyle = INK
    ctx.fillRect(lx, ly - 24, lw, 48)
    ctx.strokeStyle = PAPER
    ctx.lineWidth = 3
    ctx.strokeRect(lx, ly - 24, lw, 48)
    ctx.fillStyle = on ? RED : '#5a1010'
    ctx.beginPath()
    ctx.arc(lx + 26, ly, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = PAPER
    let x = lx + 46
    for (const ch of label) {
      ctx.fillText(ch, x, ly + 1)
      x += ctx.measureText(ch).width + 4
    }
    ctx.restore()
  }

  // ----- Título en tiras de papel recortadas (una por golpe) -----
  // Al final se desvanece: el sello «LISTEN NOW» cae en su sitio y así el
  // hueco del sticker de enlace sigue libre.
  const textFade = 1 - prog(t, endT - 0.1, endT + 0.15)
  ctx.globalAlpha = textFade
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  const { lines, size } = fitLines(ctx, data.title.toUpperCase(), HEAD, L.TITLE_MAX_W, L.TITLE_SIZES, 3)
  const lineH = size * 1.42
  const titleStart = 3.0
  lines.forEach((line, i) => {
    const t0 = titleStart + i * beat
    const p = prog(t, t0, t0 + 0.2)
    if (p <= 0) return
    const s = 1 + 0.4 * (1 - easeOut(p))
    ctx.save()
    ctx.translate(CX, TEXT_Y + i * lineH + size * 0.6)
    ctx.rotate((i % 2 ? 1.3 : -1.1) * (Math.PI / 180))
    ctx.scale(s, s)
    ctx.font = font(HEAD, size)
    const tw = ctx.measureText(line).width
    const padX = 22
    const hh = size * 1.18
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.fillRect(-tw / 2 - padX + 9, -hh / 2 + 9, tw + padX * 2, hh)
    ctx.fillStyle = PAPER
    ctx.fillRect(-tw / 2 - padX, -hh / 2, tw + padX * 2, hh)
    ctx.fillStyle = RED
    ctx.fillText(line, 4, 5)
    ctx.fillStyle = INK
    ctx.fillText(line, 0, 2)
    ctx.restore()
  })
  let y = TEXT_Y + (lines.length - 1) * lineH + size * 1.2

  // Artistas (máquina de escribir, con cursor)
  if (data.artists) {
    const t0 = titleStart + lines.length * beat + 0.1
    const fit = fitLines(ctx, data.artists, MONO.replace('{w}', '700'), L.TITLE_MAX_W + 40, [42, 38, 34, 30], 2)
    const total = fit.lines.join(' ').length
    const p = prog(t, t0, t0 + Math.min(1.2, total * 0.035))
    const shown = Math.floor(total * p)
    let left = shown
    ctx.textBaseline = 'alphabetic'
    fit.lines.forEach((ln, i) => {
      const part = ln.slice(0, Math.max(0, left))
      left -= ln.length + 1
      ctx.font = font(MONO, fit.size, 700)
      const yy = y + 62 + i * fit.size * 1.2
      if (part) {
        ctx.fillStyle = YELLOW
        ctx.fillText(part, CX, yy)
      }
      const isCursorLine = p > 0 && (left < 0 || i === fit.lines.length - 1) && left + ln.length + 1 >= 0
      if (isCursorLine && Math.floor(t * 3) % 2 === 0 && p > 0) {
        const fullW = ctx.measureText(ln).width
        const partW = ctx.measureText(part).width
        ctx.fillStyle = YELLOW
        ctx.fillRect(CX - fullW / 2 + partW + 6, yy - fit.size * 0.8, fit.size * 0.5, fit.size * 0.9)
      }
    })
    y += 62 + (fit.lines.length - 1) * fit.size * 1.2
  }

  // Sello · año · BPM
  if (data.meta) {
    const p = prog(t, titleStart + (lines.length + 2) * beat, titleStart + (lines.length + 3) * beat)
    if (p > 0) {
      ctx.globalAlpha = 0.75 * p * textFade
      ctx.font = font(MONO, 28, 400)
      ctx.fillStyle = PAPER
      ctx.textBaseline = 'alphabetic'
      spacedText(ctx, data.meta.toUpperCase(), CX, y + 54, 3)
    }
  }
  ctx.globalAlpha = 1
  ctx.textAlign = 'start'

  // ----- Sello circular con BPM (gira), sobre la esquina de la funda -----
  {
    const t0 = titleStart + lines.length * beat
    const p = prog(t, t0, t0 + 0.22)
    if (p > 0 && t < endT + 0.3) {
      const s = (1 + 0.8 * (1 - easeOut(p))) * (1 + 0.03 * kick)
      ctx.save()
      ctx.globalAlpha = p * (1 - prog(t, endT, endT + 0.3))
      ctx.translate(SLEEVE_X + 40, SLEEVE_Y + SLEEVE - 30)
      ctx.rotate(-0.18)
      ctx.scale(s, s)
      const ring = es ? '• BREAKBEAT • OPTIMAL BREAKS • ESCÚCHALO ' : '• BREAKBEAT • OPTIMAL BREAKS • LISTEN NOW '
      drawBadge(ctx, 0, 0, 118, t * 0.9, ring, data.bpm ? String(Math.round(bpm)) : 'OB', data.bpm ? 'BPM' : 'BREAKS')
      ctx.restore()
    }
  }

  // ----- Ecualizador con picos -----
  if (t >= 2.8) {
    const a = prog(t, 2.8, 3.3)
    if (a > 0) {
      const bars = 30
      const bw = 22
      const gap = (L.EQ_W - bars * bw) / (bars - 1)
      const bi = Math.floor(beatsIn)
      const env = Math.exp(-beatPhase / (beat * 0.55))
      ctx.globalAlpha = a
      for (let i = 0; i < bars; i++) {
        const center = 1 - Math.abs(i - (bars - 1) / 2) / (bars / 2)
        const hgt = 6 + 30 * (0.25 + 0.75 * hash(i, bi)) * (0.35 + 0.65 * env) * (0.45 + 0.55 * center)
        const peak = 6 + 30 * (0.25 + 0.75 * hash(i, bi)) * (0.45 + 0.55 * center)
        const x = L.EQ_X + i * (bw + gap)
        // segmentos tipo LED
        for (let yy = 0; yy < hgt; yy += 8) {
          ctx.fillStyle = yy > 24 ? RED : i % 4 === 0 ? RED : YELLOW
          ctx.fillRect(x, EQ_BASE - yy - 6, bw, 6)
        }
        ctx.fillStyle = PAPER
        ctx.fillRect(x, EQ_BASE - peak - 10, bw, 3)
      }
      ctx.globalAlpha = 1
    }
  }

  // ----- Aviso «LINK IN BIO» / «LINK IN POST» -----
  {
    const t0 = titleStart + (lines.length + 3) * beat + 0.2
    const p = prog(t, t0, t0 + 0.25)
    if (p > 0) {
      const cy = L.LINK_Y
      const s = (1 + 0.6 * (1 - easeOut(p))) * (1 + 0.02 * kick)
      ctx.save()
      ctx.globalAlpha = p
      ctx.translate(CX, cy)
      ctx.rotate((2 * Math.PI) / 180)
      ctx.scale(s, s)
      const big = L.LINK_BIG
      const small = 'OPTIMALBREAKS.COM'
      ctx.font = font(HEAD, 44)
      const bw = ctx.measureText(big).width
      const iconW = 70
      const boxW = bw + iconW + 70
      const boxH = 116
      ctx.fillStyle = RED
      ctx.fillRect(-boxW / 2 + 10, -boxH / 2 + 10, boxW, boxH)
      ctx.fillStyle = INK
      ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH)
      ctx.strokeStyle = YELLOW
      ctx.lineWidth = 5
      ctx.strokeRect(-boxW / 2 + 8, -boxH / 2 + 8, boxW - 16, boxH - 16)
      // icono de eslabón (cadena)
      const ix = -boxW / 2 + 32 + iconW / 2
      ctx.save()
      ctx.translate(ix, -2)
      ctx.rotate(-Math.PI / 4)
      ctx.strokeStyle = YELLOW
      ctx.lineWidth = 7
      const link = (ox: number) => {
        ctx.beginPath()
        const rw = 34
        const rh = 20
        const r = 10
        const x = ox - rw / 2
        const y = -rh / 2
        ctx.moveTo(x + r, y)
        ctx.arcTo(x + rw, y, x + rw, y + rh, r)
        ctx.arcTo(x + rw, y + rh, x, y + rh, r)
        ctx.arcTo(x, y + rh, x, y, r)
        ctx.arcTo(x, y, x + rw, y, r)
        ctx.stroke()
      }
      link(-12)
      link(12)
      ctx.restore()
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      const tx = -boxW / 2 + 32 + iconW + 8
      ctx.fillStyle = PAPER
      ctx.fillText(big, tx, -14)
      ctx.font = font(MONO, 22, 700)
      ctx.fillStyle = YELLOW
      let x = tx + 2
      for (const ch of small) {
        ctx.fillText(ch, x, 28)
        x += ctx.measureText(ch).width + 3
      }
      ctx.textAlign = 'start'
      ctx.restore()
    }
  }

  // Cinta inferior (marquesina, sentido contrario)
  drawTicker(
    ctx,
    TICKER_BOTTOM_Y,
    L.TICKER_BOTTOM_ROT,
    `${data.artists ? data.artists.toUpperCase() : 'OPTIMAL BREAKS'}  •  ${data.title.toUpperCase()}`,
    RED,
    PAPER,
    -t * 140,
    prog(t, 2.8, 3.3),
  )

  // ----- Sello final: «ESCÚCHALO» con salpicadura de tinta -----
  {
    const p = prog(t, endT, endT + 0.28)
    if (p > 0) {
      const s = 1 + 0.9 * (1 - easeOut(p))
      ctx.save()
      ctx.translate(CX, L.STAMP_Y)
      drawSplatter(ctx, 0, 30, 500, 9, 'rgba(214,40,40,0.9)', prog(t, endT + 0.15, endT + 0.4))
      ctx.globalAlpha = p
      ctx.rotate((-5 * Math.PI) / 180)
      ctx.scale(s, s)
      const big = data.fullTrack ? (es ? 'ENTERO Y GRATIS' : 'FREE FULL TRACK') : es ? 'ESCÚCHALO' : 'LISTEN NOW'
      ctx.font = font(HEAD, 96)
      const bw = Math.min(900, ctx.measureText(big).width)
      ctx.fillStyle = INK
      ctx.fillRect(-bw / 2 - 34 + 14, -78 + 14, bw + 68, 156)
      ctx.fillStyle = YELLOW
      ctx.fillRect(-bw / 2 - 34, -78, bw + 68, 156)
      ctx.strokeStyle = INK
      ctx.lineWidth = 6
      ctx.strokeRect(-bw / 2 - 22, -66, bw + 44, 132)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = RED
      ctx.fillText(big, 5, 6, 900)
      ctx.fillStyle = INK
      ctx.fillText(big, 0, 2, 900)
      ctx.restore()
      const p2 = prog(t, endT + 0.4, endT + 0.7)
      if (p2 > 0) {
        ctx.save()
        ctx.globalAlpha = p2
        ctx.textBaseline = 'middle'
        ctx.font = font(MONO, 32, 700)
        ctx.fillStyle = PAPER
        spacedText(ctx, 'OPTIMALBREAKS.COM', CX, L.URL_Y - (1 - easeOut(p2)) * 20, 6)
        ctx.restore()
      }
    }
  }

  ctx.restore() // fin golpe de cámara

  // Flash blanco al caer el sello final
  {
    const f = prog(t, endT, endT + 0.12)
    if (f > 0 && f < 1) {
      ctx.globalAlpha = 0.35 * (1 - f)
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }
  }

  // ----- Glitch de franjas cada 8 golpes -----
  if (pulsing && Math.floor(beatsIn) % 8 === 7 && beatPhase > beat * 0.5 && beatPhase < beat * 0.5 + 0.1) {
    const seed = Math.floor(beatsIn)
    for (let k = 0; k < 6; k++) {
      const sy = Math.floor(hash(seed, k) * (H - 120))
      const sh = 20 + Math.floor(hash(k, seed) * 90)
      const dx = (hash(seed + k, 3) - 0.5) * 60
      ctx.drawImage(ctx.canvas, 0, sy, W, sh, dx, sy, W, sh)
    }
  }

  // Grano de papel
  ctx.save()
  ctx.globalAlpha = 0.07
  ctx.globalCompositeOperation = 'overlay'
  const pat = ctx.createPattern(assets.grain, 'repeat')!
  ctx.translate(Math.floor(Math.random() * 256), Math.floor(Math.random() * 256))
  ctx.fillStyle = pat
  ctx.fillRect(-256, -256, W + 512, H + 512)
  ctx.restore()

}

/**
 * Fondo pre-horneado una sola vez (carátula difuminada + semitono + viñeta):
 * por fotograma solo se copia una imagen, clave para renderizar rápido en móvil.
 */
function makeBackground(art: HTMLImageElement | null, dots: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const o = out.getContext('2d')!
  o.fillStyle = INK
  o.fillRect(0, 0, W, H)
  if (art) paintBlurredArt(o, art)
  o.globalAlpha = 0.5
  o.fillStyle = o.createPattern(dots, 'repeat')!
  o.fillRect(0, 0, W, H)
  o.globalAlpha = 1
  const vg = o.createRadialGradient(W / 2, H * 0.42, 300, W / 2, H * 0.5, 1150)
  vg.addColorStop(0, 'rgba(26,26,26,0)')
  vg.addColorStop(1, 'rgba(10,10,10,0.85)')
  o.fillStyle = vg
  o.fillRect(0, 0, W, H)
  return out
}

function paintBlurredArt(o: CanvasRenderingContext2D, art: HTMLImageElement) {
  // Desenfoque barato y compatible con Safari: reducir mucho y volver a escalar.
  const tw = Math.round(W / 40)
  const th = Math.round(H / 40)
  const tiny = document.createElement('canvas')
  tiny.width = tw
  tiny.height = th
  const g = tiny.getContext('2d')!
  const s = Math.max(tw / art.width, th / art.height)
  g.drawImage(art, (tw - art.width * s) / 2, (th - art.height * s) / 2, art.width * s, art.height * s)
  const mid = document.createElement('canvas')
  mid.width = tw * 5
  mid.height = th * 5
  const m = mid.getContext('2d')!
  m.imageSmoothingQuality = 'high'
  m.drawImage(tiny, 0, 0, tw * 5, th * 5)
  o.imageSmoothingQuality = 'high'
  o.drawImage(mid, 0, 0, W, H)
  o.fillStyle = 'rgba(16,16,16,0.58)'
  o.fillRect(0, 0, W, H)
}

function makeDots(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 24
  const g = c.getContext('2d')!
  g.fillStyle = 'rgba(0,0,0,0.55)'
  g.beginPath()
  g.arc(6, 6, 3.4, 0, Math.PI * 2)
  g.arc(18, 18, 3.4, 0, Math.PI * 2)
  g.fill()
  return c
}

async function prepare(data: ReelData): Promise<Assets> {
  if (typeof document !== 'undefined' && document.fonts) {
    await Promise.all([
      document.fonts.load(font(HEAD, 60)),
      document.fonts.load(font(MONO, 30, 700)),
      document.fonts.load(font(MONO, 30, 400)),
    ]).catch(() => undefined)
  }
  let art: HTMLImageElement | null = null
  if (data.artwork) art = await loadImage(data.artwork).catch(() => null)
  const dots = makeDots()
  return { art, grain: makeGrain(), bg: makeBackground(art, dots) }
}

const AVC_CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']

async function pickEncoderConfig(fps: number, W: number, H: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null
  const candidates: VideoEncoderConfig[] = [
    ...AVC_CODECS.map((codec) => ({
      codec,
      width: W,
      height: H,
      bitrate: 8_000_000,
      framerate: fps,
      avc: { format: 'avc' as const },
    })),
    // Solo para entornos sin H.264 (p. ej. Chromium de pruebas): VP9 en MP4.
    { codec: 'vp09.00.40.08', width: W, height: H, bitrate: 8_000_000, framerate: fps },
  ]
  for (const cfg of candidates) {
    try {
      const r = await VideoEncoder.isConfigSupported(cfg)
      if (r.supported) return cfg
    } catch {
      /* siguiente */
    }
  }
  return null
}

/** Prepara el fondo, color e imágenes del diseño «pase de festival». */
async function prepareSet(data: ReelData, w: number, h: number): Promise<SetAssets> {
  if (typeof document !== 'undefined' && document.fonts) {
    await Promise.all([document.fonts.load(font(HEAD, 60)), document.fonts.load(font(MONO, 30, 700))]).catch(() => undefined)
  }
  const cover = data.artwork ? await loadImage(data.artwork).catch(() => null) : null
  const poster = data.poster ? await loadImage(data.poster).catch(() => null) : null
  const src = poster || cover
  const col = src ? dominantColor(src, src.naturalWidth, src.naturalHeight) : { accent: RED, light: '#ff8a7a' }
  return {
    cover,
    coverW: cover?.naturalWidth || 1,
    coverH: cover?.naturalHeight || 1,
    poster,
    posterW: poster?.naturalWidth || 1,
    posterH: poster?.naturalHeight || 1,
    bg: bakeSetBackground(src, src?.naturalWidth || 1, src?.naturalHeight || 1, w, h, col.accent),
    accent: col.accent,
    accentLight: col.light,
  }
}

/** Renderiza el reel completo y devuelve el vídeo. */
export async function renderReel(data: ReelData, opts: ReelOptions = {}): Promise<ReelResult> {
  const fps = opts.fps ?? 30
  const durationSec = opts.durationSec ?? 15
  const horizontal = opts.format === 'horizontal'
  W = horizontal ? 1920 : 1080
  H = horizontal ? 1080 : 1920
  L = horizontal ? HORIZONTAL : VERTICAL
  const assets = await prepare(data)
  // Sesiones de festival: diseño «pase de festival» en vez del de temas.
  const setAssets = data.variant === 'set' ? await prepareSet(data, W, H) : null
  const setData = setAssets
    ? {
        title: data.title,
        artists: data.artists,
        festival: data.festival,
        edition: data.edition,
        city: data.city,
        date: data.releaseDate,
        downloadable: data.downloadable,
      }
    : null
  const draw = (c: CanvasRenderingContext2D, t: number) =>
    setAssets && setData
      ? drawSetFrame(c, t, setData, setAssets, W, H, durationSec)
      : drawReelFrame(c, t, data, assets, durationSec)

  const video = await encodeCanvasVideo(W, H, durationSec, fps, draw, opts.onProgress, opts.audio)
  // Había carátula (o cartel) y no llegó al lienzo: el vídeo sale, pero hay que decirlo.
  // Un tema que no tiene carátula no cuenta.
  const artMissing =
    !!data.artworkFailed ||
    (setAssets
      ? (!!data.artwork && !setAssets.cover) || (!!data.poster && !setAssets.poster)
      : !!data.artwork && !assets.art)
  return artMissing ? { ...video, artMissing: 1 } : video
}

/**
 * Vídeo de una imagen fija con audio (Story del botón «IG»: el mismo diseño
 * de la imagen PNG, en MP4 para que Instagram reproduzca el tema).
 */
export async function renderStillVideo(
  image: CanvasImageSource,
  width: number,
  height: number,
  opts: Omit<ReelOptions, 'format'> = {},
): Promise<ReelResult> {
  // 30 fps aunque sea una imagen fija: Instagram trata peor los vídeos de pocos fps.
  const fps = opts.fps ?? 30
  const durationSec = opts.durationSec ?? 15
  const draw = (c: CanvasRenderingContext2D) => c.drawImage(image, 0, 0, width, height)
  return encodeCanvasVideo(width, height, durationSec, fps, draw, opts.onProgress, opts.audio)
}

const AAC_BITRATE = 192_000
/** Muestras por `AudioData` (AAC trabaja en tramas de 1024). */
const AUDIO_CHUNK = 4096
const AAC_FRAME_SAMPLES = 1024

/** Quita la cabecera ADTS (7 o 9 bytes) si el codificador la mete: en un MP4 la trama va cruda. */
function stripAdts(data: Uint8Array): Uint8Array {
  if (data.length > 9 && data[0] === 0xff && (data[1] & 0xf6) === 0xf0) {
    return data.subarray(data[1] & 0x01 ? 7 : 9)
  }
  return data
}

async function pickAudioConfig(sampleRate: number): Promise<AudioEncoderConfig | null> {
  if (typeof AudioEncoder === 'undefined') return null
  // `aac.format: 'aac'` = tramas crudas (las que espera el MP4). Algún codificador de
  // sistema (Apple, Android) podría sacar ADTS si no se pide explícito.
  // (`aac` es parte de la spec de WebCodecs, pero aún no está en los tipos DOM de TS.)
  const cfg = {
    codec: 'mp4a.40.2',
    sampleRate,
    numberOfChannels: 2,
    bitrate: AAC_BITRATE,
    aac: { format: 'aac' },
  } as AudioEncoderConfig
  try {
    const r = await AudioEncoder.isConfigSupported(cfg)
    return r.supported ? cfg : null
  } catch {
    return null
  }
}

/**
 * Dibuja `draw(ctx, t)` fotograma a fotograma y lo codifica en MP4 (WebCodecs +
 * mp4-muxer; si no hay WebCodecs, MediaRecorder en tiempo real). Lo usan los
 * reels de temas/sesiones y los vídeos de página (`page-reel.ts`).
 */
export async function encodeCanvasVideo(
  W: number,
  H: number,
  durationSec: number,
  fps: number,
  draw: (c: CanvasRenderingContext2D, t: number) => void,
  onProgress?: (ratio: number) => void,
  audio?: ShareAudioSegment | null,
): Promise<ReelResult> {
  try {
    if (!audio) return await encodeOnce(W, H, durationSec, fps, draw, onProgress, null, false)
    // Solo se repite la grabación si el MP4 SE ABRE y la pista está en silencio.
    // Si el navegador no sabe decodificar el vídeo, se queda el archivo rápido:
    // no poder abrirlo no demuestra que falte el audio.
    const fast = await encodeOnce(W, H, durationSec, fps, draw, onProgress, audio, false)
    if ((await videoHasAudibleAudio(fast.blob)) !== 'no') return fast
    console.warn('[reel] el MP4 se abrió sin audio; reintento grabando en tiempo real')
    const recorded = await encodeOnce(W, H, durationSec, fps, draw, onProgress, audio, true).catch(() => null)
    if (!recorded) return { ...fast, audioMissing: true }
    if ((await videoHasAudibleAudio(recorded.blob)) === 'no') return { ...recorded, audioMissing: true }
    return recorded
  } finally {
    await audio?.ctx?.close().catch(() => undefined)
  }
}

async function encodeOnce(
  W: number,
  H: number,
  durationSec: number,
  fps: number,
  draw: (c: CanvasRenderingContext2D, t: number) => void,
  onProgress: ((ratio: number) => void) | undefined,
  audio: ShareAudioSegment | null,
  forceRecorder: boolean,
): Promise<ReelResult> {
  const total = Math.round(durationSec * fps)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { alpha: false })!

  // El audio cubre SIEMPRE la duración del vídeo.
  const pcm = audio ? segmentChannels(audio.buffer, audio.start, durationSec) : null
  const sampleRate = audio?.buffer.sampleRate ?? 44100
  const cfg = forceRecorder ? null : await pickEncoderConfig(fps, W, H)
  const audioCfg = pcm && cfg ? await pickAudioConfig(sampleRate) : null
  // Con audio pero sin codificador AAC (algún Safari/Firefox): MediaRecorder lo graba en tiempo real.
  if (cfg && (!pcm || audioCfg)) {
    const { Muxer, ArrayBufferTarget } = await import('mp4-muxer')
    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: { codec: cfg.codec.startsWith('avc') ? 'avc' : 'vp9', width: W, height: H, frameRate: fps },
      ...(audioCfg ? { audio: { codec: 'aac' as const, numberOfChannels: 2, sampleRate } } : {}),
      fastStart: 'in-memory',
      // Algún codificador AAC no arranca en t=0 exacto (priming): sin esto, mp4-muxer lanza error.
      firstTimestampBehavior: 'offset',
    })
    let failure: unknown = null
    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => {
        failure = e
      },
    })
    encoder.configure(cfg)
    // Audio intercalado con el vídeo: antes de cada fotograma, todo el audio hasta su final.
    let audioEncoder: AudioEncoder | null = null
    let audioPos = 0
    const audioLen = pcm ? pcm[0].length : 0
    if (pcm && audioCfg) {
      const frameUs = (AAC_FRAME_SAMPLES * 1e6) / sampleRate
      audioEncoder = new AudioEncoder({
        // Sin el `meta` del codificador: en iPhone puede venir sin `description` y
        // mp4-muxer pisaría su AudioSpecificConfig (AAC-LC, bien calculado) con uno
        // vacío. Safari reproduce ese MP4, pero Instagram sube la pista muda.
        output: (chunk) => {
          const raw = new Uint8Array(chunk.byteLength)
          chunk.copyTo(raw)
          muxer.addAudioChunkRaw(stripAdts(raw), chunk.type, chunk.timestamp, chunk.duration || frameUs)
        },
        error: (e) => {
          failure = e
        },
      })
      audioEncoder.configure(audioCfg)
    }
    const feedAudio = (untilSec: number) => {
      if (!audioEncoder || !pcm) return
      const until = Math.min(audioLen, Math.round(untilSec * sampleRate))
      while (audioPos < until) {
        const frames = Math.min(AUDIO_CHUNK, audioLen - audioPos)
        const data = new Float32Array(frames * 2)
        data.set(pcm[0].subarray(audioPos, audioPos + frames), 0)
        data.set(pcm[1].subarray(audioPos, audioPos + frames), frames)
        const chunk = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: frames,
          numberOfChannels: 2,
          timestamp: Math.round((audioPos * 1e6) / sampleRate),
          data,
        })
        audioEncoder.encode(chunk)
        chunk.close()
        audioPos += frames
      }
    }
    for (let i = 0; i < total; i++) {
      if (failure) throw failure
      feedAudio((i + 1) / fps)
      draw(ctx, i / fps)
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) })
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 })
      frame.close()
      while (encoder.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4))
      if (i % 10 === 0) {
        onProgress?.(i / total)
        await new Promise((r) => setTimeout(r, 0)) // deja respirar a la UI
      }
    }
    feedAudio(durationSec)
    await encoder.flush()
    encoder.close()
    if (audioEncoder) {
      await audioEncoder.flush()
      audioEncoder.close()
    }
    if (failure) throw failure
    muxer.finalize()
    onProgress?.(1)
    return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), mime: 'video/mp4', ext: 'mp4' }
  }

  // ----- Plan B: MediaRecorder (tiempo real) -----
  const mimes = pcm
    ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
    : ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
  const mime = mimes.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m))
  if (!mime) throw new Error('Este navegador no puede generar vídeo')
  const stream = canvas.captureStream(fps)
  // Audio: el fragmento suena por un grafo Web Audio que va directo a la grabación (no a los altavoces).
  // Mejor el AudioContext desbloqueado en el toque (`audio.ctx`, imprescindible en iOS).
  const ownCtx = !audio?.ctx
  let audioCtx: AudioContext | null = null
  let source: AudioBufferSourceNode | null = null
  if (pcm) {
    audioCtx = audio?.ctx ?? new AudioContext({ sampleRate })
    await audioCtx.resume().catch(() => undefined)
    const buf = audioCtx.createBuffer(2, pcm[0].length, sampleRate)
    buf.copyToChannel(pcm[0] as Float32Array<ArrayBuffer>, 0)
    buf.copyToChannel(pcm[1] as Float32Array<ArrayBuffer>, 1)
    source = audioCtx.createBufferSource()
    source.buffer = buf
    const dest = audioCtx.createMediaStreamDestination()
    source.connect(dest)
    for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr)
  }
  const rec = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 8_000_000,
    ...(pcm ? { audioBitsPerSecond: AAC_BITRATE } : {}),
  })
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const done = new Promise<void>((r) => (rec.onstop = () => r()))
  rec.start(250)
  source?.start()
  const t0 = performance.now()
  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = (performance.now() - t0) / 1000
      if (t >= durationSec) return resolve()
      draw(ctx, t)
      onProgress?.(t / durationSec)
      requestAnimationFrame(tick)
    }
    tick()
  })
  rec.stop()
  await done
  source?.stop()
  if (ownCtx) await audioCtx?.close().catch(() => undefined)
  const type = mime.split(';')[0]
  return { blob: new Blob(chunks, { type }), mime: type, ext: type === 'video/mp4' ? 'mp4' : 'webm' }
}
