#!/usr/bin/env node
// ============================================
// OPTIMAL BREAKS — OG del concurso de productores de breakbeat (Parkineo)
// Salida: public/images/opengraph/sections/parkineo-concurso[-en].png (1200×630)
// Tarjeta tipográfica (como charts-catalog): cinta amarilla, papel crema,
// mini clasificación de liga con línea de corte y fases 20 → 10 → 5 → 3 → F.
// No lleva nombres ni votos reales: la tabla es ilustrativa y no caduca.
// Uso: npm run og:concurso
// ============================================

import { readFileSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const OUT_DIR = join(ROOT, 'public', 'images', 'opengraph', 'sections')
const FONTS = join(ROOT, 'node_modules', '@fontsource')

function fontFace(family, dir, weight) {
  const file = join(FONTS, dir, 'files', `${dir}-latin-${weight}-normal.woff2`)
  const b64 = readFileSync(file).toString('base64')
  return `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${b64}) format('woff2');}`
}

const COPY = {
  es: {
    tag: 'Parkineo · Concurso',
    lines: ['Concurso', 'productores', 'breakbeat'],
    prize: 'Tres ganadores, tres sellos',
    labels: 'Dirty Kitchen Rave + Frequency Fusion + Samay',
    phases: 'Fases',
    board: 'Clasificación',
    you: '¿Tu tema?',
    cut: 'Línea de corte',
    votes: 'votos',
    foot: 'Tema inédito · gratis · vota el público',
    url: 'optimalbreaks.com/es/parkineo/concurso',
  },
  en: {
    tag: 'Parkineo · Contest',
    lines: ['Breakbeat', 'producers', 'contest'],
    prize: 'Three winners, three labels',
    labels: 'Dirty Kitchen Rave + Frequency Fusion + Samay',
    phases: 'Phases',
    board: 'Standings',
    you: 'Your track?',
    cut: 'Cut line',
    votes: 'votes',
    foot: 'Unreleased track · free · public vote',
    url: 'optimalbreaks.com/en/parkineo/concurso',
  },
}

// [ancho de la barra del título, % de votos]; la fila 1 es «¿Tu tema?».
const ROWS = [[0, 100], [150, 78], [118, 64], [170, 52], [132, 41], [140, 30]]
const CUT_AFTER = 5

function html(t, fonts) {
  const rows = ROWS.map(([w, pct], i) => {
    const cls = ['row', i === 0 ? 'lead' : '', i >= CUT_AFTER ? 'out' : ''].join(' ')
    const title = i === 0 ? `<span class="you">${t.you}</span>` : `<span class="skel" style="width:${w}px"></span>`
    const row = `<div class="${cls}"><span class="pos">${i + 1}</span><span class="play">▶</span><span class="ttl">${title}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="heart">${i === 0 ? '♥' : '♡'}</span></div>`
    return i === CUT_AFTER - 1 ? `${row}<div class="cut">▲ ${t.cut}</div>` : row
  }).join('')
  const phases = ['20', '10', '5', '3', 'F']
    .map((n, i, all) => `<span class="ph${i === 0 ? ' now' : ''}">${n}</span>${i < all.length - 1 ? '<span class="arr">→</span>' : ''}`)
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:630px;background:#1a1a1a;position:relative;overflow:hidden;font-family:'Courier Prime',monospace;color:#1a1a1a}
.haz{position:absolute;left:0;right:0;height:34px;background:repeating-linear-gradient(-45deg,#f7e733 0 26px,#1a1a1a 26px 52px)}
.top{top:0}.bot{bottom:0}
.card{position:absolute;left:18px;right:18px;top:48px;bottom:74px;background:#e8dcc8;background-image:repeating-linear-gradient(0deg,transparent 0 28px,rgba(0,0,0,.045) 28px 29px);padding:30px 44px;display:flex;gap:36px}
.left{flex:1.05;display:flex;flex-direction:column}
.tag{align-self:flex-start;background:#f7e733;border:3px solid #1a1a1a;padding:5px 12px;font-weight:700;font-size:15px;letter-spacing:3px;text-transform:uppercase}
h1{font-family:Unbounded;font-weight:900;text-transform:uppercase;font-size:60px;line-height:.93;letter-spacing:-2px;margin-top:18px}
h1 .hl{position:relative;display:inline-block;z-index:0}
h1 .hl:before{content:'';position:absolute;left:-6px;right:-6px;bottom:4px;height:32%;background:#f7e733;z-index:-1;transform:rotate(-.4deg)}
.prize{font-family:Unbounded;font-weight:900;text-transform:uppercase;color:#d62828;font-size:24px;margin-top:22px;letter-spacing:.3px}
.labels{font-weight:700;font-size:20px;margin-top:6px}
.phases{display:flex;align-items:center;gap:8px;margin-top:auto}
.phl{font-weight:700;font-size:13px;letter-spacing:2px;text-transform:uppercase;margin-right:6px}
.ph{font-family:Unbounded;font-weight:900;font-size:24px;border:3px dashed #1a1a1a;background:#e8dcc8;min-width:56px;height:48px;display:flex;align-items:center;justify-content:center}
.ph.now{background:#f7e733;border-style:solid;box-shadow:4px 4px 0 #1a1a1a}
.arr{font-family:Unbounded;font-weight:900;font-size:18px}
.right{flex:.95;align-self:center;transform:rotate(1.4deg)}
.board{border:4px solid #1a1a1a;background:#e8dcc8;box-shadow:10px 10px 0 #1a1a1a}
.bh{background:#1a1a1a;color:#e8dcc8;display:flex;justify-content:space-between;padding:8px 14px;font-weight:700;font-size:13px;letter-spacing:2.5px;text-transform:uppercase}
.row{display:flex;align-items:center;gap:10px;padding:7px 12px;border-top:2px solid #1a1a1a}
.bh+.row{border-top:0}
.row.lead{background:#f7e733}
.pos{width:38px;height:38px;border:3px solid #1a1a1a;background:#8db600;display:flex;align-items:center;justify-content:center;font-family:Unbounded;font-weight:900;font-size:17px;flex:none}
.out .pos{background:#d9ccb4}
.play{width:34px;height:34px;border:3px solid #1a1a1a;background:#d62828;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;flex:none}
.ttl{flex:1;min-width:0}
.skel{display:block;height:12px;background:#1a1a1a;opacity:.85}
.you{font-family:Unbounded;font-weight:900;text-transform:uppercase;font-size:16px}
.bar{width:92px;height:13px;border:2px solid #1a1a1a;background:#e8dcc8;position:relative;flex:none}
.bar i{position:absolute;left:0;top:0;bottom:0;background:#d62828}
.heart{width:34px;height:34px;border:3px solid #1a1a1a;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:17px;flex:none;background:#e8dcc8}
.lead .heart{background:#d62828;color:#fff}
.cut{background:#d62828;color:#fff;font-weight:700;font-size:12px;letter-spacing:2.5px;text-transform:uppercase;padding:4px 14px}
.sub{font-weight:700;font-size:15px;letter-spacing:1.5px;text-transform:uppercase;margin-top:16px}
.foot{position:absolute;left:22px;right:22px;bottom:41px;display:flex;justify-content:space-between;font-family:Unbounded;font-weight:700;font-size:15px;color:#f7e733;letter-spacing:.5px}
.foot .brand{text-transform:uppercase}
</style></head><body>
<div class="haz top"></div><div class="haz bot"></div>
<div class="card">
  <div class="left">
    <span class="tag">${t.tag}</span>
    <h1>${t.lines[0]}<br>${t.lines[1]}<br><span class="hl">${t.lines[2]}</span></h1>
    <p class="prize">${t.prize}</p>
    <p class="labels">${t.labels}</p>
    <div class="phases"><span class="phl">${t.phases}</span>${phases}</div>
  </div>
  <div class="right">
    <div class="board"><div class="bh"><span>${t.board}</span><span>${t.votes}</span></div>${rows}</div>
    <p class="sub">${t.foot}</p>
  </div>
</div>
<div class="foot"><span class="brand">Optimal Breaks</span><span>${t.url}</span></div>
</body></html>`
}

async function launchBrowser() {
  const { chromium } = await import('playwright')
  try {
    return await chromium.launch({ channel: 'chrome', headless: true })
  } catch {
    return await chromium.launch({ headless: true })
  }
}

const fonts = [
  fontFace('Unbounded', 'unbounded', 700),
  fontFace('Unbounded', 'unbounded', 900),
  fontFace('Courier Prime', 'courier-prime', 400),
  fontFace('Courier Prime', 'courier-prime', 700),
].join('')

mkdirSync(OUT_DIR, { recursive: true })
const browser = await launchBrowser()
try {
  for (const [lang, t] of Object.entries(COPY)) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
    await page.setContent(html(t, fonts), { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)
    const out = join(OUT_DIR, `parkineo-concurso${lang === 'en' ? '-en' : ''}.png`)
    await page.screenshot({ path: out, type: 'png' })
    await page.close()
    console.log(`✓ ${out}`)
  }
} finally {
  await browser.close()
}
