// Renders every exercise figure (start, middle, end) into one HTML page for visual review.
// Usage: node scripts/render-figures.mjs [out.html]
import { readFile, writeFile } from 'node:fs/promises'
import { EXERCISE_NAMES } from '../src/i18n/exerciseNames.ts'
import { EXERCISE_GUIDES_KO } from '../src/i18n/exerciseGuides.ts'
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
const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8')
const inset = await readFile(new URL('../src/assets/row-back.svg', import.meta.url), 'utf8')
const figCss = css.slice(css.indexOf('/* exercise-figure */'), css.indexOf('/* /exercise-figure */'))
function card(id) {
  const fig = figureFor(id), cue = EXERCISE_GUIDES_KO[id]
  const frames = ['시작', '중간', '끝'].map((label, i) => `<figure>${svg(fig, i / 2)}<figcaption>${label}</figcaption></figure>`).join('')
  return `<article><h3>${esc(EXERCISE_NAMES[id])}</h3><div class="row">${frames}</div>
    <p><b>주동근</b> ${esc(cue.target)}</p><p><b>척추</b> ${esc(cue.spine)}</p><p><b>관절</b> ${esc(cue.joint)}</p>
    ${fig.backInset ? `<div class="inset">${inset}<span>뒤에서 본 모습<br>① 등 상부 · ② 광배근</span></div>` : ''}</article>`
}
const days = [1, 2, 3, 4]
const html = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>기본 근력 운동 자세 검토</title><style>
body{font-family:var(--font-sans,system-ui),sans-serif;margin:0;color:var(--foreground,#202a25)}
label{display:inline-block;margin:0 10px 8px 0;font-weight:650;cursor:pointer}input{accent-color:var(--primary,#226940)}
.grid{display:none;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:10px}
${days.map(d => `#day${d}:checked ~ .d${d}{display:grid}`).join('')}
article{border:1px solid var(--border,#ddd);border-radius:var(--radius,12px);padding:16px;background:var(--card,#fff)} h3{margin:0 0 6px;font-size:15px}
.row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.row figure{margin:0;align-self:end;text-align:center}.row svg{width:100%;height:auto}
figcaption,.inset span{font-size:12px;color:var(--muted-foreground,#526158)}p{font-size:13px;margin:5px 0 0;line-height:1.45}p b{margin-right:4px}.inset{display:flex;align-items:center;gap:8px}.inset svg{width:84px}
${figCss}</style>${days.map(d => `<input type="radio" name="day" id="day${d}"${d === 1 ? ' checked' : ''}><label for="day${d}">Day ${d}</label>`).join('')}
${days.map(d => `<section class="grid d${d}" aria-label="Day ${d}">${FIGURE_IDS.filter(id => id.startsWith(`d${d}-`)).map(card).join('')}</section>`).join('')}</html>`
const out = process.argv[2] ?? '/tmp/four-by-four-figures.html'
await writeFile(out, html)
console.log(out)
