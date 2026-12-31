// ============================================
// OPTIMAL BREAKS — Vídeos de página (Top 100, New Releases, artículo del blog)
//
// Diseño y animación de los vídeos R (vertical 1080×1920) y F (horizontal
// 1920×1080) de /top100, /charts (cada semana de New Releases) y /blog/<slug>.
// Cada función dibuja el fotograma del instante t (s); el vídeo lo codifica
// `encodeCanvasVideo` (reel-renderer.ts). Estética de la web: papel, tinta,
// rojo, amarillo, UV. Cada página tiene su color dominante para que en el muro
// de Instagram no parezcan el mismo reel: Top 100 = negro/morado,
// New Releases = rojo, Blog = amarillo. La agenda de eventos usa el mismo
// amarillo del blog (cartel en vez de carátula). Sin audio (la música se pone en la red).
// ============================================

import { dayReelTense } from '@/lib/share-caption'

export type Img = HTMLImageElement | ImageBitmap
export type TopRow = { pos: number; title: string; artists: string; label: string; saves: number; img: Img | null }
export type WeekData = { week: string; count: number; tracks: { title: string; artists: string; label: string; img: Img | null }[] }

const PAPER = '#e8dcc8'
const PAPER2 = '#f3ead8'
const INK = '#1a1a1a'
const RED = '#d62828'
const YELLOW = '#f7e733'
const ACID = '#8db600'
const UV = '#7b2ff7'
const MUTED = '#4a4238'
const HEAD = (s: number) => `900 ${Math.round(s)}px Unbounded, 'Arial Black', sans-serif`
const MONO = (s: number, w = 700) => `${w} ${Math.round(s)}px 'Courier Prime', monospace`

function hash(a: number, b: number) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, sp: number, align: 'left' | 'center' | 'right' = 'left') {
  ctx.textAlign = 'left'
  const ch = [...text]
  const ws = ch.map((c) => ctx.measureText(c).width)
  const total = ws.reduce((a, b) => a + b, 0) + sp * Math.max(0, ch.length - 1)
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  ch.forEach((c, i) => {
    ctx.fillText(c, cx, y)
    cx += ws[i] + sp
  })
  return total
}
function fit(ctx: CanvasRenderingContext2D, text: string, font: (s: number) => string, maxW: number, start: number, min = 12) {
  let s = start
  ctx.font = font(s)
  let t = text
  while (ctx.measureText(t).width > maxW && s > min) {
    s -= 1
    ctx.font = font(s)
  }
  while (ctx.measureText(t).width > maxW && t.length > 3) t = t.slice(0, -2)
  return t === text ? t : `${t.trimEnd()}…`
}
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w
    if (ctx.measureText(t).width <= maxW || !cur) cur = t
    else {
      lines.push(cur)
      cur = w
    }
  }
  if (cur) lines.push(cur)
  return lines
}
function paper(ctx: CanvasRenderingContext2D, W: number, H: number, base = PAPER) {
  ctx.fillStyle = base
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(26,26,26,0.06)'
  ctx.lineWidth = 2
  for (let y = 0; y < H; y += 34) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  for (let i = 0; i < 3000; i++) {
    ctx.fillStyle = hash(i, 1) > 0.5 ? 'rgba(26,26,26,0.05)' : 'rgba(255,255,255,0.12)'
    ctx.fillRect(hash(i, 2) * W, hash(i, 3) * H, 2, 2)
  }
}
function hazard(ctx: CanvasRenderingContext2D, y: number, h: number, W: number) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, y, W, h)
  ctx.clip()
  ctx.fillStyle = YELLOW
  ctx.fillRect(0, y, W, h)
  ctx.fillStyle = INK
  for (let x = -h; x < W + h; x += 44) {
    ctx.beginPath()
    ctx.moveTo(x, y + h)
    ctx.lineTo(x + h, y)
    ctx.lineTo(x + h + 22, y)
    ctx.lineTo(x + 22, y + h)
    ctx.fill()
  }
  ctx.restore()
  ctx.fillStyle = INK
  ctx.fillRect(0, y + h, W, 4)
}
function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, shadow = INK, off = 10, border = 5) {
  ctx.fillStyle = shadow
  ctx.fillRect(x + off, y + off, w, h)
  ctx.fillStyle = fill
  ctx.fillRect(x, y, w, h)
  ctx.lineWidth = border
  ctx.strokeStyle = INK
  ctx.strokeRect(x + border / 2, y + border / 2, w - border, h - border)
}
function chip(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, fg = '#fff', size = 22) {
  ctx.font = MONO(size)
  const tw = [...text].reduce((a, c) => a + ctx.measureText(c).width + 4, 0)
  const w = tw + 28
  const h = size + 20
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, h)
  ctx.lineWidth = 3
  ctx.strokeStyle = INK
  ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3)
  ctx.fillStyle = fg
  ctx.textBaseline = 'middle'
  spaced(ctx, text, x + 14, y + h / 2 + 1, 4)
  return w
}
function cover(ctx: CanvasRenderingContext2D, img: Img | null, x: number, y: number, s: number, border = 3) {
  if (img) ctx.drawImage(img, x, y, s, s)
  else {
    ctx.fillStyle = INK
    ctx.fillRect(x, y, s, s)
  }
  ctx.lineWidth = border
  ctx.strokeStyle = INK
  ctx.strokeRect(x, y, s, s)
}
function obHeader(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.font = HEAD(size)
  const a = 'OPTIMAL '
  const wa = ctx.measureText(a).width
  ctx.lineWidth = 3
  ctx.strokeStyle = RED
  ctx.strokeText(a, x + 3, y + 3)
  ctx.fillStyle = PAPER
  ctx.fillText(a, x, y)
  ctx.strokeStyle = INK
  ctx.strokeText(a, x, y)
  ctx.fillStyle = INK
  ctx.fillText('BREAKS', x + wa + 3, y + 3)
  ctx.fillStyle = RED
  ctx.fillText('BREAKS', x + wa, y)
}
function uniqueCovers<T extends { artists: string; label: string; title: string }>(ts: T[]) {
  const seen = new Set<string>()
  return ts.filter((t) => {
    const k = t.label + '|' + t.title.replace(/\s*\(.*\)\s*$/, '')
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

type C = CanvasRenderingContext2D
export const DUR = 14
const BEAT = 60 / 135
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => 1 - Math.pow(1 - clamp(x), 3)
const back = (x: number) => {
  x = clamp(x)
  const c = 2.2
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2)
}
const ph = (t: number, a: number, d: number) => clamp((t - a) / d)
const beatPulse = (t: number) => Math.pow(1 - ((t / BEAT) % 1), 3)

function slide(ctx: C, p: number, dx: number, dy: number, fn: () => void) {
  if (p <= 0) return
  ctx.save()
  ctx.globalAlpha = clamp(p * 2)
  const e = ease(p)
  ctx.translate(dx * (1 - e), dy * (1 - e))
  fn()
  ctx.restore()
}
function pop(ctx: C, p: number, cx: number, cy: number, fn: () => void, rot = 0) {
  if (p <= 0) return
  ctx.save()
  const s = back(p)
  ctx.translate(cx, cy)
  ctx.rotate(rot * (1 - ease(p)))
  ctx.scale(s, s)
  ctx.translate(-cx, -cy)
  ctx.globalAlpha = clamp(p * 4)
  fn()
  ctx.restore()
}

// ecualizador al ritmo (135 BPM)
function eq(ctx: C, x: number, y: number, w: number, h: number, n: number, t: number, on = 1) {
  const bw = w / n
  const bp = beatPulse(t)
  for (let i = 0; i < n; i++) {
    const k = hash(i, 7)
    const ph2 = hash(i, 8) * 6.28
    let v = 0.12 + 0.5 * Math.abs(Math.sin(t * (4 + k * 9) + ph2)) + 0.38 * bp * (0.4 + 0.6 * hash(i, 9))
    v = Math.min(1, v) * on + 0.08 * (1 - on)
    const bh = Math.max(5, h * v)
    ctx.fillStyle = INK
    ctx.fillRect(x + i * bw + 1, y + h - bh, bw - 4, bh)
    ctx.fillStyle = i % 3 === 1 ? YELLOW : RED
    ctx.fillRect(x + i * bw + 1, y + h - bh, bw - 4, Math.min(10, bh))
  }
}

type PT = { title: string; artists: string; img: Img | null }
// reproductor «como la web»: portada, NOW PLAYING, título, artista, ecualizador, barra de avance
function player(ctx: C, x: number, y: number, w: number, h: number, tr: PT, prog: number, t: number, label: string, right = '') {
  box(ctx, x, y, w, h, '#fff', INK, 10, 5)
  const cs = h - 36
  cover(ctx, tr.img, x + 18, y + 18, cs, 3)
  const tx = x + 18 + cs + 22
  const eqW = Math.min(170, w * 0.2)
  const tw = w - (tx - x) - eqW - 50
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.font = MONO(19)
  ctx.fillStyle = RED
  spaced(ctx, '▶ ' + label, tx, y + 42, 4)
  ctx.fillStyle = INK
  ctx.fillText(fit(ctx, tr.title, (s) => HEAD(s), tw, 30, 16), tx, y + 84)
  ctx.fillStyle = RED
  ctx.fillText(fit(ctx, tr.artists, (s) => MONO(s), tw, 23, 13), tx, y + 114)
  eq(ctx, x + w - eqW - 26, y + 24, eqW, h * 0.44, 9, t)
  const py = y + h - 34
  const pw = w - (tx - x) - 26
  ctx.fillStyle = PAPER2
  ctx.fillRect(tx, py, pw, 14)
  ctx.fillStyle = RED
  ctx.fillRect(tx, py, pw * clamp(prog), 14)
  ctx.lineWidth = 3
  ctx.strokeStyle = INK
  ctx.strokeRect(tx, py, pw, 14)
  ctx.fillStyle = INK
  ctx.fillRect(tx + pw * clamp(prog) - 7, py - 8, 14, 30)
  if (right) {
    ctx.font = MONO(18)
    ctx.fillStyle = MUTED
    ctx.textAlign = 'right'
    ctx.fillText(right, x + w - 26, py - 12)
    ctx.textAlign = 'left'
  }
}

function scaled(ctx: C, W: number, H: number, V: boolean, dy = 0) {
  if (V) return
  ctx.translate(W / 2, H / 2 + dy)
  ctx.scale(0.94, 0.94)
  ctx.translate(-W / 2, -H / 2)
}

// ===================== TOP 100 =====================
export function animTop(ctx: C, W: number, H: number, rows: TopRow[], t: number) {
  const V = H > W
  paper(ctx, W, H)
  hazard(ctx, 0, 34, W)
  if (V) hazard(ctx, H - 34, 34, W)
  ctx.save()
  scaled(ctx, W, H, V)
  const L = V
    ? { hx: 70, hy: 200, t1: 400, t2: 510, tsize: 104, sub: 565, card: { x: 70, y: 610, w: 930, h: 280 }, list: { x: 70, y: 935, w: 930, rh: 64 }, pl: { x: 70, y: 1545, w: 930, h: 170 }, cta: 1775 }
    : { hx: 90, hy: 120, t1: 300, t2: 400, tsize: 96, sub: 545, card: { x: 90, y: 600, w: 780, h: 340 }, list: { x: 960, y: 110, w: 860, rh: 70 }, pl: { x: 960, y: 795, w: 860, h: 170 }, cta: 1015 }
  const STEP = 0.62
  const T0 = 1.3
  const T1 = T0 + 9 * STEP

  // cabecera
  slide(ctx, ph(t, 0, 0.5), -60, 0, () => {
    obHeader(ctx, L.hx, L.hy, 40)
    chip(ctx, L.hx, L.hy + 32, 'TOP 100 · COMMUNITY', ACID, '#fff', 22)
  })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  slide(ctx, ph(t, 0.15, 0.5), 0, 60, () => {
    ctx.font = HEAD(L.tsize)
    ctx.fillStyle = INK
    if (V) ctx.fillText('MOST SAVED', L.hx - 6, L.t1)
    else {
      ctx.fillText('MOST', L.hx - 4, L.t1)
      ctx.fillText('SAVED', L.hx - 4, L.t2)
    }
  })
  const bY = V ? L.t2 : L.t2 + 100
  slide(ctx, ph(t, 0.35, 0.5), 0, 60, () => {
    ctx.font = HEAD(L.tsize)
    const bw = ctx.measureText('BREAKS').width
    ctx.fillStyle = YELLOW
    const hp = ease(ph(t, 0.7, 0.5))
    ctx.fillRect(L.hx - 10, bY - L.tsize * 0.6, (bw + 18) * hp, L.tsize * 0.5)
    ctx.fillStyle = INK
    ctx.fillText('BREAKS', L.hx - 4, bY)
  })
  slide(ctx, ph(t, 0.8, 0.5), 0, 20, () => {
    ctx.font = MONO(24, 400)
    ctx.fillStyle = MUTED
    spaced(ctx, 'EVERY + IS A VOTE · ONLY REAL SAVES', L.hx, L.sub + (V ? 0 : 0), 3)
  })

  // lista 10 → 2 (cuenta atrás)
  const { list } = L
  slide(ctx, ph(t, 0.9, 0.4), 80, 0, () => box(ctx, list.x, list.y, list.w, list.rh * 9 + 10, PAPER2, INK, 10, 5))
  const curK = t < T1 ? Math.floor((t - T0) / STEP) : 99
  rows.slice(1, 10).forEach((r, i) => {
    const k = 10 - r.pos
    const p = ph(t, T0 + k * STEP, 0.35)
    const y = list.y + 5 + i * list.rh
    slide(ctx, p, 120, 0, () => {
      if (k === curK) {
        ctx.fillStyle = YELLOW
        ctx.fillRect(list.x + 5, y + 3, list.w - 10, list.rh - 3)
      }
      if (i > 0) {
        ctx.fillStyle = INK
        ctx.fillRect(list.x + 5, y, list.w - 10, 3)
      }
      const nb = list.rh - 20
      ctx.fillStyle = r.pos <= 3 ? RED : INK
      ctx.fillRect(list.x + 18, y + 11, nb, nb)
      ctx.fillStyle = '#fff'
      ctx.font = HEAD(nb * 0.5)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(r.pos), list.x + 18 + nb / 2, y + 11 + nb / 2 + 1)
      cover(ctx, r.img, list.x + 30 + nb, y + 9, list.rh - 16, 2)
      ctx.font = MONO(19)
      const st = `${r.saves} SAVES`
      const sw = ctx.measureText(st).width + 22
      const tx = list.x + 30 + nb + list.rh - 16 + 16
      const tw = list.w - (tx - list.x) - sw - 44
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillStyle = INK
      ctx.fillText(fit(ctx, r.title, (s) => HEAD(s), tw, 26, 15), tx, y + list.rh * 0.47)
      ctx.fillStyle = RED
      ctx.fillText(fit(ctx, r.artists, (s) => MONO(s), tw, 22, 13), tx, y + list.rh * 0.84)
      ctx.font = MONO(19)
      ctx.fillStyle = UV
      ctx.fillRect(list.x + list.w - sw - 22, y + list.rh / 2 - 16, sw, 32)
      ctx.strokeStyle = INK
      ctx.lineWidth = 2
      ctx.strokeRect(list.x + list.w - sw - 22, y + list.rh / 2 - 16, sw, 32)
      ctx.fillStyle = '#fff'
      ctx.textBaseline = 'middle'
      ctx.fillText(st, list.x + list.w - sw - 11, y + list.rh / 2 + 1)
    })
  })

  // nº1: hueco con «?» hasta que entra
  const c = L.card
  const r1 = rows[0]
  if (t < T1) {
    slide(ctx, ph(t, 1.0, 0.4), 0, 40, () => {
      ctx.setLineDash([16, 12])
      ctx.lineWidth = 5
      ctx.strokeStyle = INK
      ctx.strokeRect(c.x, c.y, c.w, c.h)
      ctx.setLineDash([])
      ctx.fillStyle = INK
      ctx.font = HEAD(c.h * 0.42)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const wob = Math.sin(t * 6) * 0.04
      ctx.save()
      ctx.translate(c.x + c.w / 2, c.y + c.h / 2)
      ctx.rotate(wob)
      ctx.fillText('#1 ?', 0, 6)
      ctx.restore()
    })
  }
  pop(ctx, ph(t, T1, 0.5), c.x + c.w / 2, c.y + c.h / 2, () => {
    box(ctx, c.x, c.y, c.w, c.h, INK, RED, 14, 5)
    const cs = c.h - 48
    const bp = t > T1 ? beatPulse(t) * 0.025 : 0
    ctx.save()
    ctx.translate(c.x + 24 + cs / 2, c.y + 24 + cs / 2)
    ctx.scale(1 + bp, 1 + bp)
    cover(ctx, r1.img, -cs / 2, -cs / 2, cs, 4)
    ctx.restore()
    pop(ctx, ph(t, T1 + 0.3, 0.4), c.x + 24 + cs - 26, c.y + 50, () => {
      ctx.save()
      ctx.translate(c.x + 24 + cs - 26, c.y + 50)
      ctx.rotate(0.12)
      ctx.fillStyle = RED
      ctx.fillRect(-56, -38, 112, 76)
      ctx.strokeStyle = INK
      ctx.lineWidth = 4
      ctx.strokeRect(-56, -38, 112, 76)
      ctx.fillStyle = '#fff'
      ctx.font = HEAD(42)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('#1', 0, 3)
      ctx.restore()
    })
    const tx = c.x + 24 + cs + 32
    const tw = c.w - (tx - c.x) - 30
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.font = MONO(20)
    ctx.fillStyle = YELLOW
    spaced(ctx, 'NUMBER ONE', tx, c.y + 62, 6)
    ctx.fillStyle = '#fff'
    ctx.fillText(fit(ctx, r1.title.toUpperCase(), (s) => HEAD(s), tw, 46, 24), tx, c.y + 120)
    ctx.fillStyle = RED
    ctx.fillText(fit(ctx, r1.artists, (s) => MONO(s), tw, 28, 16), tx, c.y + 164)
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.fillText(fit(ctx, r1.label.toUpperCase(), (s) => MONO(s, 400), tw, 23, 13), tx, c.y + 200)
    // contador de saves que sube
    const n = Math.round(r1.saves * ease(ph(t, T1 + 0.4, 0.8)))
    ctx.fillStyle = YELLOW
    ctx.fillRect(tx, c.y + c.h - 66, 200, 46)
    ctx.fillStyle = INK
    ctx.font = HEAD(28)
    ctx.textBaseline = 'middle'
    ctx.fillText(`${n}`, tx + 16, c.y + c.h - 42)
    ctx.font = MONO(19)
    spaced(ctx, 'SAVES', tx + 76, c.y + c.h - 42, 3)
  }, -0.08)

  // reproductor
  const curRow = t >= T1 ? r1 : rows.find((r) => 10 - r.pos === Math.max(0, curK)) || rows[Math.min(9, rows.length - 1)]
  const prog = t >= T1 ? (t - T1) / (DUR - T1) : ((t - T0) % STEP) / STEP
  slide(ctx, ph(t, T0 - 0.2, 0.4), 0, 60, () =>
    player(ctx, L.pl.x, L.pl.y, L.pl.w, L.pl.h, curRow, prog, t, `NOW PLAYING · #${curRow.pos}`),
  )
  // CTA
  slide(ctx, ph(t, T1 + 1.2, 0.5), 0, 20, () => {
    const pulse = 1 + 0.04 * beatPulse(t)
    ctx.save()
    ctx.translate(V ? W / 2 : L.pl.x + L.pl.w / 2, L.cta)
    ctx.scale(pulse, pulse)
    ctx.font = HEAD(V ? 30 : 26)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const txt = V ? 'FULL TOP 100 · LINK IN BIO' : 'FULL TOP 100 · LINK IN POST'
    const w = ctx.measureText(txt).width + 60
    ctx.fillStyle = INK
    ctx.fillRect(-w / 2 + 8, -34 + 8, w, 68)
    ctx.fillStyle = RED
    ctx.fillRect(-w / 2, -34, w, 68)
    ctx.lineWidth = 4
    ctx.strokeStyle = INK
    ctx.strokeRect(-w / 2, -34, w, 68)
    ctx.fillStyle = '#fff'
    ctx.fillText(txt, 0, 2)
    ctx.restore()
  })
  ctx.restore()
}

// ===================== NEW RELEASES =====================
export function animWeek(ctx: C, W: number, H: number, d: WeekData, t: number) {
  const V = H > W
  paper(ctx, W, H, PAPER2)
  const strip = `OPTIMAL BREAKS · NEW RELEASES · WEEK OF ${d.week.toUpperCase()} · `
  for (const [yy, dir] of (V ? [[0, -1], [H - 64, 1]] : [[0, -1]]) as [number, number][]) {
    ctx.fillStyle = RED
    ctx.fillRect(0, yy, W, 64)
    ctx.fillStyle = INK
    ctx.fillRect(0, yy === 0 ? 64 : yy - 5, W, 5)
    ctx.fillStyle = '#fff'
    ctx.font = MONO(22)
    ctx.textBaseline = 'middle'
    const sw = spaced(ctx, strip, -1e5, -1000, 4) + 4
    let sx = (((dir * t * 90) % sw) + sw) % sw - sw
    while (sx < W) {
      spaced(ctx, strip, sx, yy + 34, 4)
      sx += sw
    }
  }
  ctx.save()
  scaled(ctx, W, H, V, 20)
  const L = V
    ? { hx: 70, hy: 200, n: 400, r: 510, bx: 70, by: 560, bw: 940, cs: 250, gy: 690, gx: 0, pl: { x: 70, y: 1560, w: 940, h: 170 } }
    : { hx: 90, hy: 120, n: 310, r: 430, bx: 90, by: 480, bw: 800, cs: 236, gy: 110, gx: 1010, pl: { x: 90, y: 600, w: 800, h: 170 } }
  const gap = 18
  const gw = L.cs * 3 + gap * 2 + 44
  const gx = V ? (W - gw) / 2 - 6 : L.gx

  slide(ctx, ph(t, 0, 0.5), -60, 0, () => {
    obHeader(ctx, L.hx, L.hy, 40)
    chip(ctx, L.hx, L.hy + 32, 'WEEKLY CHART', RED, '#fff', 22)
  })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  slide(ctx, ph(t, 0.15, 0.5), 0, 60, () => {
    ctx.font = HEAD(112)
    ctx.fillStyle = INK
    ctx.fillText('NEW', L.hx - 4, L.n)
  })
  slide(ctx, ph(t, 0.3, 0.5), 0, 60, () => {
    ctx.font = HEAD(112)
    const off = 6 * ease(ph(t, 0.6, 0.3))
    ctx.fillStyle = INK
    ctx.fillText('RELEASES', L.hx - 4 + off, L.r + off)
    ctx.fillStyle = RED
    ctx.fillText('RELEASES', L.hx - 4, L.r)
  })
  slide(ctx, ph(t, 0.6, 0.45), -80, 0, () => {
    ctx.fillStyle = '#f2e8a6'
    ctx.fillRect(L.bx, L.by, L.bw, 84)
    ctx.lineWidth = 5
    ctx.strokeStyle = RED
    ctx.strokeRect(L.bx, L.by, L.bw, 84)
    ctx.fillStyle = INK
    ctx.font = MONO(28)
    ctx.textBaseline = 'middle'
    ctx.fillText(`▼  Week of ${d.week}`, L.bx + 22, L.by + 44)
    chip(ctx, L.bx + L.bw - 200, L.by + 22, 'THIS WEEK', ACID, '#fff', 18)
  })

  // estantería de portadas
  const covers = uniqueCovers(d.tracks).slice(0, 9)
  const TP = 3.0
  const SEG = (DUR - TP) / covers.length
  const ci = t >= TP ? Math.min(covers.length - 1, Math.floor((t - TP) / SEG)) : -1
  slide(ctx, ph(t, 0.7, 0.4), 0, 60, () => {
    box(ctx, gx, L.gy, gw, gw, '#fff', RED, 14, 5)
    ctx.save()
    ctx.translate(gx + gw / 2, L.gy - 6)
    ctx.rotate(-0.03)
    ctx.fillStyle = 'rgba(247,231,51,0.85)'
    ctx.fillRect(-120, -18, 240, 40)
    ctx.restore()
  })
  const pos = (i: number) => [gx + 22 + (i % 3) * (L.cs + gap), L.gy + 22 + Math.floor(i / 3) * (L.cs + gap)]
  covers.forEach((tr, i) => {
    const [x, y] = pos(i)
    if (i === ci) return
    pop(ctx, ph(t, 1.0 + i * 0.14, 0.4), x + L.cs / 2, y + L.cs / 2, () => {
      cover(ctx, tr.img, x, y, L.cs, 3)
      if (ci >= 0) {
        ctx.fillStyle = 'rgba(243,234,216,0.35)'
        ctx.fillRect(x, y, L.cs, L.cs)
      }
    }, (hash(i, 3) - 0.5) * 0.6)
  })
  if (ci >= 0) {
    const [x, y] = pos(ci)
    const lift = ease(ph(t, TP + ci * SEG, 0.25))
    const s = 1 + 0.08 * lift + 0.015 * beatPulse(t)
    ctx.save()
    ctx.translate(x + L.cs / 2, y + L.cs / 2)
    ctx.scale(s, s)
    ctx.rotate(-0.03 * lift)
    ctx.fillStyle = INK
    ctx.fillRect(-L.cs / 2 + 10, -L.cs / 2 + 12, L.cs, L.cs)
    cover(ctx, covers[ci].img, -L.cs / 2, -L.cs / 2, L.cs, 3)
    ctx.lineWidth = 8
    ctx.strokeStyle = RED
    ctx.strokeRect(-L.cs / 2 - 4, -L.cs / 2 - 4, L.cs + 8, L.cs + 8)
    // mini ecualizador sobre la portada
    ctx.fillStyle = 'rgba(26,26,26,0.85)'
    ctx.fillRect(-L.cs / 2, L.cs / 2 - 62, L.cs, 62)
    eq(ctx, -L.cs / 2 + 14, L.cs / 2 - 56, L.cs - 28, 50, 12, t)
    ctx.restore()
  }
  // sello
  const sx = V ? gx + gw - 30 : gx + gw - 30
  const sy = L.gy + gw - 40
  pop(ctx, ph(t, 2.4, 0.45), sx, sy, () => {
    ctx.save()
    ctx.translate(sx, sy)
    ctx.rotate(-0.18 + 0.03 * Math.sin(t * 2))
    ctx.fillStyle = YELLOW
    ctx.beginPath()
    ctx.arc(0, 0, 110, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = 6
    ctx.strokeStyle = RED
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, 94, 0, Math.PI * 2)
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = RED
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = HEAD(62)
    ctx.fillText(String(Math.round(d.count * ease(ph(t, 2.4, 0.8)))), 0, -12)
    ctx.font = MONO(19)
    spaced(ctx, 'NEW TRACKS', 0, 40, 3, 'center')
    ctx.restore()
  }, 0.5)

  // reproductor + siguiente
  const cur = covers[Math.max(0, ci)]
  const prog = ci >= 0 ? ((t - TP) % SEG) / SEG : 0
  slide(ctx, ph(t, TP - 0.4, 0.4), 0, 60, () =>
    player(ctx, L.pl.x, L.pl.y, L.pl.w, L.pl.h, cur, prog, t, 'NOW PLAYING', `${Math.max(0, ci) + 1} / ${d.count}`),
  )
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  if (!V) {
    const nx = covers.slice(ci + 1, ci + 3)
    slide(ctx, ph(t, TP - 0.2, 0.4), 0, 40, () => {
      ctx.font = MONO(20)
      ctx.fillStyle = MUTED
      spaced(ctx, 'UP NEXT', L.bx, L.pl.y + L.pl.h + 52, 4)
      nx.forEach((tr, i) => {
        const y = L.pl.y + L.pl.h + 70 + i * 62
        cover(ctx, tr.img, L.bx, y, 50, 2)
        ctx.fillStyle = INK
        ctx.fillText(fit(ctx, tr.title, (s) => HEAD(s), 420, 22, 14), L.bx + 66, y + 24)
        ctx.fillStyle = RED
        ctx.fillText(fit(ctx, tr.artists, (s) => MONO(s), 300, 19, 12), L.bx + 66, y + 48)
      })
    })
  }
  slide(ctx, ph(t, TP, 0.4), 0, 20, () => {
    ctx.font = MONO(22)
    ctx.fillStyle = INK
    const txt = `LISTEN ALL ${d.count} · ${V ? 'LINK IN BIO' : 'LINK IN POST'}`
    if (V) spaced(ctx, txt, W / 2, L.pl.y + L.pl.h + 66, 3, 'center')
    else spaced(ctx, txt, L.bx + L.bw, L.pl.y + L.pl.h + 52, 3, "right")
  })
  ctx.restore()
}

// ===================== BLOG =====================
export type BlogAnim = {
  title: string
  /** Índice de palabra desde el que se subraya en amarillo (ver `blogHighlightFrom`). */
  highlightFrom: number
  date: string
  tags: string[]
  img: Img | null
  /** Temas del álbum (si el artículo lo tiene): el reproductor los recorre. */
  tracks: { title: string; meta: string; artists?: string }[]
  artist: string
  label: string
  /** Sin temas: el extracto ocupa el hueco del reproductor. */
  excerpt: string
}

/** Subrayado: lo que va tras «:» o, si no hay, el último tercio del título. */
export function blogHighlightFrom(title: string): number {
  const words = title.trim().split(/\s+/)
  const colon = words.findIndex((w) => w.endsWith(':'))
  if (colon >= 0 && colon < words.length - 1) return colon + 1
  return Math.max(1, words.length - Math.max(2, Math.round(words.length / 3)))
}

function vinyl(ctx: C, cx: number, cy: number, r: number, rot: number, label: string) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  ctx.fillStyle = '#111'
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'
  ctx.lineWidth = 2
  for (let rr = r * 0.4; rr < r * 0.96; rr += 7) {
    ctx.beginPath()
    ctx.arc(0, 0, rr, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.fillStyle = RED
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = YELLOW
  ctx.font = HEAD(r * 0.09)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('OPTIMAL', 0, -r * 0.14)
  ctx.fillText('BREAKS', 0, -r * 0.03)
  ctx.font = MONO(r * 0.06)
  ctx.fillStyle = '#fff'
  ctx.fillText(label, 0, r * 0.15)
  ctx.fillStyle = PAPER2
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.025, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  // brillo fijo
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.clip()
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
  g.addColorStop(0.3, 'rgba(255,255,255,0)')
  g.addColorStop(0.5, 'rgba(255,255,255,0.1)')
  g.addColorStop(0.7, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
  ctx.restore()
}

export function animBlog(ctx: C, W: number, H: number, d: BlogAnim, t: number) {
  const V = H > W
  paper(ctx, W, H, '#ece2cf')
  ctx.fillStyle = YELLOW
  ctx.fillRect(0, 0, W, 64)
  hazard(ctx, 64, 26, W)
  if (V) hazard(ctx, H - 30, 30, W)
  ctx.fillStyle = INK
  ctx.font = MONO(20)
  ctx.textBaseline = 'middle'
  spaced(ctx, 'OPTIMAL BREAKS · THE BREAKBEAT BIBLE · BLOG', V ? W / 2 : 60, 34, 5, V ? 'center' : 'left')
  ctx.save()
  scaled(ctx, W, H, V, 20)
  const L = V
    ? { x: 70, chipY: 190, ty: 330, ts: 64, lh: 76, ww: 930, tagMax: 1010, pc: 500 }
    : { x: 90, chipY: 150, ty: 270, ts: 70, lh: 82, ww: 1060, tagMax: 1150, pc: 440 }

  slide(ctx, ph(t, 0, 0.4), -40, 0, () => {
    let x = L.x
    x += chip(ctx, x, L.chipY, 'ARTICLE', RED, '#fff', 20) + 16
    ctx.font = MONO(22, 400)
    ctx.fillStyle = MUTED
    ctx.textBaseline = 'middle'
    spaced(ctx, d.date.toUpperCase(), x, L.chipY + 21, 3)
  })
  // Títulos largos: baja el cuerpo hasta caber en 4 líneas.
  let ts = L.ts
  ctx.font = HEAD(ts)
  let lines = wrap(ctx, d.title.toUpperCase(), L.ww)
  while (lines.length > 4 && ts > 40) {
    ts -= 4
    ctx.font = HEAD(ts)
    lines = wrap(ctx, d.title.toUpperCase(), L.ww)
  }
  lines = lines.slice(0, 5)
  const lh = Math.round(ts * 1.18)
  let y = L.ty - (L.ts - ts)
  let wc = 0
  lines.forEach((ln, li) => {
    const words = ln.split(' ')
    const hiFrom = Math.max(0, d.highlightFrom - wc)
    const yy = y
    slide(ctx, ph(t, 0.25 + li * 0.15, 0.45), 0, 50, () => {
      ctx.font = HEAD(ts)
      if (hiFrom < words.length) {
        const pre = words.slice(0, hiFrom).join(' ')
        const preW = pre ? ctx.measureText(pre + ' ').width : 0
        const hiW = ctx.measureText(words.slice(hiFrom).join(' ')).width
        ctx.fillStyle = YELLOW
        ctx.fillRect(L.x - 6 + preW, yy - ts * 0.84, (hiW + 14) * ease(ph(t, 1.2, 0.5)), ts * 1.06)
      }
      ctx.fillStyle = INK
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(ln, L.x, yy)
    })
    y += lh
    wc += words.length
  })
  slide(ctx, ph(t, 1.3, 0.4), 0, 20, () => {
    ctx.font = MONO(20)
    ctx.fillStyle = MUTED
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    spaced(ctx, d.label ? `BY OPTIMAL BREAKS · ${d.label.toUpperCase()}` : 'BY OPTIMAL BREAKS', L.x, y + 4, 4)
  })
  let tx = L.x
  let ty = y + 36
  d.tags.slice(0, 6).forEach((tg, i) => {
    ctx.font = MONO(18)
    const w = [...tg].reduce((a, ch) => a + ctx.measureText(ch).width + 4, 0) + 28
    if (tx + w > L.tagMax) {
      tx = L.x
      ty += 52
    }
    const x0 = tx
    const y0 = ty
    pop(ctx, ph(t, 1.5 + i * 0.1, 0.35), x0 + w / 2, y0 + 19, () => chip(ctx, x0, y0, tg, INK, '#fff', 18))
    tx += w + 10
  })

  // portada + vinilo
  const pc = L.pc
  const hasTracks = d.tracks.length > 0
  // Con álbum, la funda se aparta para que asome el vinilo.
  const ccx = V ? (hasTracks ? W / 2 - 100 : W / 2) : hasTracks ? 1330 : 1420
  const ccy = V ? ty + 110 + pc / 2 + 20 : 390
  const out = ease(ph(t, 1.9, 0.9)) * pc * 0.42
  const rot = t * 3.49
  const coverIn = ph(t, 0.7, 0.7)
  if (coverIn > 0) {
    ctx.save()
    ctx.globalAlpha = clamp(coverIn * 2)
    const e = back(coverIn)
    ctx.translate(ccx, ccy - 120 * (1 - ease(coverIn)))
    ctx.rotate(0.03 + 0.25 * (1 - e))
    ctx.translate(-ccx, -ccy)
    if (out > 1 && hasTracks) vinyl(ctx, ccx + out, ccy, pc * 0.47, rot, `${d.tracks.length} TRACKS`)
    ctx.translate(ccx, ccy)
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(-pc / 2 + 14, -pc / 2 + 16, pc, pc)
    ctx.fillStyle = '#fff'
    ctx.fillRect(-pc / 2 - 18, -pc / 2 - 18, pc + 36, pc + 36)
    if (d.img) ctx.drawImage(d.img, -pc / 2, -pc / 2, pc, pc)
    ctx.strokeStyle = INK
    ctx.lineWidth = 4
    ctx.strokeRect(-pc / 2 - 18, -pc / 2 - 18, pc + 36, pc + 36)
    ctx.save()
    ctx.translate(0, -pc / 2 - 20)
    ctx.rotate(-0.04)
    ctx.fillStyle = 'rgba(160,150,40,0.85)'
    ctx.fillRect(-90, -18, 180, 36)
    ctx.restore()
    ctx.restore()
  }
  // pegatina con nº de temas
  const stx = ccx - pc / 2 + 10
  const sty = ccy + pc / 2 - 20
  if (hasTracks) pop(ctx, ph(t, 2.6, 0.4), stx, sty, () => {
    ctx.save()
    ctx.translate(stx, sty)
    ctx.rotate(-0.15)
    const s = 1 + 0.05 * beatPulse(t)
    ctx.scale(s, s)
    ctx.fillStyle = UV
    ctx.beginPath()
    ctx.arc(0, 0, 76, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = INK
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.font = HEAD(40)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(d.tracks.length), 0, -10)
    ctx.font = MONO(15)
    ctx.fillText('TRACKS · PLAY', 0, 26)
    ctx.restore()
  }, 0.6)

  // reproductor recorriendo el tracklist
  const TP = 3.0
  // Hasta 11 temas en pantalla; si el álbum es más largo, se recorren los primeros.
  const shown = d.tracks.slice(0, 11)
  const SEG = (DUR - TP - 1.2) / Math.max(1, shown.length)
  const ti = t >= TP ? Math.min(shown.length - 1, Math.floor((t - TP) / SEG)) : 0
  const prog = t >= TP ? clamp((t - TP - ti * SEG) / SEG) : 0
  const pl = V ? { x: 70, y: ccy + pc / 2 + 80, w: 930, h: 170 } : { x: 1080, y: 720, w: 760, h: 170 }
  if (hasTracks) {
    const tr = shown[ti]
    slide(ctx, ph(t, TP - 0.5, 0.45), 0, 60, () =>
      player(ctx, pl.x, pl.y, pl.w, pl.h, { title: tr.title, artists: tr.artists || d.artist, img: d.img }, prog, t, `TRACK ${String(ti + 1).padStart(2, '0')}/${d.tracks.length}`, tr.meta),
    )
  } else if (d.excerpt) {
    slide(ctx, ph(t, 2.2, 0.45), 0, 60, () => {
      ctx.font = MONO(24, 400)
      const ex = wrap(ctx, d.excerpt, pl.w - 60).slice(0, 4)
      box(ctx, pl.x, pl.y, pl.w, Math.max(pl.h, ex.length * 36 + 44), '#fff', INK, 10, 4)
      ctx.fillStyle = INK
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ex.forEach((l, i) => ctx.fillText(l, pl.x + 30, pl.y + 50 + i * 36))
    })
  }
  // botón leer (late al final)
  const by = V ? pl.y + (hasTracks ? pl.h : Math.max(pl.h, 188)) + 50 : ty + 110
  const bw = V ? 930 : 620
  slide(ctx, ph(t, V ? TP : 2.0, 0.4), 0, 30, () => {
    const s = t > DUR - 2.5 ? 1 + 0.04 * beatPulse(t) : 1
    ctx.save()
    ctx.translate(L.x + bw / 2, by + 42)
    ctx.scale(s, s)
    ctx.translate(-(L.x + bw / 2), -(by + 42))
    box(ctx, L.x, by, bw, 84, YELLOW, INK, 10, 5)
    ctx.fillStyle = INK
    ctx.font = HEAD(30)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(V ? 'READ IT · LINK IN BIO →' : 'READ IT · LINK IN POST →', L.x + bw / 2, by + 44)
    ctx.restore()
  })
  ctx.restore()
}

// ===================== QUINCENA (blog con digest) =====================
// Escenas cortas de datos, no el artículo: cada una dice quién lidera y lo
// enseña con barras, carátulas o fotos. Rótulo de datos corriendo arriba y
// barrido rojo entre escenas.
export type FortnightTrackAnim = { title: string; artists: string; value: number; img: Img | null }
export type FortnightAnim = {
  range: string
  /** Ausente = FORTNIGHT. */
  period?: 'FORTNIGHT' | 'MONTH' | 'QUARTER' | 'WEEK' | 'YEAR'
  totals: { tracks: number; artists: number; labels: number; releases: number; prev: number }
  covers: (Img | null)[]
  played: FortnightTrackAnim[]
  voted: FortnightTrackAnim[]
  artists: { name: string; tracks: number; releases: number }[]
  stars: { rank: number; name: string; track: string; img: Img | null }[]
  labels: { name: string; tracks: number }[]
  bpm: number | null
  prevBpm: number | null
  bands: { band: string; count: number }[]
  key: string | null
  debutTotal: number
  debut: string[]
  /** Tema que suena en el vídeo: reproductor abajo a la izquierda. `env` = volumen por fotograma (30 fps). */
  playing?: { title: string; artists: string; img: Img | null; env: Float32Array | null; full?: boolean } | null
}
/** Cada escena dura ~7 s: da tiempo a leer el titular, los datos y el recuadro «WHAT YOU SEE». */
export const FORTNIGHT_DUR = 60
/** Las entradas del contenido (filas, barras, carátulas) van a este ritmo más lento que el titular. */
const FN_PACE = 1.8

type FnScene = 'intro' | 'played' | 'voted' | 'artists' | 'stars' | 'labels' | 'sound' | 'outro'
type Box = { x: number; y: number; w: number; h: number }
/** `note`: recuadro «WHAT YOU SEE» que explica la escena. */
type FnLayout = { V: boolean; hx: number; kY: number; hY: number; hW: number; S: Box; note?: Box; foot: Box }

function fnScenes(d: FortnightAnim): { k: FnScene; a: number; b: number }[] {
  const all: [FnScene, number, boolean][] = [
    ['intro', 3.2, true],
    ['played', 4.2, d.played.length > 0],
    ['voted', 3.8, d.voted.length > 0],
    ['artists', 3.8, d.artists.length > 0],
    ['stars', 4, d.stars.length > 0],
    ['labels', 2.8, d.labels.length > 0],
    ['sound', 2.8, d.bands.length > 0],
    ['outro', 3.4, true],
  ]
  const on = all.filter(([, , ok]) => ok)
  const k = FORTNIGHT_DUR / on.reduce((s, [, w]) => s + w, 0)
  let a = 0
  return on.map(([key, w]) => {
    const sc = { k: key, a, b: a + w * k }
    a = sc.b
    return sc
  })
}

function fnHeader(ctx: C, L: FnLayout, lt: number, kicker: string, head: string, sub: string, color: string) {
  slide(ctx, ph(lt, 0, 0.35), -90, 0, () => chip(ctx, L.hx, L.kY, kicker, color, '#fff', L.V ? 24 : 22))
  let s = L.V ? 100 : 86
  ctx.font = HEAD(s)
  const forced = head.includes('\n')
  const wrapHead = () => (forced ? head.toUpperCase().split('\n') : wrap(ctx, head.toUpperCase(), L.hW))
  let lines = wrapHead()
  while (forced && lines.some((l) => ctx.measureText(l).width > L.hW) && s > 48) {
    s -= 4
    ctx.font = HEAD(s)
  }
  while (lines.length > 2 && s > 48) {
    s -= 4
    ctx.font = HEAD(s)
    lines = wrapHead()
  }
  if (lines.length > 2) lines = [lines[0], fit(ctx, lines.slice(1).join(' '), HEAD, L.hW, s, s)]
  const lh = s * 1.08
  lines.forEach((ln, i) => {
    const y = L.hY + i * lh
    slide(ctx, ph(lt, 0.1 + i * 0.12, 0.4), 0, 70, () => {
      ctx.font = HEAD(s)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      if (i === lines.length - 1) {
        ctx.fillStyle = YELLOW
        ctx.fillRect(L.hx - 8, y - s * 0.78, (ctx.measureText(ln).width + 16) * ease(ph(lt, 0.45, 0.4)), s * 0.95)
      }
      ctx.fillStyle = INK
      ctx.fillText(ln, L.hx, y)
    })
  })
  if (!sub) return
  const sy = L.hY + (lines.length - 1) * lh + (L.V ? 70 : 64)
  slide(ctx, ph(lt, 0.4, 0.4), 0, 30, () => {
    ctx.font = MONO(L.V ? 30 : 27)
    ctx.fillStyle = RED
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    wrap(ctx, sub, L.hW).slice(0, 2).forEach((l, i) => ctx.fillText(l, L.hx, sy + i * (L.V ? 40 : 36)))
  })
}

function fnRanking(ctx: C, S: Box, rows: FortnightTrackAnim[], lt: number, t: number, unit: string, accent: string, startNo = 1) {
  const n = Math.min(5, rows.length)
  const gap = 16
  const rh = (S.h - gap * (n - 1)) / 5
  const max = Math.max(1, ...rows.slice(0, n).map((r) => r.value))
  rows.slice(0, n).forEach((r, i) => {
    const y = S.y + i * (rh + gap)
    // Cuenta atrás: entra el 5.º y el n.º 1 el último.
    const at = 0.35 + (n - 1 - i) * 0.35
    slide(ctx, ph(lt, at, 0.4), 180, 0, () => {
      const top = i === 0
      box(ctx, S.x, y, S.w, rh, top ? YELLOW : '#fff', INK, 8, 4)
      ctx.fillStyle = top ? RED : INK
      ctx.font = HEAD(rh * 0.36)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(startNo + i), S.x + 52, y + rh / 2 + 2)
      const cs = rh - 28
      const cx = S.x + 100
      ctx.save()
      if (top) {
        const s = 1 + 0.05 * beatPulse(t)
        ctx.translate(cx + cs / 2, y + 14 + cs / 2)
        ctx.scale(s, s)
        ctx.translate(-(cx + cs / 2), -(y + 14 + cs / 2))
      }
      cover(ctx, r.img, cx, y + 14, cs, 3)
      ctx.restore()
      const tx = cx + cs + 24
      const tw = S.w - (tx - S.x) - 170
      const grow = ease(ph(lt, at + 0.25, 0.8))
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillStyle = INK
      ctx.fillText(fit(ctx, r.title.toUpperCase(), HEAD, tw, rh * 0.19, 14), tx, y + rh * 0.36)
      ctx.fillStyle = RED
      ctx.fillText(fit(ctx, r.artists, (s) => MONO(s), tw, rh * 0.15, 12), tx, y + rh * 0.58)
      const by = y + rh * 0.7
      const bh = rh * 0.13
      ctx.fillStyle = PAPER2
      ctx.fillRect(tx, by, tw, bh)
      ctx.fillStyle = accent
      ctx.fillRect(tx, by, tw * (r.value / max) * grow, bh)
      ctx.lineWidth = 2
      ctx.strokeStyle = INK
      ctx.strokeRect(tx, by, tw, bh)
      ctx.textAlign = 'right'
      ctx.fillStyle = INK
      ctx.font = HEAD(rh * 0.3)
      ctx.fillText(String(Math.round(r.value * grow)), S.x + S.w - 26, y + rh * 0.54)
      ctx.font = MONO(rh * 0.11)
      ctx.fillStyle = MUTED
      ctx.fillText(unit, S.x + S.w - 26, y + rh * 0.78)
    })
  })
}

function fnBars(ctx: C, S: Box, rows: { name: string; value: number; note: string }[], lt: number, t: number, max6 = 6) {
  const n = Math.min(max6, rows.length)
  const gap = 20
  const rh = (S.h - gap * (max6 - 1)) / max6
  const max = Math.max(1, ...rows.slice(0, n).map((r) => r.value))
  rows.slice(0, n).forEach((r, i) => {
    const y = S.y + i * (rh + gap)
    const at = 0.3 + i * 0.14
    slide(ctx, ph(lt, at, 0.4), -160, 0, () => {
      const grow = ease(ph(lt, at + 0.15, 0.9))
      ctx.font = MONO(rh * 0.17)
      const noteW = ctx.measureText(r.note).width
      ctx.fillStyle = MUTED
      ctx.textAlign = 'right'
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(r.note, S.x + S.w, y + rh * 0.36)
      ctx.textAlign = 'left'
      ctx.fillStyle = INK
      ctx.fillText(fit(ctx, r.name.toUpperCase(), HEAD, S.w - noteW - 28, rh * 0.32, 14), S.x, y + rh * 0.36)
      const by = y + rh * 0.48
      const bh = rh * 0.44
      const bw = (S.w - 8) * (r.value / max) * grow
      ctx.fillStyle = INK
      ctx.fillRect(S.x + 6, by + 6, Math.max(bw, 10), bh)
      ctx.fillStyle = i === 0 ? RED : i % 2 ? UV : INK
      ctx.fillRect(S.x, by, Math.max(bw, 10), bh)
      ctx.lineWidth = 3
      ctx.strokeStyle = INK
      ctx.strokeRect(S.x, by, Math.max(bw, 10), bh)
      if (bw > 90) {
        ctx.fillStyle = i === 0 ? YELLOW : '#fff'
        ctx.font = HEAD(bh * 0.6)
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(Math.round(r.value * grow)), S.x + bw - 14, by + bh / 2 + 2)
      }
    })
    if (i === 0) {
      const lx = S.x + S.w * 0.55
      const ly = y + rh * 0.7
      pop(ctx, ph(lt, at + 1, 0.4), lx, ly, () => {
        ctx.save()
        ctx.translate(lx, ly)
        ctx.rotate(-0.14 + 0.03 * Math.sin(t * 3))
        const s = 1 + 0.06 * beatPulse(t)
        ctx.scale(s, s)
        ctx.fillStyle = YELLOW
        ctx.fillRect(-82, -26, 164, 52)
        ctx.lineWidth = 4
        ctx.strokeStyle = INK
        ctx.strokeRect(-82, -26, 164, 52)
        ctx.fillStyle = INK
        ctx.font = HEAD(24)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('LEADER', 0, 2)
        ctx.restore()
      }, 0.4)
    }
  })
}

function fnCoverRow(ctx: C, imgs: (Img | null)[], x: number, y: number, w: number, cs: number, speed: number, t: number) {
  const list = imgs.filter(Boolean) as Img[]
  if (!list.length) return
  const gap = 14
  const span = list.length * (cs + gap)
  const off = (((t * speed) % span) + span) % span
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y - 4, w, cs + 8)
  ctx.clip()
  for (let k = -1; k <= Math.ceil(w / span) + 1; k++) {
    list.forEach((im, i) => {
      const cx = x + k * span + i * (cs + gap) - off
      if (cx > x - cs && cx < x + w) cover(ctx, im, cx, y, cs, 3)
    })
  }
  ctx.restore()
}

/** Qué enseña cada escena, en una frase corta y en los dos idiomas. */
function fnNoteText(k: FnScene, d: FortnightAnim, P: string): { es: string; en: string } {
  const p = P.toLowerCase()
  const pEs = P === 'YEAR' ? 'el año' : P === 'QUARTER' ? 'el trimestre' : P === 'MONTH' ? 'el mes' : P === 'WEEK' ? 'la semana' : 'la quincena'
  const n = Math.abs(d.totals.tracks - d.totals.prev)
  const up = d.totals.tracks >= d.totals.prev
  const { tracks, artists, labels } = d.totals
  switch (k) {
    case 'intro':
      return P === 'WEEK'
        ? {
            es: `Salen la semana que viene: ${tracks} temas, ${artists} artistas, ${labels} sellos.`,
            en: `Out next week: ${tracks} tracks, ${artists} artists, ${labels} labels.`,
          }
        : {
            es: `${tracks} temas nuevos de ${artists} artistas y ${labels} sellos. ${n} ${up ? 'más' : 'menos'} que ${pEs} anterior.`,
            en: `${tracks} new tracks from ${artists} artists and ${labels} labels. ${n} ${up ? 'more' : 'fewer'} than last ${p}.`,
          }
    case 'played':
      return {
        es: 'Los 5 más escuchados. Solo cuentan las escuchas en optimalbreaks.com.',
        en: 'The 5 most played. Only plays on optimalbreaks.com count.',
      }
    case 'voted':
      return { es: 'Los 5 más guardados con el «+». Cada «+» es un voto.', en: 'The 5 most saved with the «+». Every save is a vote.' }
    case 'artists':
      return { es: 'Quién sacó más temas. Barra = temas; nota = discos.', en: 'Who released the most tracks. Bar = tracks; note = releases.' }
    case 'stars':
      return {
        es: 'Artistas del Top 100 de la comunidad con música nueva. En rojo, su puesto.',
        en: 'Community Top 100 artists with new music. Red tag = their rank.',
      }
    case 'labels':
      return { es: 'Los sellos que más temas sacaron.', en: 'The labels that released the most tracks.' }
    case 'sound':
      return {
        es: `BPM medio y temas por rango. En rojo, el más lleno.${d.key ? ` Tonalidad top: ${d.key}.` : ''}`,
        en: `Average BPM and tracks per range. Red is the busiest.${d.key ? ` Top key: ${d.key}.` : ''}`,
      }
    default:
      return { es: 'Todas las portadas. Los temas, con su preview, en el artículo.', en: 'Every cover. All the tracks, with previews, in the article.' }
  }
}

/**
 * Recuadro «LO QUE VES»: la frase en español, grande, y debajo la inglesa, más
 * pequeña y en gris (el público es sobre todo español). Entran a máquina, al ritmo de lectura.
 */
function fnNote(ctx: C, L: FnLayout, lt: number, text: { es: string; en: string }) {
  const N = L.note
  if (!N) return
  const main = text.es
  const alt = text.en
  slide(ctx, ph(lt, 0.6, 0.45), 0, 40, () => {
    box(ctx, N.x, N.y, N.w, N.h, '#fff', INK, 8, 4)
    chip(ctx, N.x + 24, N.y - 18, 'LO QUE VES · WHAT YOU SEE', INK, YELLOW, L.V ? 22 : 20)
    const tw = N.w - 56
    const gap = 16
    // Letra grande para leerla en el móvil; solo baja si las dos frases no caben enteras.
    const measure = (fs: number) => {
      const fb = Math.round(fs * 0.76)
      ctx.font = MONO(fs)
      const a = wrap(ctx, main, tw)
      ctx.font = MONO(fb, 400)
      const b = wrap(ctx, alt, tw)
      const lha = fs * 1.26
      const lhb = fb * 1.3
      return { fs, fb, a, b, lha, lhb, h: a.length * lha + gap + b.length * lhb }
    }
    let m = measure(L.V ? 36 : 32)
    while (m.fs > 24 && m.h > N.h - 44) m = measure(m.fs - 2)
    const total = main.length + alt.length
    let left = Math.floor(total * ph(lt, 0.9, Math.max(1.4, total * 0.016)))
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    let y = N.y + 26 + m.fs
    ctx.font = MONO(m.fs)
    ctx.fillStyle = INK
    for (const ln of m.a) {
      if (left > 0) ctx.fillText(ln.slice(0, left), N.x + 28, y)
      left -= ln.length + 1
      y += m.lha
    }
    y += gap - m.lha + m.lhb
    ctx.font = MONO(m.fb, 400)
    ctx.fillStyle = MUTED
    for (const ln of m.b) {
      if (left > 0) ctx.fillText(ln.slice(0, left), N.x + 28, y)
      left -= ln.length + 1
      y += m.lhb
    }
  })
}

export function animFortnight(ctx: C, W: number, H: number, d: FortnightAnim, t: number) {
  const V = H > W
  const P = d.period ?? 'FORTNIGHT'
  const L: FnLayout = V
    ? {
        V, hx: 70, kY: 180, hY: 340, hW: 940,
        S: { x: 70, y: 590, w: 940, h: 720 },
        note: { x: 70, y: 1336, w: 940, h: 322 },
        foot: { x: 70, y: 1682, w: 940, h: 18 },
      }
    : {
        V, hx: 90, kY: 160, hY: 310, hW: 760,
        S: { x: 940, y: 130, w: 890, h: 850 },
        note: { x: 90, y: 556, w: 760, h: 304 },
        foot: { x: 90, y: 880, w: 760, h: 16 },
      }
  const S = L.S
  paper(ctx, W, H, '#ece2cf')

  // rótulo de datos que corre arriba
  const delta = d.totals.tracks - d.totals.prev
  const facts = [
    `${P} ${d.range}`,
    `${d.totals.tracks} TRACKS`,
    `${d.totals.artists} ARTISTS`,
    `${d.totals.labels} LABELS`,
    d.played[0] ? `MOST PLAYED: ${d.played[0].title.toUpperCase()}` : '',
    d.voted[0] ? `MOST VOTED: ${d.voted[0].title.toUpperCase()}` : '',
    d.artists[0] ? `TOP RELEASER: ${d.artists[0].name.toUpperCase()}` : '',
    d.bpm ? `AVG ${Math.round(d.bpm)} BPM` : '',
    d.debutTotal ? `${d.debutTotal} NEW TO THE CATALOGUE` : '',
    '',
  ].filter((f, i, a) => f || i === a.length - 1).join(' · ')
  ctx.fillStyle = YELLOW
  ctx.fillRect(0, 0, W, 70)
  ctx.fillStyle = INK
  ctx.font = MONO(24)
  ctx.textBaseline = 'middle'
  const fw = spaced(ctx, facts, -1e5, -1000, 4) + 4
  let fx = -((t * 160) % fw)
  while (fx < W) {
    spaced(ctx, facts, fx, 37, 4)
    fx += fw
  }
  hazard(ctx, 70, 26, W)
  if (V) hazard(ctx, H - 30, 30, W)

  const scenes = fnScenes(d)
  const found = scenes.findIndex((s) => t >= s.a && t < s.b)
  const si = found === -1 ? scenes.length - 1 : found
  const sc = scenes[si]
  const lt = t - sc.a
  const dur = sc.b - sc.a
  const last = si === scenes.length - 1
  // Reloj del contenido: entra más despacio que el titular para que dé tiempo a leerlo.
  const ct = lt / FN_PACE

  ctx.save()
  if (!last) {
    const ex = ease(ph(lt, dur - 0.32, 0.32))
    ctx.translate(-W * 0.35 * ex, 0)
    ctx.globalAlpha = 1 - ex
  }
  fnNote(ctx, L, lt, fnNoteText(sc.k, d, P))

  if (sc.k === 'intro') {
    const sub = P === 'WEEK'
      ? `${d.totals.tracks} TRACKS ON THE WAY`
      : `${d.totals.tracks} NEW TRACKS · ${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)} VS PREVIOUS`
    fnHeader(ctx, L, lt, P === 'WEEK' ? 'BREAKBEAT NEXT WEEK' : `BREAKBEAT ${P}`, d.range.replace(' — ', ' —\n'), sub, RED)
    const gap = 22
    const cw = (S.w - gap) / 2
    const ch = V ? 180 : 220
    const stats: [string, number, string][] = [
      ['TRACKS', d.totals.tracks, RED],
      ['ARTISTS', d.totals.artists, INK],
      ['LABELS', d.totals.labels, UV],
      ['RELEASES', d.totals.releases, INK],
    ]
    stats.forEach(([label, val, col], i) => {
      const x = S.x + (i % 2) * (cw + gap)
      const y = S.y + Math.floor(i / 2) * (ch + gap)
      const at = 0.3 + i * 0.18
      pop(ctx, ph(ct, at, 0.45), x + cw / 2, y + ch / 2, () => {
        box(ctx, x, y, cw, ch, i === 0 ? YELLOW : '#fff', INK, 10, 5)
        ctx.fillStyle = col
        ctx.font = HEAD(ch * 0.5)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(String(Math.round(val * ease(ph(ct, at, 1.1)))), x + 28, y + ch * 0.62)
        ctx.fillStyle = INK
        ctx.font = MONO(ch * 0.11)
        spaced(ctx, label, x + 30, y + ch * 0.84, 5)
      }, (hash(i, 5) - 0.5) * 0.4)
    })
    const ry = S.y + ch * 2 + gap + 44
    const cs = V ? 120 : 170
    slide(ctx, ph(ct, 1.2, 0.5), 0, 80, () => {
      fnCoverRow(ctx, d.covers, S.x, ry, S.w, cs, 70, t)
      fnCoverRow(ctx, [...d.covers].reverse(), S.x, ry + cs + 22, S.w, cs, -70, t)
    })
  } else if (sc.k === 'played' || sc.k === 'voted') {
    const rows = sc.k === 'played' ? d.played : d.voted
    const r0 = rows[0]
    const unit = sc.k === 'played' ? 'PLAYS' : 'VOTES'
    fnHeader(
      ctx, L, lt,
      sc.k === 'played' ? 'MOST PLAYED ON OPTIMAL BREAKS' : 'MOST VOTED BY THE COMMUNITY',
      `${r0.artists.split(',')[0]} ${sc.k === 'played' ? 'LEADS' : 'ON TOP'}`,
      `«${r0.title}» · ${r0.value} ${unit}`,
      sc.k === 'played' ? RED : UV,
    )
    fnRanking(ctx, S, rows, ct, t, unit, sc.k === 'played' ? RED : UV)
  } else if (sc.k === 'artists') {
    const a0 = d.artists[0]
    fnHeader(ctx, L, lt, 'WHO RELEASED THE MOST', `${a0.name} LEADS`, `${a0.tracks} TRACKS IN ${a0.releases} RELEASE${a0.releases === 1 ? '' : 'S'}`, INK)
    fnBars(ctx, S, d.artists.map((a) => ({ name: a.name, value: a.tracks, note: `${a.tracks} TRACKS · ${a.releases} REL.` })), ct, t)
  } else if (sc.k === 'stars') {
    const s0 = d.stars[0]
    fnHeader(ctx, L, lt, 'TOP 100 STARS · NEW MUSIC', `${d.stars.length} TOP 100 STARS DROPPED`, `#${s0.rank} ${s0.name.toUpperCase()} WITH «${s0.track}»`, ACID)
    const cols = 3
    const gap = 20
    const extra = V ? 130 : 110
    // Dos filas siempre dentro de S (en vertical S deja sitio al recuadro de abajo).
    const cw = Math.min((S.w - gap * (cols - 1)) / cols, (S.h - gap - extra * 2) / 2)
    const cellH = cw + extra
    const x0 = S.x + (S.w - (cw * cols + gap * (cols - 1))) / 2
    d.stars.slice(0, 6).forEach((s, i) => {
      const x = x0 + (i % cols) * (cw + gap)
      const y = S.y + Math.floor(i / cols) * (cellH + gap)
      pop(ctx, ph(ct, 0.3 + i * 0.3, 0.45), x + cw / 2, y + cw / 2, () => {
        box(ctx, x, y, cw, cellH, '#fff', INK, 8, 4)
        ctx.save()
        ctx.beginPath()
        ctx.rect(x + 4, y + 4, cw - 8, cw - 8)
        ctx.clip()
        const z = 1 + 0.06 * ph(ct, 0.3 + i * 0.3, 3)
        ctx.translate(x + cw / 2, y + cw / 2)
        ctx.scale(z, z)
        if (s.img) ctx.drawImage(s.img, -cw / 2, -cw / 2, cw, cw)
        else {
          ctx.fillStyle = INK
          ctx.fillRect(-cw / 2, -cw / 2, cw, cw)
        }
        ctx.restore()
        ctx.fillStyle = RED
        ctx.fillRect(x + 12, y + 12, 84, 46)
        ctx.lineWidth = 3
        ctx.strokeStyle = INK
        ctx.strokeRect(x + 12, y + 12, 84, 46)
        ctx.fillStyle = '#fff'
        ctx.font = HEAD(26)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`#${s.rank}`, x + 54, y + 36)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        ctx.fillStyle = INK
        ctx.fillText(fit(ctx, s.name.toUpperCase(), HEAD, cw - 28, V ? 28 : 24, 13), x + 14, y + cw + (V ? 48 : 42))
        ctx.fillStyle = RED
        ctx.fillText(fit(ctx, `▶ ${s.track}`, (z2) => MONO(z2), cw - 28, V ? 24 : 21, 12), x + 14, y + cw + (V ? 92 : 80))
      }, (hash(i, 9) - 0.5) * 0.5)
    })
  } else if (sc.k === 'labels') {
    const l0 = d.labels[0]
    fnHeader(ctx, L, lt, `LABELS OF THE ${P}`, l0.name, `TOP LABEL · ${l0.tracks} TRACKS`, UV)
    fnBars(ctx, S, d.labels.map((l) => ({ name: l.name, value: l.tracks, note: `${l.tracks} TRACKS` })), ct, t)
  } else if (sc.k === 'sound') {
    const top = [...d.bands].sort((a, b) => b.count - a.count)[0]
    fnHeader(ctx, L, lt, 'SOUND CHECK', `${top.band} BPM RULES`, [d.key ? `${d.key.toUpperCase()} IS THE TOP KEY` : '', d.prevBpm ? `PREVIOUS AVG ${Math.round(d.prevBpm)} BPM` : ''].filter(Boolean).join(' · '), RED)
    const bh = S.h * 0.36
    pop(ctx, ph(ct, 0.3, 0.5), S.x + S.w / 2, S.y + bh / 2, () => {
      box(ctx, S.x, S.y, S.w, bh, YELLOW, INK, 12, 5)
      ctx.fillStyle = INK
      ctx.font = HEAD(bh * 0.55)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      const n = Math.round((d.bpm || 0) * ease(ph(ct, 0.3, 1)))
      ctx.fillText(String(n), S.x + 36, S.y + bh * 0.7)
      ctx.font = MONO(bh * 0.1)
      spaced(ctx, 'AVERAGE BPM', S.x + 40, S.y + bh * 0.88, 5)
      eq(ctx, S.x + S.w - 300, S.y + 40, 260, bh - 80, 10, t)
    })
    const hy = S.y + bh + 50
    const hh = S.h - bh - 50
    const bands = d.bands
    const max = Math.max(1, ...bands.map((b) => b.count))
    const bw = S.w / bands.length
    slide(ctx, ph(ct, 0.6, 0.4), 0, 60, () => box(ctx, S.x, hy, S.w, hh, '#fff', INK, 10, 4))
    bands.forEach((b, i) => {
      const g = ease(ph(ct, 0.8 + i * 0.08, 0.6))
      const h = (hh - 110) * (b.count / max) * g
      const x = S.x + i * bw + 8
      const isTop = b.band === top.band
      ctx.fillStyle = isTop ? RED : INK
      ctx.fillRect(x, hy + hh - 60 - h, bw - 16, h)
      if (g > 0.5) {
        ctx.fillStyle = INK
        ctx.font = MONO(V ? 18 : 16)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(String(b.count), x + (bw - 16) / 2, hy + hh - 68 - h)
        ctx.font = MONO(V ? 14 : 13, 400)
        ctx.fillText(b.band.split('–')[0], x + (bw - 16) / 2, hy + hh - 30)
      }
    })
  } else {
    fnHeader(ctx, L, lt, `OUT THIS ${P}`, `${d.totals.releases} RELEASES`, `${d.totals.tracks} TRACKS · ${d.totals.artists} ARTISTS`, ACID)
    const cols = 4
    const gap = 14
    // Tres filas + botón dentro de S (en vertical S deja sitio al recuadro de abajo).
    const cs = Math.min((S.w - gap * (cols - 1)) / cols, (S.h - 150 - gap * 2) / 3)
    const x0 = S.x + (S.w - (cs * cols + gap * (cols - 1))) / 2
    d.covers.filter(Boolean).slice(0, 12).forEach((im, i) => {
      const x = x0 + (i % cols) * (cs + gap)
      const y = S.y + Math.floor(i / cols) * (cs + gap)
      pop(ctx, ph(ct, 0.2 + i * 0.1, 0.4), x + cs / 2, y + cs / 2, () => {
        ctx.save()
        const s = 1 + 0.03 * beatPulse(t + i * 0.1)
        ctx.translate(x + cs / 2, y + cs / 2)
        ctx.scale(s, s)
        ctx.translate(-(x + cs / 2), -(y + cs / 2))
        cover(ctx, im, x, y, cs, 3)
        ctx.restore()
      }, (hash(i, 4) - 0.5) * 0.7)
    })
    const by = S.y + 3 * (cs + gap) + 30
    pop(ctx, ph(ct, 1.6, 0.5), S.x + S.w / 2, by + 60, () => {
      const s = 1 + 0.05 * beatPulse(t)
      ctx.save()
      ctx.translate(S.x + S.w / 2, by + 60)
      ctx.scale(s, s)
      ctx.translate(-(S.x + S.w / 2), -(by + 60))
      box(ctx, S.x, by, S.w, 120, RED, INK, 12, 5)
      ctx.fillStyle = '#fff'
      ctx.font = HEAD(V ? 40 : 34)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(V ? 'PLAY THEM ALL · LINK IN BIO' : 'PLAY THEM ALL · LINK IN POST', S.x + S.w / 2, by + 62)
      ctx.restore()
    })
  }
  ctx.restore()

  // barrido rojo entre escenas
  for (const s of scenes.slice(0, -1)) {
    const p = (t - (s.b - 0.3)) / 0.6
    if (p <= 0 || p >= 1) continue
    const x = -W * 0.6 + W * 2.2 * ease(p)
    ctx.fillStyle = RED
    ctx.beginPath()
    ctx.moveTo(x, 96)
    ctx.lineTo(x + W * 0.45, 96)
    ctx.lineTo(x + W * 0.25, H)
    ctx.lineTo(x - W * 0.2, H)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = INK
    ctx.fillRect(x + W * 0.45 - 14, 96, 14, 10)
  }

  // progreso por escenas + marca
  const F = L.foot
  const sw = (F.w - 8 * (scenes.length - 1)) / scenes.length
  scenes.forEach((s, i) => {
    const x = F.x + i * (sw + 8)
    ctx.fillStyle = PAPER2
    ctx.fillRect(x, F.y, sw, F.h)
    ctx.fillStyle = i < si ? INK : RED
    ctx.fillRect(x, F.y, sw * (i < si ? 1 : i === si ? clamp((t - s.a) / (s.b - s.a)) : 0), F.h)
    ctx.lineWidth = 2
    ctx.strokeStyle = INK
    ctx.strokeRect(x, F.y, sw, F.h)
  })
  const logo = V ? 46 : 38
  if (!d.playing) {
    obHeader(ctx, F.x, F.y + (V ? 110 : 80), logo)
    ctx.font = MONO(V ? 22 : 19)
    ctx.fillStyle = MUTED
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    spaced(ctx, `THE BREAKBEAT ${P}`, F.x, F.y + (V ? 156 : 116), 4)
    return
  }
  // Con audio: reproductor a la izquierda y la marca, más pequeña, a la derecha.
  const small = V ? 32 : 26
  ctx.font = HEAD(small)
  const logoW = ctx.measureText('OPTIMAL ').width + 3 + ctx.measureText('BREAKS').width
  const tag = `THE BREAKBEAT ${P}`
  ctx.font = MONO(V ? 20 : 16)
  const tagW = [...tag].reduce((a, c) => a + ctx.measureText(c).width, 0) + 3 * (tag.length - 1)
  const lx = F.x + F.w - logoW
  const blockX = F.x + F.w - Math.max(logoW, tagW)
  const py = F.y + F.h + (V ? 26 : 18)
  const pH = V ? 128 : 112
  obHeader(ctx, lx, py + pH * 0.5, small)
  ctx.font = MONO(V ? 20 : 16)
  ctx.fillStyle = MUTED
  ctx.textBaseline = 'alphabetic'
  spaced(ctx, tag, F.x + F.w, py + pH * 0.5 + (V ? 38 : 30), 3, 'right')
  fnPlayer(ctx, F.x, py, Math.min(V ? 640 : 470, blockX - F.x - 28), pH, d.playing, t, V)
}

/** Reproductor del pie: carátula, «SUENA · NOW PLAYING», tema, ecualizador con el audio real y progreso. */
function fnPlayer(ctx: C, x: number, y: number, w: number, h: number, p: NonNullable<FortnightAnim['playing']>, t: number, V: boolean) {
  ctx.save()
  ctx.globalAlpha = clamp(t / 0.6)
  box(ctx, x, y, w, h, INK, RED, 6, 3)
  const pad = 12
  const s = h - pad * 2
  cover(ctx, p.img, x + pad, y + pad, s, 2)
  // Ecualizador: 5 barras con el volumen real del fragmento.
  const bars = 5
  const bw = V ? 9 : 8
  const gap = V ? 6 : 5
  const eqW = bars * bw + (bars - 1) * gap
  const ex = x + w - pad - eqW
  const eh = s * 0.62
  const ey = y + pad + 8 + eh
  const f = Math.floor(t * 30)
  ctx.fillStyle = YELLOW
  for (let i = 0; i < bars; i++) {
    const v = p.env ? p.env[Math.max(0, Math.min(p.env.length - 1, f - i * 2))] : 0.5
    const wob = 0.55 + 0.45 * Math.abs(Math.sin(i * 1.7 + t * 9))
    const bh = Math.max(4, eh * Math.min(1, v * wob * 1.15))
    ctx.fillRect(ex + i * (bw + gap), ey - bh, bw, bh)
  }
  // Textos
  const tx = x + pad + s + 16
  const tw = ex - 14 - tx
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = RED
  ctx.beginPath()
  const ty = y + pad + (V ? 18 : 15)
  const tri = V ? 13 : 11
  ctx.moveTo(tx, ty - tri)
  ctx.lineTo(tx + tri * 0.9, ty - tri / 2)
  ctx.lineTo(tx, ty)
  ctx.closePath()
  ctx.fill()
  ctx.font = MONO(V ? 17 : 15)
  ctx.fillStyle = YELLOW
  spaced(ctx, p.full ? 'FULL TRACK · FREE' : 'SUENA · NOW PLAYING', tx + tri + 8, ty, 3)
  ctx.fillStyle = '#fff'
  ctx.fillText(fit(ctx, p.title.toUpperCase(), HEAD, tw, V ? 28 : 23, 14), tx, ty + (V ? 38 : 32))
  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillText(fit(ctx, p.artists, (z) => MONO(z), tw, V ? 21 : 18, 12), tx, ty + (V ? 66 : 56))
  // Progreso del vídeo
  const by = y + h - pad - 6
  const bwid = x + w - pad - tx
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fillRect(tx, by, bwid, 6)
  ctx.fillStyle = RED
  ctx.fillRect(tx, by, bwid * clamp(t / FORTNIGHT_DUR), 6)
  ctx.restore()
}

// ===================== ÁLBUM (artículo de blog con tracklist) =====================
// El mismo molde que la quincena de /topreleases: cinta, escenas, recuadro
// «LO QUE VES» y, si hay preview, reproductor abajo. El contenido es el disco:
// portada, orden de Beatport con BPM y muro de carátulas.
export type AlbumTrackAnim = { title: string; artists: string; bpm: number | null; img: Img | null }
export type AlbumAnim = {
  title: string
  artist: string
  label: string
  tracks: AlbumTrackAnim[]
  playing?: FortnightAnim['playing']
  /** No es un disco: los textos dicen «playlist», no «album». */
  playlist?: boolean
}

type AlbumScene = { k: 'intro' | 'list' | 'outro'; a: number; b: number; from: number }

function albumScenes(n: number): AlbumScene[] {
  const chunks = Math.max(1, Math.ceil(Math.max(n, 1) / 5))
  const weights: AlbumScene['k'][] = ['intro', ...Array.from({ length: chunks }, () => 'list' as const), 'outro']
  const wOf = (k: AlbumScene['k']) => (k === 'intro' ? 3.2 : k === 'outro' ? 3.4 : 4)
  const scale = FORTNIGHT_DUR / weights.reduce((s, k) => s + wOf(k), 0)
  let a = 0
  let list = 0
  return weights.map((k) => {
    const sc: AlbumScene = { k, a, b: a + wOf(k) * scale, from: k === 'list' ? list * 5 : 0 }
    if (k === 'list') list += 1
    a = sc.b
    return sc
  })
}

function albumNote(k: AlbumScene['k'], playlist: boolean): { es: string; en: string } {
  if (k === 'intro') {
    return playlist
      ? { es: 'Los temas del artículo y cuántos son.', en: 'The tracks in the article and how many.' }
      : { es: 'La portada del álbum y cuántos cortes trae.', en: 'The album cover and how many cuts it holds.' }
  }
  if (k === 'outro') {
    return {
      es: 'Todas las carátulas. El artículo está en el enlace.',
      en: 'Every cover. The article is in the link.',
    }
  }
  return playlist
    ? { es: 'Los temas en el orden del artículo, con su BPM.', en: 'The tracks in article order, with their BPM.' }
    : { es: 'El orden del álbum en Beatport, con el BPM de cada corte.', en: 'The Beatport running order, with each cut’s BPM.' }
}

/** Adhesivo sobre el reproductor: el tema que suena está entero y gratis en la web. */
function fullTrackSticker(ctx: C, x: number, y: number, maxW: number, t: number, V: boolean) {
  const p = clamp((t - 0.4) / 0.35)
  if (p <= 0) return
  const text = 'FULL TRACK · FREE ON OUR SITE'
  let size = V ? 26 : 22
  ctx.font = HEAD(size)
  while (size > 14 && ctx.measureText(text).width > maxW - 40) {
    size -= 1
    ctx.font = HEAD(size)
  }
  const w = ctx.measureText(text).width + 40
  const h = size + 24
  const s = (1 + 0.5 * (1 - ease(p))) * (1 + 0.03 * beatPulse(t))
  ctx.save()
  ctx.globalAlpha = Math.min(1, p * 1.5)
  ctx.translate(x + w / 2, y)
  ctx.rotate(-0.035)
  ctx.scale(s, s)
  box(ctx, -w / 2, -h / 2, w, h, YELLOW, INK, 6, 4)
  ctx.fillStyle = RED
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, 2)
  ctx.restore()
}

export function animAlbum(ctx: C, W: number, H: number, d: AlbumAnim, t: number) {
  const V = H > W
  const L: FnLayout = V
    ? {
        V, hx: 70, kY: 180, hY: 340, hW: 940,
        S: { x: 70, y: 590, w: 940, h: 720 },
        note: { x: 70, y: 1336, w: 940, h: 322 },
        foot: { x: 70, y: 1682, w: 940, h: 18 },
      }
    : {
        V, hx: 90, kY: 160, hY: 310, hW: 760,
        S: { x: 940, y: 130, w: 890, h: 850 },
        note: { x: 90, y: 556, w: 760, h: 304 },
        foot: { x: 90, y: 880, w: 760, h: 16 },
      }
  const S = L.S
  const tracks = d.tracks
  const bpms = tracks.map((tr) => tr.bpm).filter((n): n is number => typeof n === 'number' && n > 0)
  const lo = bpms.length ? Math.min(...bpms) : 0
  const hi = bpms.length ? Math.max(...bpms) : 0
  const kind = d.playlist ? 'PLAYLIST' : 'ALBUM'
  paper(ctx, W, H, '#ece2cf')

  const facts = [
    kind,
    d.playing?.full ? 'FULL TRACK · FREE ON OUR SITE' : '',
    d.artist.toUpperCase(),
    d.label.toUpperCase(),
    `${tracks.length} TRACKS`,
    lo ? (lo === hi ? `${lo} BPM` : `${lo}–${hi} BPM`) : '',
    d.title.toUpperCase(),
    '',
  ].filter((f, i, a) => f || i === a.length - 1).join(' · ')
  ctx.fillStyle = YELLOW
  ctx.fillRect(0, 0, W, 70)
  ctx.fillStyle = INK
  ctx.font = MONO(24)
  ctx.textBaseline = 'middle'
  const fw = spaced(ctx, facts, -1e5, -1000, 4) + 4
  let fx = -((t * 160) % fw)
  while (fx < W) {
    spaced(ctx, facts, fx, 37, 4)
    fx += fw
  }
  hazard(ctx, 70, 26, W)
  if (V) hazard(ctx, H - 30, 30, W)

  const scenes = albumScenes(tracks.length)
  const found = scenes.findIndex((s) => t >= s.a && t < s.b)
  const si = found === -1 ? scenes.length - 1 : found
  const sc = scenes[si]
  const lt = t - sc.a
  const dur = sc.b - sc.a
  const last = si === scenes.length - 1
  const ct = lt / FN_PACE
  const covers = tracks.map((tr) => tr.img)

  ctx.save()
  if (!last) {
    const ex = ease(ph(lt, dur - 0.32, 0.32))
    ctx.translate(-W * 0.35 * ex, 0)
    ctx.globalAlpha = 1 - ex
  }
  fnNote(ctx, L, lt, albumNote(sc.k, !!d.playlist))

  if (sc.k === 'intro') {
    const head = (d.artist || d.title).toUpperCase()
    const sub = [d.label ? `ON ${d.label.toUpperCase()}` : '', `${tracks.length} TRACKS`].filter(Boolean).join(' · ')
    fnHeader(ctx, L, lt, kind, head, sub, RED)
    const gap = 22
    const cw = (S.w - gap) / 2
    const ch = V ? 180 : 220
    const stats: [string, string, string][] = [
      [String(tracks.length), 'TRACKS', RED],
      [lo ? (lo === hi ? String(lo) : `${lo}–${hi}`) : '—', 'BPM', INK],
    ]
    stats.forEach(([val, label, col], i) => {
      const x = S.x + i * (cw + gap)
      const y = S.y
      pop(ctx, ph(ct, 0.3 + i * 0.18, 0.45), x + cw / 2, y + ch / 2, () => {
        box(ctx, x, y, cw, ch, i === 0 ? YELLOW : '#fff', INK, 10, 5)
        ctx.fillStyle = col
        ctx.font = HEAD(ch * (val.length > 5 ? 0.32 : 0.46))
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(val, x + 28, y + ch * 0.58)
        ctx.fillStyle = INK
        ctx.font = MONO(ch * 0.11)
        spaced(ctx, label, x + 30, y + ch * 0.84, 5)
      }, (hash(i, 5) - 0.5) * 0.4)
    })
    const ry = S.y + ch + 44
    const cs = V ? 120 : 170
    slide(ctx, ph(ct, 1.1, 0.5), 0, 80, () => {
      fnCoverRow(ctx, covers, S.x, ry, S.w, cs, 70, t)
      fnCoverRow(ctx, [...covers].reverse(), S.x, ry + cs + 22, S.w, cs, -70, t)
    })
  } else if (sc.k === 'list') {
    const slice = tracks.slice(sc.from, sc.from + 5)
    const rows = slice.map((tr) => ({
      title: tr.title,
      artists: tr.artists,
      value: tr.bpm && tr.bpm > 0 ? tr.bpm : 0,
      img: tr.img,
    }))
    const to = sc.from + slice.length
    fnHeader(
      ctx, L, lt,
      d.playlist ? 'THE PLAYLIST' : 'ALBUM ORDER',
      `CUTS ${sc.from + 1}–${to}`,
      slice[0] ? `«${slice[0].title}»` : `${tracks.length} TRACKS`,
      RED,
    )
    fnRanking(ctx, S, rows, ct, t, 'BPM', RED, sc.from + 1)
  } else {
    fnHeader(ctx, L, lt, 'READ THE ARTICLE', `${tracks.length} TRACKS`, d.label ? d.label.toUpperCase() : 'OPTIMAL BREAKS', ACID)
    const cols = 4
    const gap = 14
    const cs = Math.min((S.w - gap * (cols - 1)) / cols, (S.h - 150 - gap * 2) / 3)
    const x0 = S.x + (S.w - (cs * cols + gap * (cols - 1))) / 2
    covers.filter(Boolean).slice(0, 12).forEach((im, i) => {
      const x = x0 + (i % cols) * (cs + gap)
      const y = S.y + Math.floor(i / cols) * (cs + gap)
      pop(ctx, ph(ct, 0.2 + i * 0.1, 0.4), x + cs / 2, y + cs / 2, () => {
        ctx.save()
        const s = 1 + 0.03 * beatPulse(t + i * 0.1)
        ctx.translate(x + cs / 2, y + cs / 2)
        ctx.scale(s, s)
        ctx.translate(-(x + cs / 2), -(y + cs / 2))
        cover(ctx, im, x, y, cs, 3)
        ctx.restore()
      }, (hash(i, 4) - 0.5) * 0.7)
    })
    const by = S.y + 3 * (cs + gap) + 30
    pop(ctx, ph(ct, 1.6, 0.5), S.x + S.w / 2, by + 60, () => {
      const s = 1 + 0.05 * beatPulse(t)
      ctx.save()
      ctx.translate(S.x + S.w / 2, by + 60)
      ctx.scale(s, s)
      ctx.translate(-(S.x + S.w / 2), -(by + 60))
      box(ctx, S.x, by, S.w, 120, RED, INK, 12, 5)
      ctx.fillStyle = '#fff'
      ctx.font = HEAD(V ? 36 : 32)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(V ? 'READ IT · LINK IN BIO' : 'READ IT · LINK IN POST', S.x + S.w / 2, by + 62)
      ctx.restore()
    })
  }
  ctx.restore()

  for (const s of scenes.slice(0, -1)) {
    const p = (t - (s.b - 0.3)) / 0.6
    if (p <= 0 || p >= 1) continue
    const x = -W * 0.6 + W * 2.2 * ease(p)
    ctx.fillStyle = RED
    ctx.beginPath()
    ctx.moveTo(x, 96)
    ctx.lineTo(x + W * 0.45, 96)
    ctx.lineTo(x + W * 0.25, H)
    ctx.lineTo(x - W * 0.2, H)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = INK
    ctx.fillRect(x + W * 0.45 - 14, 96, 14, 10)
  }

  const F = L.foot
  const sw = (F.w - 8 * (scenes.length - 1)) / scenes.length
  scenes.forEach((s, i) => {
    const x = F.x + i * (sw + 8)
    ctx.fillStyle = PAPER2
    ctx.fillRect(x, F.y, sw, F.h)
    ctx.fillStyle = i < si ? INK : RED
    ctx.fillRect(x, F.y, sw * (i < si ? 1 : i === si ? clamp((t - s.a) / (s.b - s.a)) : 0), F.h)
    ctx.lineWidth = 2
    ctx.strokeStyle = INK
    ctx.strokeRect(x, F.y, sw, F.h)
  })
  const logo = V ? 46 : 38
  if (!d.playing) {
    obHeader(ctx, F.x, F.y + (V ? 110 : 80), logo)
    ctx.font = MONO(V ? 22 : 19)
    ctx.fillStyle = MUTED
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    spaced(ctx, d.playlist ? 'BREAKBEAT ON OUR SITE' : 'THE BREAKBEAT ALBUM', F.x, F.y + (V ? 156 : 116), 4)
    return
  }
  const small = V ? 32 : 26
  ctx.font = HEAD(small)
  const logoW = ctx.measureText('OPTIMAL ').width + 3 + ctx.measureText('BREAKS').width
  const tag = d.playlist ? 'BREAKBEAT ON OUR SITE' : 'THE BREAKBEAT ALBUM'
  ctx.font = MONO(V ? 20 : 16)
  const tagW = [...tag].reduce((a, c) => a + ctx.measureText(c).width, 0) + 3 * (tag.length - 1)
  const lx = F.x + F.w - logoW
  const blockX = F.x + F.w - Math.max(logoW, tagW)
  const py = F.y + F.h + (V ? 26 : 18)
  const pH = V ? 128 : 112
  obHeader(ctx, lx, py + pH * 0.5, small)
  ctx.font = MONO(V ? 20 : 16)
  ctx.fillStyle = MUTED
  ctx.textBaseline = 'alphabetic'
  spaced(ctx, tag, F.x + F.w, py + pH * 0.5 + (V ? 38 : 30), 3, 'right')
  const pW = Math.min(V ? 640 : 470, blockX - F.x - 28)
  fnPlayer(ctx, F.x, py, pW, pH, d.playing, t, V)
  if (d.playing.full) fullTrackSticker(ctx, F.x + 20, py - 16, pW, t, V)
}

// ===================== REGALO (Woter — Gone Gone Gone) =====================
// Pieza propia, no el molde de álbum ni el banner de exclusiva. El audio es
// el tema cedido. El vídeo dice que se oye entero, que se descarga, qué hace
// falta para bajarlo, y enseña el resto de lo más guardado.
export const GIFT_DUR = 46

export type GiftSideAnim = { title: string; artists: string; img: Img | null }
export type GiftAnim = {
  es: boolean
  artist: string
  giftTitle: string
  giftImg: Img | null
  others: GiftSideAnim[]
  playing: { title: string; artists: string; img: Img | null; env: Float32Array } | null
}

type GiftSceneKey = 'hook' | 'full' | 'deal' | 'also' | 'close'

function giftScenes(): { k: GiftSceneKey; a: number; b: number }[] {
  const weights: [GiftSceneKey, number][] = [
    ['hook', 8],
    ['full', 9],
    ['deal', 12],
    ['also', 10],
    ['close', 7],
  ]
  let a = 0
  return weights.map(([k, w]) => {
    const sc = { k, a, b: a + w }
    a = sc.b
    return sc
  })
}

/** Carátula cuadrada, recortada por el centro. El desplazamiento de antes la dejaba corrida. */
function giftCover(ctx: C, img: Img | null, x: number, y: number, s: number) {
  ctx.save()
  ctx.fillStyle = INK
  ctx.fillRect(x + 8, y + 8, s, s)
  ctx.fillStyle = '#111'
  ctx.fillRect(x, y, s, s)
  if (img) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, s, s)
    ctx.clip()
    const iw = (img as HTMLImageElement).naturalWidth || img.width || s
    const ih = (img as HTMLImageElement).naturalHeight || img.height || s
    const sc = Math.max(s / iw, s / ih)
    const dw = iw * sc
    const dh = ih * sc
    ctx.drawImage(img, x + (s - dw) / 2, y + (s - dh) / 2, dw, dh)
    ctx.restore()
  }
  ctx.lineWidth = 6
  ctx.strokeStyle = INK
  ctx.strokeRect(x + 3, y + 3, s - 6, s - 6)
  ctx.restore()
}

export function animGift(ctx: C, W: number, H: number, d: GiftAnim, t: number) {
  const V = H > W
  const es = d.es
  const copy = es
    ? {
        kicker: 'REGALO DE ' + d.artist.toUpperCase(),
        full: 'TEMA ENTERO',
        hear: 'SE OYE DE PRINCIPIO A FIN',
        down: 'DESCARGA GRATIS EN LA WEB',
        how: 'PARA BAJARLO',
        s1: 'CUENTA EN LA WEB',
        s2: 'SIGUE A @optimal.breaks',
        s3: 'SIGUE A @woter_dj',
        shots: 'DOS CAPTURAS DE «SIGUIENDO»',
        also: 'Y ESTO TAMBIÉN ES SUYO',
        saved: 'LO MÁS GUARDADO',
        cta: V ? 'ENLACE EN LA BIO' : 'ENLACE EN EL POST',
        free: 'GRATIS',
      }
    : {
        kicker: 'A GIFT FROM ' + d.artist.toUpperCase(),
        full: 'FULL TRACK',
        hear: 'HEAR IT START TO FINISH',
        down: 'FREE DOWNLOAD ON OUR SITE',
        how: 'TO GET THE FILE',
        s1: 'AN ACCOUNT ON THE SITE',
        s2: 'FOLLOW @optimal.breaks',
        s3: 'FOLLOW @woter_dj',
        shots: 'TWO SHOTS OF «FOLLOWING»',
        also: 'AND THIS IS HIS TOO',
        saved: 'MOST SAVED',
        cta: V ? 'LINK IN BIO' : 'LINK IN THE POST',
        free: 'FREE',
      }
  const scenes = giftScenes()
  const found = scenes.findIndex((s) => t >= s.a && t < s.b)
  const si = found === -1 ? scenes.length - 1 : found
  const sc = scenes[si]
  const lt = t - sc.a
  const dock = d.playing ? (V ? 156 : 112) : 0
  const band = {
    x: V ? 72 : 80,
    y: V ? 108 : 84,
    w: W - (V ? 144 : 160),
    h: H - (V ? 108 : 84) - dock - 28,
  }
  const midX = W / 2

  const centerLines = (text: string, size: number, maxW: number, maxLines: number) => {
    ctx.font = HEAD(size)
    let s = size
    let lines = wrap(ctx, text, maxW)
    while (lines.length > maxLines && s > 22) {
      s -= 2
      ctx.font = HEAD(s)
      lines = wrap(ctx, text, maxW)
    }
    return { lines: lines.slice(0, maxLines), size: s }
  }
  const drawCentered = (lines: string[], size: number, cx: number, y: number, lh: number, color: string) => {
    ctx.font = HEAD(size)
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    lines.forEach((ln, i) => ctx.fillText(ln, cx, y + i * lh))
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  if (sc.k === 'full') {
    ctx.fillStyle = YELLOW
    ctx.fillRect(0, 0, W, H)
  } else if (sc.k === 'close') {
    ctx.fillStyle = RED
    ctx.fillRect(0, 0, W, H)
  } else if (sc.k === 'deal') {
    paper(ctx, W, H, '#efe4cf')
  } else {
    ctx.fillStyle = INK
    ctx.fillRect(0, 0, W, H)
  }

  const barH = V ? 72 : 58
  ctx.fillStyle = sc.k === 'full' ? INK : YELLOW
  ctx.fillRect(0, 0, W, barH)
  if (sc.k !== 'full') hazard(ctx, barH, 16, W)
  ctx.fillStyle = sc.k === 'full' ? YELLOW : INK
  ctx.font = MONO(V ? 20 : 18)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('OPTIMAL BREAKS   ·   REGALO', midX, barH / 2 - (sc.k === 'full' ? 0 : 6))

  if (sc.k === 'hook' || sc.k === 'full' || sc.k === 'close') {
    const title = centerLines(d.giftTitle.toUpperCase(), V ? 46 : 36, V ? band.w : band.w * 0.46, 3)
    const titleH = title.lines.length * (title.size + 10)
    if (V) {
      const sleeve = Math.min(sc.k === 'full' ? 700 : 620, band.h - titleH - (sc.k === 'close' ? 200 : 160))
      const block = sleeve + 28 + (sc.k === 'hook' ? 70 : 0) + titleH + (sc.k === 'full' ? 150 : sc.k === 'close' ? 120 : 0)
      let y = band.y + Math.max(0, (band.h - block) / 2)
      if (sc.k === 'hook') {
        ctx.font = MONO(26)
        ctx.fillStyle = YELLOW
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(copy.kicker, midX, y + 16)
        y += 56
      }
      const sx = midX - sleeve / 2
      const shown = ph(lt, 0.15, 0.45)
      if (shown > 0) {
        ctx.save()
        ctx.globalAlpha = Math.min(1, shown * 2)
        giftCover(ctx, d.giftImg, sx, y, sleeve)
        if (sc.k === 'hook') {
          ctx.font = HEAD(26)
          const bw = ctx.measureText(copy.free).width + 36
          box(ctx, sx + sleeve - bw - 16, y + 16, bw, 52, RED, INK, 6, 4)
          ctx.fillStyle = '#fff'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.font = HEAD(24)
          ctx.fillText(copy.free, sx + sleeve - bw / 2 - 16, y + 42)
        }
        ctx.restore()
      }
      y += sleeve + 36
      const color = sc.k === 'full' ? INK : '#fff'
      drawCentered(title.lines, title.size, midX, y + title.size / 2, title.size + 10, color)
      y += titleH + 16
      if (sc.k === 'full') {
        ctx.font = MONO(24)
        ctx.fillStyle = INK
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(copy.hear, midX, y + 8)
        y += 36
        ctx.font = HEAD(28)
        const bw = Math.min(band.w, ctx.measureText(copy.down).width + 48)
        box(ctx, midX - bw / 2, y, bw, 72, RED, INK, 6, 4)
        ctx.fillStyle = '#fff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = HEAD(26)
        ctx.fillText(copy.down, midX, y + 36)
      }
      if (sc.k === 'close') {
        ctx.font = HEAD(30)
        const bw = Math.min(band.w, ctx.measureText(copy.cta).width + 64)
        box(ctx, midX - bw / 2, y, bw, 78, YELLOW, INK, 6, 4)
        ctx.fillStyle = INK
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = HEAD(28)
        ctx.fillText(copy.cta, midX, y + 39)
      }
    } else {
      const sleeve = Math.min(band.h - 8, sc.k === 'hook' ? 640 : 560)
      const sx = band.x
      const sy = band.y + (band.h - sleeve) / 2
      giftCover(ctx, d.giftImg, sx, sy, sleeve)
      if (sc.k === 'hook') {
        ctx.font = HEAD(22)
        const bw = ctx.measureText(copy.free).width + 32
        box(ctx, sx + 16, sy + 16, bw, 48, RED, INK, 5, 4)
        ctx.fillStyle = '#fff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = HEAD(20)
        ctx.fillText(copy.free, sx + 16 + bw / 2, sy + 40)
      }
      const tx = sx + sleeve + 56
      const tw = W - tx - 80
      const cx = tx + tw / 2
      const fitted = centerLines(d.giftTitle.toUpperCase(), 40, tw, 3)
      const lh = fitted.size + 8
      const extra = sc.k === 'full' ? 130 : sc.k === 'close' ? 110 : 50
      const block = (sc.k === 'hook' ? 44 : 0) + fitted.lines.length * lh + extra
      let y = band.y + (band.h - block) / 2
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      if (sc.k === 'hook') {
        ctx.font = MONO(22)
        ctx.fillStyle = YELLOW
        ctx.fillText(copy.kicker, cx, y)
        y += 48
      }
      drawCentered(fitted.lines, fitted.size, cx, y + fitted.size / 2, lh, sc.k === 'full' ? INK : '#fff')
      y += fitted.lines.length * lh + 20
      if (sc.k === 'full') {
        ctx.font = MONO(22)
        ctx.fillStyle = INK
        ctx.textAlign = 'center'
        ctx.fillText(fit(ctx, copy.hear, (s) => MONO(s), tw, 22, 14), cx, y)
        y += 36
        ctx.font = HEAD(26)
        const bw = Math.min(tw, ctx.measureText(copy.down).width + 40)
        box(ctx, cx - bw / 2, y, bw, 68, RED, INK, 6, 4)
        ctx.fillStyle = '#fff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = HEAD(22)
        ctx.fillText(fit(ctx, copy.down, HEAD, bw - 28, 22, 14), cx, y + 34)
      }
      if (sc.k === 'close') {
        ctx.font = HEAD(26)
        const bw = Math.min(tw, ctx.measureText(copy.cta).width + 56)
        box(ctx, cx - bw / 2, y, bw, 72, YELLOW, INK, 6, 4)
        ctx.fillStyle = INK
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = HEAD(24)
        ctx.fillText(copy.cta, cx, y + 36)
      }
    }
  } else if (sc.k === 'deal') {
    const rowH = V ? 132 : 108
    const head = V ? 120 : 96
    const foot = V ? 88 : 76
    const stack = head + rowH * 3 + foot
    const innerW = Math.min(band.w, V ? band.w : 980)
    const x = midX - innerW / 2
    let y = band.y + Math.max(0, (band.h - stack) / 2)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = RED
    ctx.font = MONO(V ? 22 : 18)
    ctx.fillText(fit(ctx, d.giftTitle.toUpperCase(), (s) => MONO(s), innerW, V ? 22 : 18, 13), midX, y + 12)
    ctx.fillStyle = INK
    ctx.font = HEAD(V ? 56 : 44)
    ctx.fillText(copy.how, midX, y + (V ? 70 : 58))
    y += head
    const steps: [string, string][] = [
      ['01', copy.s1],
      ['02', copy.s2],
      ['03', copy.s3],
    ]
    const num = V ? 110 : 92
    steps.forEach(([n, label], i) => {
      const by = y + i * rowH
      const bh = rowH - 22
      box(ctx, x, by, num, bh, i === 1 ? YELLOW : '#fff', INK, 6, 4)
      ctx.fillStyle = RED
      ctx.font = HEAD(V ? 40 : 32)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(n, x + num / 2, by + bh / 2)
      ctx.fillStyle = INK
      ctx.textAlign = 'left'
      ctx.font = HEAD(V ? 30 : 24)
      ctx.fillText(fit(ctx, label, HEAD, innerW - num - 36, V ? 30 : 24, 15), x + num + 22, by + bh / 2)
    })
    y += rowH * 3
    box(ctx, x, y, innerW, foot - 12, RED, INK, 6, 4)
    ctx.fillStyle = '#fff'
    ctx.font = HEAD(V ? 26 : 22)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(fit(ctx, copy.shots, HEAD, innerW - 32, V ? 26 : 22, 14), midX, y + (foot - 12) / 2)
  } else {
    const items = d.others.slice(0, 8)
    const cols = V ? 2 : 4
    const rows = Math.max(1, Math.ceil(items.length / cols))
    const headerH = V ? 130 : 100
    const labelH = V ? 56 : 44
    const gap = V ? 26 : 20
    const availH = band.h - headerH
    let cs = Math.min(
      V ? 360 : 360,
      (band.w - gap * (cols - 1)) / cols,
      (availH - gap * (rows - 1)) / rows - labelH,
    )
    cs = Math.floor(Math.max(96, cs))
    const gridH = rows * (cs + labelH) + (rows - 1) * gap
    const yHead = band.y + Math.max(0, (band.h - headerH - gridH) / 2)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = YELLOW
    ctx.font = MONO(V ? 20 : 18)
    ctx.fillText(copy.saved, midX, yHead + 14)
    ctx.fillStyle = '#fff'
    ctx.font = HEAD(V ? 40 : 34)
    ctx.fillText(fit(ctx, copy.also, HEAD, band.w, V ? 40 : 34, 20), midX, yHead + (V ? 70 : 58))
    const yGrid = yHead + headerH
    items.forEach((tr, i) => {
      const col = i % cols
      const row = Math.floor(i / cols)
      const inRow = Math.min(cols, items.length - row * cols)
      const rowW = inRow * cs + (inRow - 1) * gap
      const x = midX - rowW / 2 + col * (cs + gap)
      const y = yGrid + row * (cs + labelH + gap)
      giftCover(ctx, tr.img, x, y, cs)
      ctx.fillStyle = '#fff'
      ctx.font = HEAD(V ? 18 : 16)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(fit(ctx, tr.title.toUpperCase(), HEAD, cs - 8, V ? 18 : 16, 11), x + cs / 2, y + cs + (V ? 26 : 22))
      ctx.fillStyle = YELLOW
      ctx.font = MONO(13)
      ctx.fillText(fit(ctx, tr.artists.toUpperCase(), (s) => MONO(s), cs - 8, 13, 11), x + cs / 2, y + cs + (V ? 46 : 40))
    })
  }
  ctx.restore()

  if (d.playing) {
    const p = d.playing
    const h = dock
    const y = H - h
    ctx.save()
    ctx.fillStyle = INK
    ctx.fillRect(0, y, W, h)
    ctx.fillStyle = YELLOW
    ctx.fillRect(0, y, W, 6)
    const cs = h - 36
    const ix = V ? 28 : 36
    giftCover(ctx, p.img, ix, y + (h - cs) / 2, cs)
    const tx = ix + cs + 18
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = YELLOW
    ctx.font = MONO(V ? 15 : 14)
    ctx.fillText(es ? 'SUENA ENTERO' : 'PLAYING IN FULL', tx, y + h * 0.32)
    ctx.fillStyle = '#fff'
    ctx.font = HEAD(V ? 22 : 20)
    ctx.fillText(fit(ctx, p.title.toUpperCase(), HEAD, W - tx - 36, V ? 22 : 20, 13), tx, y + h * 0.52)
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.font = MONO(V ? 16 : 14)
    ctx.fillText(fit(ctx, p.artists, (s) => MONO(s), W - tx - 36, V ? 16 : 14, 11), tx, y + h * 0.7)
    const by = y + h - 16
    const bw = W - tx - 36
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    ctx.fillRect(tx, by, bw, 5)
    ctx.fillStyle = RED
    ctx.fillRect(tx, by, bw * clamp(t / GIFT_DUR), 5)
    ctx.restore()
  }
}

// ===================== EVENTOS (próximos 14 días) =====================
// Misma gramática que la quincena del blog: papel, cinta, titular con barra
// amarilla, barrido rojo. Intro con el gancho, luego 5 s por evento (cartel
// con su proporción real + lineup) y un cierre con la agenda.
export const EVENTS_INTRO = 4.2
export const EVENTS_CARD = 5
export const EVENTS_OUTRO = 4.2

export function eventsReelDuration(n: number) {
  return EVENTS_INTRO + Math.max(0, n) * EVENTS_CARD + EVENTS_OUTRO
}

export type EventCardAnim = {
  name: string
  when: string
  place: string
  lineup: string[]
  postponed: boolean
  img: Img | null
}
export type EventsAnim = {
  es: boolean
  range: string
  /** Noches que no caben en el vídeo (siguen en la web). */
  extra: number
  ticker: string
  cards: EventCardAnim[]
}

type EvScene = { k: 'intro' | 'card' | 'outro'; i: number; a: number; b: number }

function evScenes(n: number): EvScene[] {
  const out: EvScene[] = [{ k: 'intro', i: -1, a: 0, b: EVENTS_INTRO }]
  for (let i = 0; i < n; i++) {
    const a = EVENTS_INTRO + i * EVENTS_CARD
    out.push({ k: 'card', i, a, b: a + EVENTS_CARD })
  }
  const a = EVENTS_INTRO + n * EVENTS_CARD
  out.push({ k: 'outro', i: -1, a, b: a + EVENTS_OUTRO })
  return out
}

function bitmapSize(img: Img) {
  const n = img as HTMLImageElement
  return { w: n.naturalWidth || img.width || 1, h: n.naturalHeight || img.height || 1 }
}

/** Cartel dentro de la caja, sin recortar: el lineup del flyer se tiene que leer. */
function evPoster(ctx: C, img: Img | null, area: Box, lt: number, t: number, stamp: string) {
  const pad = 22
  const innerW = Math.max(40, area.w - pad * 2)
  const innerH = Math.max(40, area.h - pad * 2)
  let w = innerW
  let h = innerH * 0.92
  if (img) {
    const s = bitmapSize(img)
    const sc = Math.min(innerW / s.w, innerH / s.h)
    w = s.w * sc
    h = s.h * sc
  }
  const x = area.x + (area.w - w) / 2
  const y = area.y + (area.h - h) / 2
  const cx = x + w / 2
  const cy = y + h / 2
  pop(ctx, ph(lt, 0.15, 0.55), cx, cy, () => {
    ctx.save()
    const pulse = 1 + 0.015 * beatPulse(t)
    ctx.translate(cx, cy)
    ctx.rotate(-0.02)
    ctx.scale(pulse, pulse)
    ctx.translate(-cx, -cy)
    box(ctx, x - 16, y - 16, w + 32, h + 32, '#fff', INK, 14, 5)
    if (img) ctx.drawImage(img, x, y, w, h)
    else {
      ctx.save()
      ctx.beginPath()
      ctx.rect(x, y, w, h)
      ctx.clip()
      hazard(ctx, y, h, ctx.canvas.width)
      ctx.restore()
    }
    ctx.lineWidth = 4
    ctx.strokeStyle = INK
    ctx.strokeRect(x, y, w, h)
    ctx.restore()
    if (stamp) {
      ctx.save()
      ctx.translate(x + 28, y + h - 8)
      ctx.rotate(-0.08)
      const s = 1 + 0.05 * beatPulse(t)
      ctx.scale(s, s)
      ctx.font = HEAD(26)
      const tw = ctx.measureText(stamp).width + 28
      ctx.fillStyle = RED
      ctx.fillRect(0, -32, tw, 48)
      ctx.lineWidth = 4
      ctx.strokeStyle = INK
      ctx.strokeRect(0, -32, tw, 48)
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(stamp, 14, -6)
      ctx.restore()
    }
  }, 0.15)
}

function evLineup(ctx: C, area: Box, names: string[], lt: number, es: boolean) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(area.x, area.y, area.w, area.h)
  ctx.clip()
  ctx.font = MONO(18)
  ctx.fillStyle = RED
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  spaced(ctx, 'LINE-UP', area.x, area.y + 22, 4)
  const top = area.y + 36
  const room = area.h - 40
  if (!names.length || room < 40) {
    ctx.restore()
    return
  }
  let n = Math.min(names.length, 8)
  const gap = 8
  while (n > 1 && (room - gap * (n - 1)) / n < 40) n -= 1
  const hidden = names.length - n
  const labels =
    hidden > 0 && n > 1
      ? [...names.slice(0, n - 1), es ? `+ ${hidden + 1} MÁS` : `+ ${hidden + 1} MORE`]
      : names.slice(0, n)
  const rh = (room - gap * (labels.length - 1)) / labels.length
  const paint = (label: string, i: number, accent: boolean) => {
    const y = top + i * (rh + gap)
    slide(ctx, ph(lt, 0.45 + i * 0.14, 0.35), 80, 0, () => {
      box(ctx, area.x, y, area.w, rh, accent ? YELLOW : '#fff', INK, 6, 3)
      ctx.fillStyle = accent ? RED : INK
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(fit(ctx, label.toUpperCase(), (s) => HEAD(s), area.w - 36, rh * 0.46, 14), area.x + 16, y + rh / 2 + 1)
    })
  }
  labels.forEach((name, i) => paint(name, i, i === 0 && !name.startsWith('+')))
  ctx.restore()
}

/** Fila de carteles que se desplaza, cada uno con su proporción (no se estiran a cuadrado). */
function evPosterRow(ctx: C, imgs: (Img | null)[], x: number, y: number, w: number, h: number, speed: number, t: number) {
  const cells = imgs.flatMap((im) => {
    if (!im) return []
    const s = bitmapSize(im)
    const sc = h / s.h
    return [{ im, w: Math.min(w * 0.78, Math.max(h * 0.45, s.w * sc)) }]
  })
  if (!cells.length) return
  const gap = 18
  const span = cells.reduce((a, c) => a + c.w + gap, 0)
  const off = (((t * speed) % span) + span) % span
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h + 20)
  ctx.clip()
  for (let k = -1; k <= Math.ceil(w / span) + 1; k++) {
    let cx = x + k * span - off
    for (const cell of cells) {
      if (cx < x + w && cx + cell.w > x) {
        ctx.fillStyle = INK
        ctx.fillRect(cx + 8, y + 10, cell.w, h)
        ctx.drawImage(cell.im, cx, y, cell.w, h)
        ctx.lineWidth = 4
        ctx.strokeStyle = INK
        ctx.strokeRect(cx, y, cell.w, h)
      }
      cx += cell.w + gap
    }
  }
  ctx.restore()
}

export function animEvents(ctx: C, W: number, H: number, d: EventsAnim, t: number) {
  const V = H > W
  const n = d.cards.length
  const totalDur = eventsReelDuration(n)
  const L: FnLayout = V
    ? { V, hx: 70, kY: 155, hY: 310, hW: 940, S: { x: 70, y: 620, w: 940, h: 1040 }, foot: { x: 70, y: 1710, w: 940, h: 16 } }
    : { V, hx: 72, kY: 128, hY: 268, hW: 860, S: { x: 1000, y: 118, w: 848, h: 760 }, foot: { x: 72, y: 978, w: 1776, h: 14 } }
  const es = d.es
  paper(ctx, W, H, '#ece2cf')
  ctx.fillStyle = YELLOW
  ctx.fillRect(0, 0, W, V ? 68 : 54)
  ctx.fillStyle = INK
  ctx.font = MONO(V ? 24 : 22)
  ctx.textBaseline = 'middle'
  const facts = d.ticker || (es ? 'EVENTOS' : 'EVENTS')
  const fw = spaced(ctx, facts, -1e5, -1000, 4) + 70
  let fx = -((t * 150) % Math.max(fw, 1))
  while (fx < W) {
    spaced(ctx, facts, fx, V ? 35 : 28, 4)
    fx += fw
  }
  hazard(ctx, V ? 68 : 54, 24, W)
  if (V) hazard(ctx, H - 28, 28, W)

  const scenes = evScenes(n)
  const found = scenes.findIndex((s) => t >= s.a && t < s.b)
  const si = found === -1 ? scenes.length - 1 : found
  const sc = scenes[si]
  const lt = t - sc.a
  const dur = sc.b - sc.a
  const last = si === scenes.length - 1

  ctx.save()
  if (!last) {
    const ex = ease(ph(lt, dur - 0.32, 0.32))
    ctx.translate(-W * 0.35 * ex, 0)
    ctx.globalAlpha = 1 - ex
  }

  if (sc.k === 'intro') {
    fnHeader(
      ctx, L, lt,
      es ? 'PRÓXIMOS 14 DÍAS' : 'NEXT 14 DAYS',
      es ? 'TE LOS VAS\nA PERDER' : "YOU'RE GONNA\nMISS THEM",
      es ? `${n} CITAS · ${d.range}` : `${n} NIGHTS · ${d.range}`,
      RED,
    )
    const S = L.S
    const countH = 280
    const bw = V ? S.w : Math.min(520, L.hW)
    const bx = V ? S.x : L.hx
    const by = V ? S.y : 530
    const bh = V ? countH : 220
    pop(ctx, ph(lt, 0.35, 0.5), bx + bw / 2, by + bh / 2, () => {
      box(ctx, bx, by, bw, bh, YELLOW, INK, 12, 5)
      ctx.fillStyle = INK
      ctx.font = HEAD(bh * 0.48)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(String(Math.round(n * ease(ph(lt, 0.35, 1)))), bx + 28, by + bh * 0.62)
      ctx.font = MONO(bh * 0.09)
      spaced(ctx, es ? 'EN 14 DÍAS' : 'IN 14 DAYS', bx + 32, by + bh * 0.84, 4)
      eq(ctx, bx + bw - (V ? 280 : 200), by + 36, V ? 240 : 160, bh * 0.42, 8, t)
    }, 0.2)
    if (V) {
      const ry = S.y + countH + 28
      const cs = Math.max(180, S.h - countH - 48)
      slide(ctx, ph(lt, 1.1, 0.45), 0, 70, () => {
        evPosterRow(ctx, d.cards.map((c) => c.img), S.x, ry, S.w, cs, 80, t)
      })
    } else {
      const imgs = d.cards.map((c) => c.img).slice(0, 4)
      const gap = 16
      const cols = 2
      const cw = (S.w - gap) / cols
      const ch = (S.h - gap) / 2
      imgs.forEach((im, i) => {
        const x = S.x + (i % cols) * (cw + gap)
        const y = S.y + Math.floor(i / cols) * (ch + gap)
        evPoster(ctx, im, { x, y, w: cw, h: ch }, lt + 0.4 + i * 0.08, t, '')
      })
    }
  } else if (sc.k === 'card') {
    const card = d.cards[sc.i]
    if (card) {
    const kicker = card.postponed ? (es ? `APLAZADO · ${card.when}` : `POSTPONED · ${card.when}`) : card.when
    fnHeader(ctx, L, lt, kicker, card.name, card.place, card.postponed ? UV : RED)
    ctx.save()
    ctx.font = HEAD(V ? 42 : 36)
    ctx.fillStyle = INK
    ctx.textAlign = 'right'
    ctx.textBaseline = 'alphabetic'
    const num = String(sc.i + 1).padStart(2, '0')
    const tot = String(n).padStart(2, '0')
    ctx.fillText(num, (V ? W - 70 : 960), L.kY + 36)
    ctx.font = MONO(18)
    ctx.fillStyle = MUTED
    ctx.fillText(`/${tot}`, (V ? W - 70 : 960), L.kY + 62)
    ctx.restore()
    const split = V
      ? (() => {
          const listH = card.lineup.length ? Math.min(L.S.h * 0.4, 48 + Math.min(card.lineup.length, 8) * 54) : 0
          return {
            poster: { x: L.S.x, y: L.S.y, w: L.S.w, h: listH ? L.S.h - listH - 16 : L.S.h },
            list: listH ? { x: L.S.x, y: L.S.y + L.S.h - listH, w: L.S.w, h: listH } : null,
          }
        })()
      : {
          poster: L.S,
          list: card.lineup.length ? { x: L.hx, y: 520, w: L.hW, h: 430 } : null,
        }
    evPoster(ctx, card.img, split.poster, lt, t, card.postponed ? (es ? 'APLAZADO' : 'POSTPONED') : '')
    if (split.list) evLineup(ctx, split.list, card.lineup, lt, es)
    }
  } else {
    fnHeader(
      ctx, L, lt,
      'OPTIMAL BREAKS',
      es ? 'NO TE LOS\nPIERDAS' : "DON'T MISS\nTHEM",
      [d.range, d.extra > 0 ? (es ? `Y ${d.extra} MÁS EN LA WEB` : `AND ${d.extra} MORE ON THE SITE`) : '']
        .filter(Boolean)
        .join(' · '),
      ACID,
    )
    const S = L.S
    const cols = V ? 3 : 2
    const rows = 2
    const gap = 14
    const ctaBlock = 120
    const areaH = V ? S.h - ctaBlock : S.h
    const csW = (S.w - gap * (cols - 1)) / cols
    const csH = (areaH - gap * (rows - 1)) / rows
    const mosaic = d.cards.filter((c) => c.img).slice(0, cols * rows)
    mosaic.forEach((c, i) => {
      const x = S.x + (i % cols) * (csW + gap)
      const y = S.y + Math.floor(i / cols) * (csH + gap)
      evPoster(ctx, c.img, { x, y, w: csW, h: csH }, lt + i * 0.05, t, '')
    })
    const by = V ? S.y + rows * (csH + gap) + 8 : 540
    const bw = V ? S.w : L.hW
    const bx = V ? S.x : L.hx
    if (by + 100 < L.foot.y) {
      pop(ctx, ph(lt, 1.05, 0.45), bx + bw / 2, by + 48, () => {
        const s = 1 + 0.045 * beatPulse(t)
        ctx.save()
        ctx.translate(bx + bw / 2, by + 48)
        ctx.scale(s, s)
        ctx.translate(-(bx + bw / 2), -(by + 48))
        box(ctx, bx, by, bw, 96, RED, INK, 10, 5)
        ctx.fillStyle = '#fff'
        ctx.font = HEAD(V ? 32 : 28)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const cta = V
          ? es ? 'VER EVENTOS · ENLACE EN LA BIO' : 'SEE EVENTS · LINK IN BIO'
          : es ? 'VER EVENTOS · ENLACE EN EL POST' : 'SEE EVENTS · LINK IN POST'
        ctx.fillText(fit(ctx, cta, HEAD, bw - 40, V ? 32 : 28, 16), bx + bw / 2, by + 50)
        ctx.restore()
      })
    }
  }
  ctx.restore()

  for (const s of scenes.slice(0, -1)) {
    const p = (t - (s.b - 0.3)) / 0.6
    if (p <= 0 || p >= 1) continue
    const x = -W * 0.6 + W * 2.2 * ease(p)
    ctx.fillStyle = RED
    ctx.beginPath()
    ctx.moveTo(x, V ? 100 : 86)
    ctx.lineTo(x + W * 0.45, V ? 100 : 86)
    ctx.lineTo(x + W * 0.25, H)
    ctx.lineTo(x - W * 0.2, H)
    ctx.closePath()
    ctx.fill()
  }

  const F = L.foot
  ctx.fillStyle = PAPER2
  ctx.fillRect(F.x, F.y, F.w, F.h)
  ctx.fillStyle = RED
  ctx.fillRect(F.x, F.y, F.w * clamp(t / totalDur), F.h)
  ctx.lineWidth = 3
  ctx.strokeStyle = INK
  ctx.strokeRect(F.x + 1.5, F.y + 1.5, F.w - 3, F.h - 3)
  obHeader(ctx, F.x, F.y + (V ? 78 : 52), V ? 40 : 30)
  ctx.font = MONO(V ? 20 : 16)
  ctx.fillStyle = MUTED
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  spaced(ctx, es ? 'LOS PRÓXIMOS 14 DÍAS' : 'THE NEXT 14 DAYS', F.x, F.y + (V ? 118 : 84), 3)
}

// ===================== DÍA (artículo /topreleases/dia) =====================
// Primero una portada negra (3 s), ya con el tema más destacado sonando.
// Luego el recuento del día, una card por tema, y el último hasta el final.
// 23 nov 2026: cada tema suena lo mismo, como mucho 20 s, y el vídeo no pasa
// de 2:30. Con 7 o menos son 20 s (3 temas = 60 s, 7 = 2:20). Solo con 8,
// 20×8 pasa de 2:30 y se reparte a partes iguales (18,75 s). El primero
// cubre portada y lista; el último, la despedida.
// Hasta el 23 nov: primero y último 15 s, medio 10 s (8 temas = 90 s, 5 = 60 s).
/** Temas que suenan como mucho en el vídeo del día. */
export const DAY_MAX_TRACKS = 8
export const DAY_TITLE = 3
export const DAY_INTRO = 3
export const DAY_OUTRO = 4
/** Tope de lo que suena un tema. */
export const DAY_TRACK_SEC = 20
/** Tope del reel del artículo (2:30). */
export const DAY_REEL_SEC = 150

/** Segundos que suena cada tema si todos tienen preview. El mismo para todos. */
export function dayTrackSeconds(n: number): number {
  if (n <= 0) return 0
  return Math.min(DAY_TRACK_SEC, DAY_REEL_SEC / n)
}

/** Segundos de cada ficha, en orden. La suma con portada, lista y despedida es el reel. */
export function dayCardSeconds(n: number): number[] {
  if (n <= 0) return []
  const total = dayReelDuration(n)
  const body = total - DAY_TITLE - DAY_INTRO - DAY_OUTRO
  if (n === 1) return [body]
  const heard = dayTrackSeconds(n)
  const cards = Array.from({ length: n }, (_, i) => {
    if (i === 0) return heard - DAY_TITLE - DAY_INTRO
    if (i === n - 1) return heard - DAY_OUTRO
    return heard
  })
  const sum = cards.reduce((s, x) => s + x, 0)
  cards[n - 1] += body - sum
  return cards
}

/** Segundo en que empieza la ficha `i` (con `i = n`, la despedida). */
function dayCardStart(secs: number[], i: number): number {
  return DAY_TITLE + DAY_INTRO + secs.slice(0, i).reduce((s, x) => s + x, 0)
}

/**
 * Dónde suena cada tema con preview. El primero arranca en el segundo 0
 * (cubre la entrada) y el último llega hasta el final (despedida).
 * Si todos tienen preview no queda un hueco: cada uno llega hasta el siguiente,
 * y ese tramo ya cabe en los 20 s. Si falta el preview de uno, el vecino no
 * se alarga por encima del tope.
 */
export function dayAudioSlots(
  count: number,
  audible: number[],
  cardSec: number[],
): { i: number; at: number; seconds: number }[] {
  if (!audible.length || count <= 0) return []
  const total = dayReelDuration(count)
  return audible.map((i, k) => {
    const at = k === 0 ? 0 : dayCardStart(cardSec, i)
    const next = audible[k + 1]
    const end = next == null ? total : dayCardStart(cardSec, next)
    // Un tema sin preview no alarga al vecino por encima del tope.
    return { i, at, seconds: Math.min(DAY_TRACK_SEC, Math.max(0.2, end - at)) }
  })
}

export function dayReelDuration(cards: number): number {
  const n = Math.max(0, cards)
  if (n === 0) return DAY_TITLE + DAY_INTRO + DAY_OUTRO
  return Math.min(DAY_REEL_SEC, n * DAY_TRACK_SEC)
}

export type DayCardAnim = {
  title: string
  artists: string
  label: string
  img: Img | null
}
export type DayAnim = {
  es: boolean
  date: string
  /** `YYYY-MM-DD`. El presente («salen hoy») solo si el reel se genera ese día. */
  iso: string
  selection: boolean
  outCount: number
  /** Selección editorial entera. Puede ser mayor que `cards` (tope 8). */
  pickCount: number
  cards: DayCardAnim[]
  rest: (Img | null)[]
  /** Fragmentos elegidos. El primero cubre la entrada y el último, el final. */
  sound: {
    env: Float32Array | null
    cues: { a: number; b: number; title: string; artists: string; img: Img | null }[]
  } | null
}

type DayScene = { k: 'title' | 'intro' | 'card' | 'outro'; i: number; a: number; b: number }

function dayScenes(n: number, cardSec: number[]): DayScene[] {
  const out: DayScene[] = [
    { k: 'title', i: -1, a: 0, b: DAY_TITLE },
    { k: 'intro', i: -1, a: DAY_TITLE, b: DAY_TITLE + DAY_INTRO },
  ]
  for (let i = 0; i < n; i++) {
    const a = dayCardStart(cardSec, i)
    out.push({ k: 'card', i, a, b: a + cardSec[i] })
  }
  const a = dayCardStart(cardSec, n)
  out.push({ k: 'outro', i: -1, a, b: a + DAY_OUTRO })
  return out
}

/** Una sola fila. En la despedida no hay tiempo para una estantería. */
function dayOutroRow(
  ctx: C, imgs: (Img | null)[], x: number, y: number, w: number, h: number, lt: number,
) {
  const n = imgs.length
  if (!n || h < 36 || w < 40) return
  const gap = 12
  const cs = Math.floor(Math.min(h, (w - gap * (n - 1)) / n))
  if (cs < 36) return
  const rowW = n * cs + (n - 1) * gap
  const ox = x + (w - rowW) / 2
  imgs.forEach((im, i) => {
    const ix = ox + i * (cs + gap)
    pop(ctx, ph(lt, 0.1 + i * 0.06, 0.35), ix + cs / 2, y + cs / 2, () => {
      cover(ctx, im, ix, y, cs, 3)
    }, (hash(i, 3) - 0.5) * 0.12)
  })
}

function dayOpeningList(
  ctx: C, x: number, y: number, w: number, h: number,
  es: boolean, outCount: number, cards: DayCardAnim[], wide: boolean,
  tense: { today: boolean; when: string },
  selection: boolean,
  pickCount: number,
) {
  box(ctx, x, y, w, h, YELLOW, INK, 12, 6)
  const pad = wide ? 28 : 32
  const maxW = w - pad * 2
  let cy = y + (wide ? 36 : 44)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = RED
  ctx.font = MONO(wide ? 18 : 22)
  spaced(ctx, 'BREAKBEAT', x + pad, cy, 3)
  cy += wide ? 8 : 10
  const head = tense.today
    ? (es ? [`${outCount} LANZAMIENTOS SALEN HOY`] : [`${outCount} RELEASES OUT TODAY`])
    : (es
      ? [`${outCount} LANZAMIENTOS`, `SALIERON EL ${tense.when}`]
      : [`${outCount} RELEASES`, `CAME OUT ON ${tense.when}`])
  let hs = wide ? 28 : 34
  ctx.fillStyle = INK
  for (const line of head) {
    ctx.font = HEAD(hs)
    while (ctx.measureText(line).width > maxW && hs > 16) {
      hs -= 2
      ctx.font = HEAD(hs)
    }
  }
  for (const line of head) {
    cy += hs
    ctx.font = HEAD(hs)
    ctx.fillText(line, x + pad, cy)
  }
  const rows = cards.slice(0, DAY_MAX_TRACKS)
  const cut = selection && pickCount > rows.length
  const promises = cut
    ? (es
      ? [`SELECCIONAMOS ${pickCount}`, `SUENAN LOS ${rows.length} MÁS VOTADOS Y ESCUCHADOS`]
      : [`WE PICKED ${pickCount}`, `THE ${rows.length} MOST SAVED AND PLAYED`])
    : (selection && rows.length > 1
      ? [es ? `COMPARTIMOS LOS ${rows.length} SELECCIONADOS` : `SHARING THE ${rows.length} SELECTED`]
      : [])
  for (const promise of promises) {
    cy += wide ? 20 : 26
    ctx.fillStyle = RED
    ctx.font = MONO(wide ? 16 : 20)
    ctx.fillText(fit(ctx, promise, (z) => MONO(z), maxW, wide ? 16 : 20, 12), x + pad, cy)
  }
  const extra = Math.max(0, outCount - rows.length)
  const foot = (cut || extra > 0) ? (wide ? 28 : 36) : 8
  const top = cy + (wide ? 16 : 22)
  const bottom = y + h - pad - foot
  const gap = wide ? 8 : 12
  const rowH = rows.length ? Math.floor((bottom - top - gap * (rows.length - 1)) / rows.length) : 0
  rows.forEach((card, i) => {
    const ry = top + i * (rowH + gap)
    const cs = Math.max(36, Math.min(rowH - 4, wide ? 72 : 96))
    const iy = ry + Math.max(0, (rowH - cs) / 2)
    cover(ctx, card.img, x + pad, iy, cs, 3)
    const tx = x + pad + cs + 14
    const tw = Math.max(40, w - pad - (tx - x))
    const base = iy + Math.max(16, cs * 0.32)
    ctx.fillStyle = RED
    ctx.font = MONO(wide ? 13 : 15)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    spaced(ctx, String(i + 1).padStart(2, '0'), tx, base, 2)
    ctx.fillStyle = INK
    ctx.fillText(fit(ctx, card.title.toUpperCase(), HEAD, tw, wide ? 20 : 26, 12), tx, base + (wide ? 22 : 28))
    ctx.fillText(fit(ctx, card.artists, (z) => MONO(z), tw, wide ? 14 : 16, 11), tx, base + (wide ? 42 : 52))
  })
  if (cut || extra > 0) {
    ctx.fillStyle = INK
    ctx.font = MONO(wide ? 16 : 20)
    ctx.textAlign = 'left'
    const more = cut
      ? (es ? `LOS ${pickCount} SELECCIONADOS, EN LA WEB` : `ALL ${pickCount} PICKS, ON THE SITE`)
      : (es ? `Y ${extra} MÁS EN LA WEB` : `AND ${extra} MORE ON THE SITE`)
    ctx.fillText(fit(ctx, more, (z) => MONO(z), maxW, wide ? 16 : 20, 12), x + pad, y + h - pad)
  }
}

/**
 * Cartel final. Logo y «mándaselo» solo aquí: el gancho no lleva marca.
 * Devuelve el alto dibujado; con `dry` solo lo mide.
 */
function dayEndPoster(
  ctx: C, x: number, y: number, w: number, h: number, es: boolean,
  tense: { today: boolean; when: string },
  dry = false,
  pickCount = 0,
  played = 0,
): number {
  const tall = h > 900
  const cardW = Math.min(w - 8, tall ? 820 : 1040)
  const pad = tall ? 52 : 40
  const inner = cardW - pad * 2
  const kicker = tense.today
    ? (es ? 'BREAKBEAT · HOY' : 'BREAKBEAT · TODAY')
    : `BREAKBEAT · ${tense.when}`
  const cut = pickCount > played && pickCount > 0
  const question = cut
    ? (es
      ? ['¿QUIERES OÍR', `LOS ${pickCount} SELECCIONADOS`, 'EN LA WEB?']
      : ['WANT TO HEAR', `THE ${pickCount} WE PICKED`, 'ON THE SITE?'])
    : (es
      ? ['¿QUIERES ESCUCHAR', 'TODOS LOS LANZAMIENTOS', tense.today ? 'DE HOY?' : `DEL ${tense.when}?`]
      : ['WANT TO HEAR', 'EVERY RELEASE', tense.today ? 'OUT TODAY?' : `FROM ${tense.when}?`])
  let qs = tall ? 64 : 48
  for (const line of question) {
    ctx.font = HEAD(qs)
    while (ctx.measureText(line).width > inner && qs > 22) {
      qs -= 2
      ctx.font = HEAD(qs)
    }
  }
  const barH = tall ? 88 : 72
  const logo = tall ? 36 : 28
  const block =
    pad + 34 + 36
    + question.length * qs * 1.12
    + 40
    + barH + 16 + barH
    + 48
    + 34
    + 40
    + logo + 36
    + pad
  const avail = Math.max(40, h - 8)
  const posterFit = Math.min(1, avail / block)
  if (dry) return block * posterFit
  const cardH = block
  const cardX = x + (w - cardW) / 2
  const cardY = y + (h - cardH) / 2
  ctx.save()
  const mx = x + w / 2
  const my = y + h / 2
  ctx.translate(mx, my)
  ctx.scale(posterFit, posterFit)
  ctx.translate(-mx, -my)
  box(ctx, cardX, cardY, cardW, cardH, YELLOW, INK, 14, 6)
  const cx = cardX + cardW / 2
  let cy = cardY + pad + 28
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = RED
  ctx.font = MONO(tall ? 22 : 18)
  spaced(ctx, kicker, cx, cy, 4, 'center')
  cy += 36
  ctx.fillStyle = INK
  ctx.textAlign = 'center'
  for (const line of question) {
    cy += qs * 1.12
    ctx.font = HEAD(qs)
    ctx.textAlign = 'center'
    ctx.fillText(line, cx, cy)
  }
  cy += 40
  const web = es ? 'VISITA NUESTRA WEB' : 'VISIT OUR SITE'
  const bio = 'LINK EN BIO'
  const barX = cardX + pad
  box(ctx, barX, cy, inner, barH, RED, INK, 8, 4)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(fit(ctx, web, HEAD, inner - 36, tall ? 36 : 30, 18), cx, cy + barH / 2)
  cy += barH + 16
  box(ctx, barX, cy, inner, barH, INK, RED, 8, 4)
  ctx.fillStyle = YELLOW
  ctx.fillText(fit(ctx, bio, HEAD, inner - 36, tall ? 40 : 32, 18), cx, cy + barH / 2)
  cy += barH + 48
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'center'
  ctx.fillStyle = INK
  const send = es ? 'MÁNDASELO A QUIEN PINCHA BREAKBEAT' : 'SEND IT TO WHOEVER PLAYS BREAKBEAT'
  ctx.fillText(fit(ctx, send, (z) => MONO(z), inner, tall ? 22 : 18, 13), cx, cy)
  cy += 56
  ctx.font = HEAD(logo)
  const mark = ctx.measureText('OPTIMAL ').width + ctx.measureText('BREAKS').width + 3
  obHeader(ctx, cx - mark / 2, cy, logo)
  ctx.font = MONO(tall ? 18 : 16)
  ctx.fillStyle = INK
  ctx.textAlign = 'center'
  spaced(ctx, es ? 'LA BIBLIA DEL BREAKBEAT' : 'THE BREAKBEAT BIBLE', cx, cy + logo + 8, 3, 'center')
  ctx.restore()
  return block * posterFit
}

const ORD_ES = ['', 'PRIMERO', 'SEGUNDO', 'TERCERO', 'CUARTO', 'QUINTO', 'SEXTO', 'SÉPTIMO', 'OCTAVO']
const ORD_EN = ['', 'FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH']

function dayOrdinal(i: number, es: boolean): string {
  const word = (es ? ORD_ES : ORD_EN)[i]
  return word || String(i)
}

/** Frase que se lee en la card, como un subtítulo. Visible desde el primer fotograma. */
function daySpoken(ctx: C, x: number, y: number, w: number, h: number, line1: string, line2: string) {
  box(ctx, x, y, w, h, '#fff', INK, 6, 4)
  const cx = x + w / 2
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = INK
  ctx.fillText(fit(ctx, line1, HEAD, w - 40, h > 100 ? 30 : 22, 14), cx, y + h * 0.36)
  ctx.fillStyle = RED
  ctx.fillText(fit(ctx, line2, (z) => MONO(z), w - 40, h > 100 ? 20 : 16, 12), cx, y + h * 0.72)
}

// Vertical: el reproductor acaba en ~1590 px. Por debajo, Instagram pinta el pie,
// la cuenta y los botones (los ~330 px de abajo); ahí no va nada que haya que leer.
function dayLayout(V: boolean): FnLayout {
  return V
    ? {
        V, hx: 70, kY: 168, hY: 310, hW: 940,
        S: { x: 70, y: 560, w: 940, h: 840 },
        foot: { x: 70, y: 1420, w: 940, h: 16 },
      }
    : {
        V, hx: 80, kY: 150, hY: 270, hW: 820,
        S: { x: 980, y: 140, w: 860, h: 760 },
        foot: { x: 80, y: 900, w: 1760, h: 14 },
      }
}

function dayPlayer(
  ctx: C, x: number, y: number, w: number, h: number,
  sound: { title: string; artists: string; img: Img | null; env: Float32Array | null },
  t: number, total: number, V: boolean,
) {
  box(ctx, x, y, w, h, INK, RED, 6, 3)
  const pad = 12
  const s = h - pad * 2
  cover(ctx, sound.img, x + pad, y + pad, s, 2)
  const bars = 5
  const bw = V ? 9 : 8
  const gap = V ? 6 : 5
  const eqW = bars * bw + (bars - 1) * gap
  const ex = x + w - pad - eqW
  const eh = s * 0.62
  const ey = y + pad + 8 + eh
  const f = Math.floor(t * 30)
  ctx.fillStyle = YELLOW
  for (let i = 0; i < bars; i++) {
    const v = sound.env ? sound.env[Math.max(0, Math.min(sound.env.length - 1, f - i * 2))] : 0.35
    const wob = 0.55 + 0.45 * Math.abs(Math.sin(i * 1.7 + t * 9))
    const bh = Math.max(4, eh * Math.min(1, v * wob * 1.15))
    ctx.fillRect(ex + i * (bw + gap), ey - bh, bw, bh)
  }
  const tx = x + pad + s + 16
  const tw = ex - 14 - tx
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = YELLOW
  ctx.font = MONO(V ? 16 : 14)
  spaced(ctx, 'SUENA', tx, y + pad + (V ? 22 : 18), 3)
  ctx.fillStyle = '#fff'
  ctx.fillText(fit(ctx, sound.title.toUpperCase(), HEAD, tw, V ? 26 : 22, 13), tx, y + (V ? 62 : 52))
  ctx.fillStyle = 'rgba(255,255,255,0.72)'
  ctx.font = MONO(V ? 18 : 16)
  ctx.fillText(fit(ctx, sound.artists, (z) => MONO(z), tw, V ? 18 : 16, 11), tx, y + (V ? 92 : 78))
  const by = y + h - pad - 6
  const bwid = x + w - pad - tx
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fillRect(tx, by, bwid, 6)
  ctx.fillStyle = RED
  ctx.fillRect(tx, by, bwid * clamp(t / Math.max(0.01, total)), 6)
}

function daySlashDate(iso: string, es: boolean): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return iso
  return es ? `${m[3]}/${m[2]}/${m[1]}` : `${m[2]}/${m[3]}/${m[1]}`
}

const STAMP = (s: number) => `400 ${Math.round(s)}px 'Bebas Neue', 'Arial Black', sans-serif`

export function dayStampLines(es: boolean, iso: string): string[] {
  return es
    ? ['EL', 'BREAKBEAT', 'DEL DIA', daySlashDate(iso, true)]
    : ['THE', 'BREAKBEAT', 'OF THE DAY', daySlashDate(iso, false)]
}

/** Agujeros estables: el mismo píxel no cambia entre fotogramas. */
function distressStamp(ctx: C, W: number, H: number) {
  const img = ctx.getImageData(0, 0, W, H)
  const d = img.data
  const orig = new Uint8ClampedArray(d)
  const stride = W * 4
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      const i = y * stride + x * 4
      if (orig[i] < 150) continue
      const n = hash(x, y)
      const n2 = hash(Math.floor(x / 3), Math.floor(y / 3))
      const edge = orig[i - 8] < 80 || orig[i + 8] < 80 || orig[i - stride * 2] < 80 || orig[i + stride * 2] < 80
      if ((edge && n < 0.42) || (!edge && n2 > 0.97 && n > 0.6)) {
        d[i] = d[i + 1] = d[i + 2] = 0
      }
    }
  }
  ctx.putImageData(img, 0, 0)
}

let stampCache: { key: string; canvas: HTMLCanvasElement } | null = null

function punkStamp(ctx: C, W: number, H: number, lines: string[]) {
  const key = `${W}x${H}|${lines.join('|')}`
  if (!stampCache || stampCache.key !== key) {
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const g = canvas.getContext('2d')
    if (!g) return
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    const pad = Math.round(W * (H > W ? 0.026 : 0.04))
    const maxW = W - pad * 2
    let size = 200
    g.font = STAMP(size)
    let widest = 1
    for (const line of lines) widest = Math.max(widest, g.measureText(line).width)
    size = Math.min(H * 0.28, size * (maxW / Math.max(1, widest)))
    g.font = STAMP(size)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.miterLimit = 2
    g.lineWidth = Math.max(2, size * 0.05)
    g.strokeStyle = '#fff'
    g.fillStyle = '#fff'
    const lineH = size * 0.86
    const gap = size * 0.02
    const block = lineH * lines.length + gap * (lines.length - 1)
    let y = (H - block) / 2 + lineH / 2
    for (const line of lines) {
      g.strokeText(line, W / 2, y)
      g.fillText(line, W / 2, y)
      y += lineH + gap
    }
    distressStamp(g, W, H)
    stampCache = { key, canvas }
  }
  ctx.drawImage(stampCache.canvas, 0, 0)
}

function dayPunkTitle(ctx: C, W: number, H: number, es: boolean, iso: string) {
  punkStamp(ctx, W, H, dayStampLines(es, iso))
}

const MONTH_NAMES_ES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE']
const MONTH_NAMES_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']

/** «NOVIEMBRE» / «NOVEMBER» a partir del día 1 del artículo (`YYYY-MM-01`). */
export function monthStampName(from: string, es: boolean): string {
  const m = /^(\d{4})-(\d{2})/.exec(from)
  const i = m ? Number(m[2]) - 1 : -1
  const names = es ? MONTH_NAMES_ES : MONTH_NAMES_EN
  return names[i] || ''
}

/**
 * El mismo sello negro del día y del mes de octubre en Instagram:
 * EL / BREAKBEAT / DEL MES DE / OCTUBRE.
 */
export function monthStampLines(es: boolean, month: string): string[] {
  return es
    ? ['EL', 'BREAKBEAT', 'DEL MES DE', month]
    : ['THE', 'BREAKBEAT', 'OF THE MONTH', month]
}

export const MONTH_TITLE = 6
export const MONTH_CARD = 10
export const MONTH_RUN = 36
export const MONTH_OUTRO = 18
export const MONTH_MAX = 20

export type MonthAudioSlot = { i: number; at: number; seconds: number; echo?: number }

/**
 * Minuto y medio del mes. El nº 1 suena en el sello y en su ficha, y otra vez
 * al cierre (el selector no se abre dos veces: `echo`). En la tira, tres
 * ganchos: el 4 mientras pasan 4–9, el 10 mientras 10–15, el 16 mientras 16–20.
 * Si ese puesto no tiene preview, el siguiente del mismo tramo.
 */
export function monthReelPlan(n: number, audible: (i: number) => boolean) {
  const count = Math.max(0, Math.min(MONTH_MAX, Math.floor(n)))
  const leaders = Math.min(3, count)
  const rest = count - leaders
  const run = rest > 0 ? MONTH_RUN : 0
  const total = MONTH_TITLE + leaders * MONTH_CARD + run + MONTH_OUTRO
  const runFrom = MONTH_TITLE + leaders * MONTH_CARD
  const outroAt = total - MONTH_OUTRO
  const slots: MonthAudioSlot[] = []
  let head = false
  if (leaders > 0 && audible(0)) {
    slots.push({ i: 0, at: 0, seconds: MONTH_TITLE + MONTH_CARD })
    head = true
  }
  for (let i = 1; i < leaders; i++) {
    if (!audible(i)) continue
    slots.push({ i, at: MONTH_TITLE + i * MONTH_CARD, seconds: MONTH_CARD })
  }
  const ranges: [number, number][] =
    count >= 20 && leaders === 3
      ? [[3, 9], [9, 15], [15, 20]]
      : (() => {
          const bands = Math.min(3, rest)
          const out: [number, number][] = []
          for (let b = 0; b < bands; b++) {
            out.push([
              leaders + Math.floor((rest * b) / bands),
              leaders + Math.floor((rest * (b + 1)) / bands),
            ])
          }
          return out
        })()
  if (run > 0) {
    const sec = run / Math.max(1, ranges.length)
    ranges.forEach((range, b) => {
      let chosen = -1
      for (let i = range[0]; i < range[1] && i < count; i++) {
        if (audible(i)) {
          chosen = i
          break
        }
      }
      if (chosen < 0) return
      slots.push({ i: chosen, at: runFrom + b * sec, seconds: sec })
    })
  }
  if (head) slots.push({ i: 0, at: outroAt, seconds: MONTH_OUTRO, echo: 0 })
  return { count, leaders, rest, run, total, runFrom, outroAt, slots }
}

export type MonthCard = { title: string; artists: string; img: Img | null }
export type MonthAnim = {
  es: boolean
  month: string
  cards: MonthCard[]
  sound: {
    env: Float32Array | null
    cues: { a: number; b: number; title: string; artists: string; img: Img | null }[]
  } | null
}

function monthBar(ctx: C, W: number, es: boolean, month: string, V: boolean) {
  const h = V ? 64 : 56
  ctx.fillStyle = YELLOW
  ctx.fillRect(0, 0, W, h)
  ctx.fillStyle = INK
  ctx.font = MONO(V ? 22 : 20)
  ctx.textBaseline = 'middle'
  spaced(ctx, es ? `EL BREAKBEAT DEL MES DE ${month}` : `THE BREAKBEAT MONTH OF ${month}`, W / 2, h / 2, 3, 'center')
  hazard(ctx, h, 22, W)
  return h + 22
}

function monthCaption(ctx: C, x: number, y: number, w: number, title: string, artists: string, V: boolean) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = INK
  ctx.fillText(fit(ctx, title.toUpperCase(), HEAD, w, V ? 42 : 32, 16), x + w / 2, y + (V ? 48 : 36))
  ctx.fillStyle = MUTED
  ctx.font = MONO(V ? 22 : 18)
  ctx.fillText(fit(ctx, artists, (z) => MONO(z), w, V ? 22 : 18, 12), x + w / 2, y + (V ? 88 : 68))
}

export function animMonth(ctx: C, W: number, H: number, d: MonthAnim, t: number) {
  const V = H > W
  const es = d.es
  const plan = monthReelPlan(d.cards.length, () => false)
  const L = dayLayout(V)
  const scenes: { k: 'title' | 'card' | 'run' | 'outro'; a: number; b: number; i: number }[] = [
    { k: 'title', a: 0, b: MONTH_TITLE, i: 0 },
  ]
  for (let i = 0; i < plan.leaders; i++) {
    scenes.push({ k: 'card', a: MONTH_TITLE + i * MONTH_CARD, b: MONTH_TITLE + (i + 1) * MONTH_CARD, i })
  }
  if (plan.rest > 0) scenes.push({ k: 'run', a: plan.runFrom, b: plan.runFrom + plan.run, i: 0 })
  scenes.push({ k: 'outro', a: plan.outroAt, b: plan.total, i: 0 })
  const total = plan.total
  const found = scenes.findIndex((s) => t >= s.a && t < s.b)
  const sc = scenes[found === -1 ? scenes.length - 1 : found]
  const lt = t - sc.a

  if (sc.k === 'title') {
    punkStamp(ctx, W, H, monthStampLines(es, d.month))
    return
  }

  paper(ctx, W, H, '#ece2cf')
  const top0 = monthBar(ctx, W, es, d.month, V)
  const F = L.foot

  ctx.save()
  if (sc.k === 'card') {
    const card = d.cards[sc.i]
    if (card) {
      const capH = V ? 120 : 96
      const bottom = F.y - 16
      if (V) {
        const cs = Math.min(820, bottom - top0 - capH - 36)
        const cx = (W - cs) / 2
        const cy = top0 + Math.max(16, (bottom - top0 - cs - capH) / 2)
        cover(ctx, card.img, cx, cy, cs, 8)
        const bw = 168
        const bh = 112
        box(ctx, cx + 16, cy + 16, bw, bh, '#fff', INK, 6, 4)
        ctx.fillStyle = RED
        ctx.font = STAMP(86)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(sc.i + 1).padStart(2, '0'), cx + 16 + bw / 2, cy + 16 + bh / 2)
        monthCaption(ctx, 70, cy + cs + 8, W - 140, card.title, card.artists, true)
      } else {
        const cs = Math.min(640, bottom - top0 - 24)
        const cx = L.S.x + (L.S.w - cs) / 2
        const cy = top0 + Math.max(0, (bottom - top0 - cs) / 2)
        cover(ctx, card.img, cx, cy, cs, 8)
        ctx.fillStyle = RED
        ctx.font = STAMP(140)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(String(sc.i + 1).padStart(2, '0'), 80, top0 + 160)
        ctx.textAlign = 'left'
        ctx.fillStyle = INK
        ctx.fillText(fit(ctx, card.title.toUpperCase(), HEAD, 820, 48, 18), 80, top0 + 250)
        ctx.fillStyle = MUTED
        ctx.font = MONO(22)
        ctx.fillText(fit(ctx, card.artists, (z) => MONO(z), 820, 22, 14), 80, top0 + 300)
      }
    }
  } else if (sc.k === 'run') {
    const x = V ? 48 : 80
    const w = V ? W - 96 : W - 160
    const top = top0 + 12
    const bottom = F.y - 12
    const viewH = bottom - top
    const rowH = V ? 148 : 108
    const travel = Math.max(0, plan.rest * rowH - viewH)
    const off = plan.run > 0 ? travel * (lt / plan.run) : 0
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, top, W, viewH)
    ctx.clip()
    for (let i = 0; i < plan.rest; i++) {
      const y = top + i * rowH - off
      if (y + rowH < top || y > bottom) continue
      const card = d.cards[plan.leaders + i]
      if (!card) continue
      const rank = plan.leaders + i + 1
      const s = rowH - 28
      ctx.fillStyle = RED
      ctx.font = STAMP(V ? 64 : 48)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(rank).padStart(2, '0'), x, y + rowH / 2)
      const numW = V ? 108 : 88
      cover(ctx, card.img, x + numW, y + (rowH - s) / 2, s, 3)
      const tx = x + numW + s + 18
      const tw = w - (tx - x)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      ctx.fillStyle = INK
      ctx.fillText(fit(ctx, card.title.toUpperCase(), HEAD, tw, V ? 32 : 26, 14), tx, y + rowH * 0.42)
      ctx.fillStyle = MUTED
      ctx.font = MONO(V ? 20 : 16)
      ctx.fillText(fit(ctx, card.artists, (z) => MONO(z), tw, V ? 20 : 16, 12), tx, y + rowH * 0.7)
    }
    ctx.restore()
  } else {
    const n = plan.count
    const shown = d.cards.slice(0, Math.min(3, n))
    const top = top0 + 8
    const bottom = F.y - 16
    const lineH = V ? 120 : 90
    const gap = V ? 36 : 24
    const roomW = V ? W - 140 : W - 200
    const roomH = bottom - top - lineH - gap
    const s = Math.max(80, Math.min(Math.floor((roomW - gap * (shown.length - 1)) / Math.max(1, shown.length)), roomH))
    const rowW = s * shown.length + gap * Math.max(0, shown.length - 1)
    const x0 = (W - rowW) / 2
    const y0 = top + Math.max(0, (roomH - s) / 2)
    shown.forEach((card, i) => {
      cover(ctx, card.img, x0 + i * (s + gap), y0, s, 8)
    })
    const line = n <= 1
      ? (es ? 'EN LA WEB' : 'ON THE SITE')
      : (es ? `LOS ${n}, EN LA WEB` : `THE ${n}, ON THE SITE`)
    const ly = y0 + s + gap
    box(ctx, V ? 70 : 80, ly, V ? W - 140 : W - 160, lineH, '#fff', INK, 6, 4)
    ctx.fillStyle = RED
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(fit(ctx, line, HEAD, (V ? W - 140 : W - 160) - 40, V ? 42 : 32, 16), W / 2, ly + lineH / 2)
  }
  ctx.restore()

  for (const s of scenes.slice(0, -1)) {
    const p = (t - (s.b - 0.28)) / 0.55
    if (p <= 0 || p >= 1) continue
    const x = -W * 0.6 + W * 2.2 * ease(p)
    ctx.fillStyle = RED
    ctx.beginPath()
    ctx.moveTo(x, V ? 86 : 78)
    ctx.lineTo(x + W * 0.45, V ? 86 : 78)
    ctx.lineTo(x + W * 0.25, H)
    ctx.lineTo(x - W * 0.2, H)
    ctx.closePath()
    ctx.fill()
  }

  ctx.fillStyle = PAPER2
  ctx.fillRect(F.x, F.y, F.w, F.h)
  ctx.fillStyle = RED
  ctx.fillRect(F.x, F.y, F.w * clamp(t / total), F.h)
  ctx.lineWidth = 3
  ctx.strokeStyle = INK
  ctx.strokeRect(F.x + 1.5, F.y + 1.5, F.w - 3, F.h - 3)

  const cue = d.sound?.cues.find((c) => t >= c.a && t < c.b)
  if (d.sound && cue) {
    const py = F.y + F.h + (V ? 22 : 16)
    const pH = V ? 132 : 110
    dayPlayer(ctx, F.x, py, F.w, pH, { ...cue, env: d.sound.env }, t, total, V)
  }
}

export function animDay(ctx: C, W: number, H: number, d: DayAnim, t: number) {
  const V = H > W
  const es = d.es
  const L = dayLayout(V)
  const n = d.cards.length
  const cardSec = dayCardSeconds(n)
  const scenes = dayScenes(n, cardSec)
  const total = scenes[scenes.length - 1]?.b ?? DAY_TITLE + DAY_INTRO + DAY_OUTRO
  const found = scenes.findIndex((s) => t >= s.a && t < s.b)
  const si = found === -1 ? scenes.length - 1 : found
  const sc = scenes[si]
  const lt = t - sc.a
  const dur = sc.b - sc.a

  if (sc.k === 'title') {
    dayPunkTitle(ctx, W, H, es, d.iso)
    return
  }

  paper(ctx, W, H, '#ece2cf')
  const tense = dayReelTense(d.iso, es)
  const pickCount = d.selection ? Math.max(d.pickCount, n) : 0
  const cut = d.selection && pickCount > n
  const dayLead = tense.today
    ? (es ? 'LANZAMIENTOS DE HOY' : "TODAY'S RELEASES")
    : (es ? `SALIERON EL ${tense.when}` : `OUT ON ${tense.when}`)
  const ticker = [
    dayLead,
    d.date,
    d.selection ? (es ? 'SELECCIÓN OPTIMAL BREAKS' : 'OPTIMAL BREAKS SELECTION') : (es ? 'NOVEDADES' : 'NEW RELEASES'),
    '',
  ].join(' · ')
  ctx.fillStyle = YELLOW
  ctx.fillRect(0, 0, W, V ? 64 : 56)
  ctx.fillStyle = INK
  ctx.font = MONO(V ? 22 : 20)
  ctx.textBaseline = 'middle'
  const fw = spaced(ctx, ticker, -1e5, -1000, 4) + 4
  let fx = -((t * 140) % fw)
  while (fx < W) {
    spaced(ctx, ticker, fx, V ? 32 : 28, 4)
    fx += fw
  }
  hazard(ctx, V ? 64 : 56, 22, W)

  ctx.save()
  if (sc.k === 'intro') {
    const hero = d.cards[0]
    const top = V ? 112 : 100
    const bottom = L.foot.y - 20
    const count = Math.max(d.outCount, n)
    if (V) {
      const cs = Math.min(520, Math.floor((bottom - top) * 0.34))
      const cx = (W - cs) / 2
      cover(ctx, hero?.img ?? null, cx, top, cs, 8)
      const y2 = top + cs + 20
      dayOpeningList(ctx, 70, y2, 940, Math.max(220, bottom - y2), es, count, d.cards, false, tense, d.selection, pickCount)
    } else {
      const cs = Math.min(520, bottom - top)
      const cy = top + Math.max(0, (bottom - top - cs) / 2)
      cover(ctx, hero?.img ?? null, 80, cy, cs, 8)
      dayOpeningList(ctx, 80 + cs + 28, top, W - 188 - cs, bottom - top, es, count, d.cards, true, tense, d.selection, pickCount)
    }
  } else if (sc.k === 'card') {
    const card = d.cards[sc.i]
    // La cortinilla roja acaba justo en el corte: la ficha entra ya a medias, sin papel vacío.
    const la = lt + 0.3
    if (card) {
      fnHeader(
        ctx, L, la,
        n <= 1
          ? (d.selection ? (es ? 'SELECCIÓN' : 'THE PICK') : (tense.today ? (es ? 'HOY' : 'TODAY') : tense.when))
          : `${String(sc.i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`,
        card.title,
        card.artists,
        RED,
      )
      const capH = V ? 118 : 86
      const S = L.S
      const top = V ? 530 : S.y
      const bottom = L.foot.y - (V ? 20 : 16) - capH
      daySpoken(
        ctx,
        V ? L.hx : 80,
        bottom + 8,
        V ? L.hW : W - 160,
        capH - 8,
        es
          ? (cut
            ? `ESTE ES EL ${dayOrdinal(sc.i + 1, true)} DE LOS ${n} MÁS VOTADOS`
            : d.selection && n > 1
              ? `ESTE ES EL ${dayOrdinal(sc.i + 1, true)} DE LOS ${n} SELECCIONADOS`
              : `ESTE ES EL ${dayOrdinal(sc.i + 1, true)} DE LOS ${n}`)
          : (cut
            ? `THIS IS THE ${dayOrdinal(sc.i + 1, false)} OF THE ${n} MOST SAVED`
            : d.selection && n > 1
              ? `THIS IS THE ${dayOrdinal(sc.i + 1, false)} OF THE ${n} SELECTED`
              : `THIS IS THE ${dayOrdinal(sc.i + 1, false)} OF THE ${n}`),
        es
          ? (cut
            ? `DE LOS ${pickCount} SELECCIONADOS · ${Math.max(d.outCount, n)} ${tense.today ? 'HOY' : `EL ${tense.when}`}`
            : (tense.today ? `DE LOS ${Math.max(d.outCount, n)} QUE SALEN HOY` : `DE LOS ${Math.max(d.outCount, n)} DEL ${tense.when}`))
          : (cut
            ? `OF THE ${pickCount} WE PICKED · ${Math.max(d.outCount, n)} ${tense.today ? 'TODAY' : tense.when}`
            : (tense.today ? `OF THE ${Math.max(d.outCount, n)} OUT TODAY` : `OF THE ${Math.max(d.outCount, n)} FROM ${tense.when}`)),
      )
      const cs = Math.min(V ? L.hW : Math.min(760, S.w - 16), bottom - top)
      const cx = V ? (W - cs) / 2 : S.x + (S.w - cs) / 2
      const cy = V ? top : S.y + Math.max(0, (Math.min(S.h, bottom - S.y) - cs) / 2)
      pop(ctx, ph(la, 0.15, 0.45), cx + cs / 2, cy + cs / 2, () => {
        const s = 1 + 0.035 * beatPulse(t)
        ctx.save()
        ctx.translate(cx + cs / 2, cy + cs / 2)
        ctx.scale(s, s)
        ctx.translate(-(cx + cs / 2), -(cy + cs / 2))
        cover(ctx, card.img, cx, cy, cs, 8)
        ctx.restore()
        if (card.label) {
          ctx.font = MONO(V ? 22 : 20)
          const lab = card.label.toUpperCase()
          const tw = ctx.measureText(lab).width + 36
          const lx = cx
          const ly = cy + cs - 64
          box(ctx, lx, ly, Math.min(tw, cs - 24), 52, '#fff', INK, 5, 3)
          ctx.fillStyle = INK
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.fillText(fit(ctx, lab, (z) => MONO(z), Math.min(tw, cs - 24) - 28, V ? 22 : 20, 12), lx + 16, ly + 26)
        }
      }, (hash(sc.i, 6) - 0.5) * 0.25)
    }
  } else {
    const top = V ? 118 : 108
    const x = V ? 70 : 80
    const w = V ? 940 : 1760
    const bottom = L.foot.y - 20
    const covers = d.rest.slice(0, 8)
    const pw = V ? 840 : 1680
    if (!covers.length) {
      dayEndPoster(ctx, 120, top, pw, bottom - top, es, tense, false, pickCount, n)
    } else {
      // Cartel y fila juntos, centrados en el hueco: sin franja vacía entre los dos.
      const stripH = V ? 150 : 108
      const gap = V ? 40 : 24
      const room = Math.max(160, bottom - top - stripH - gap)
      const ph0 = dayEndPoster(ctx, 120, top, pw, room, es, tense, true, pickCount, n)
      const gy = top + Math.max(0, (bottom - top - ph0 - gap - stripH) / 2)
      dayEndPoster(ctx, 120, gy - 4, pw, ph0 + 8, es, tense, false, pickCount, n)
      const sy = gy + ph0 + gap
      ctx.fillStyle = RED
      ctx.font = MONO(V ? 18 : 16)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      spaced(ctx, es ? 'Y EL RESTO DEL DÍA' : 'AND THE REST OF THE DAY', x + w / 2, sy + (V ? 16 : 14), 3, 'center')
      dayOutroRow(ctx, covers, x, sy + (V ? 26 : 22), w, stripH - (V ? 30 : 26), lt)
    }
  }
  ctx.restore()

  for (const s of scenes.slice(0, -1)) {
    const p = (t - (s.b - 0.28)) / 0.55
    if (p <= 0 || p >= 1) continue
    const x = -W * 0.6 + W * 2.2 * ease(p)
    ctx.fillStyle = RED
    ctx.beginPath()
    ctx.moveTo(x, V ? 100 : 86)
    ctx.lineTo(x + W * 0.45, V ? 100 : 86)
    ctx.lineTo(x + W * 0.25, H)
    ctx.lineTo(x - W * 0.2, H)
    ctx.closePath()
    ctx.fill()
  }

  const F = L.foot
  ctx.fillStyle = PAPER2
  ctx.fillRect(F.x, F.y, F.w, F.h)
  ctx.fillStyle = RED
  ctx.fillRect(F.x, F.y, F.w * clamp(t / total), F.h)
  ctx.lineWidth = 3
  ctx.strokeStyle = INK
  ctx.strokeRect(F.x + 1.5, F.y + 1.5, F.w - 3, F.h - 3)

  const cue = d.sound?.cues.find((c) => t >= c.a && t < c.b)
  if (d.sound && cue) {
    const py = F.y + F.h + (V ? 22 : 16)
    const pH = V ? 132 : 110
    dayPlayer(ctx, F.x, py, F.w, pH, { ...cue, env: d.sound.env }, t, total, V)
  } else {
    obHeader(ctx, F.x, F.y + (V ? 86 : 56), V ? 40 : 30)
    ctx.font = MONO(V ? 20 : 16)
    ctx.fillStyle = MUTED
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    spaced(ctx, dayLead, F.x, F.y + (V ? 126 : 90), 3)
  }
}
