// Renders every exercise figure (start, middle, end) into one HTML page for visual review.
// Usage: node scripts/render-figures.mjs [out.html]
import { writeFile } from 'node:fs/promises'
import { FIGURE_IDS, figureFor, figureLayers, poseAt, traceOf, viewBox } from '../src/lib/exerciseFigures.ts'

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
const r = (n) => Math.round(n * 10) / 10
function shape(s) {
  if (s.t === 'line') return `<line x1="${r(s.a[0])}" y1="${r(s.a[1])}" x2="${r(s.b[0])}" y2="${r(s.b[1])}" stroke-width="${s.w}" class="${s.c}"/>`
  if (s.t === 'path') return `<path d="${s.d}" stroke-width="${s.w}" class="${s.c}"/>`
  if (s.t === 'circle') return `<circle cx="${r(s.p[0])}" cy="${r(s.p[1])}" r="${s.r}" class="${s.c}"/>`
  if (s.t === 'rect') return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="2" class="${s.c}"/>`
  return `<text x="${r(s.p[0])}" y="${r(s.p[1])}" class="${s.c}">${esc(s.s)}</text>`
}
function svg(fig, t) {
  const L = figureLayers(fig, poseAt(fig, t), t, traceOf(fig))
  return `<svg viewBox="${viewBox(fig)}" class="fig">${[...L.back, ...L.body].map(shape).join('')}<g class="fig-glow">${L.target.map(shape).join('')}</g>${L.target.map(shape).join('')}${L.front.map(shape).join('')}${L.guide.map(shape).join('')}</svg>`
}
const css = await import('node:fs').then((fs) => fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8'))
const figCss = css.slice(css.indexOf('/* exercise-figure */'), css.indexOf('/* /exercise-figure */'))
const html = `<!doctype html><meta charset="utf-8"><style>
body{font-family:system-ui;margin:0} .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.cell{border:1px solid #ddd;border-radius:10px;padding:6px} .cell h4{margin:0 0 4px;font-size:11px}
.row{display:flex;gap:2px} .row svg{width:33%;height:auto}
${figCss}</style><div class="grid">${FIGURE_IDS.map((id) => {
  const fig = figureFor(id)
  return `<div class="cell"><h4>${id}</h4><div class="row">${svg(fig, 0)}${svg(fig, .5)}${svg(fig, 1)}</div></div>`
}).join('')}</div>`
const out = process.argv[2] ?? '/tmp/four-by-four-figures.html'
await writeFile(out, html)
console.log(out)
