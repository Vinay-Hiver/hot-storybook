// Accuracy audit of captures in samples/audit/*.json: colours, typography, text wrapping, spacing, radii.
// Run: node tools/audit/report.mjs [name-filter]
import fs from 'node:fs'
import * as hb from 'harfbuzzjs'
import { loadFonts, layoutText } from '../../extension/lib/figma-text.js'
const tokens = JSON.parse(fs.readFileSync('extension/lib/tokens.json', 'utf8'))
const ab = (w) => { const b = fs.readFileSync(`extension/fonts/inter-${w}.ttf`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
const fonts = loadFonts(hb, { 400: ab(400), 500: ab(500), 600: ab(600) })
const SPACING = new Set([0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 80, 96, 120, 128, 144, 160, 192, 256, 320, 384])
const RADII = new Set([0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 48, 64, 80, 96, 120, 128, 144])
const toks = Object.entries(tokens.colors).map(([n, c]) => ({ n, ...c.color }))
const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
const nearest = (c) => toks.map((t) => ({ n: t.n, d: Math.max(Math.abs(t.r - c.r), Math.abs(t.g - c.g), Math.abs(t.b - c.b)) * 255 })).sort((a, b) => a.d - b.d)[0]
const bump = (m, k, extra) => { const e = m.get(k) ?? { n: 0, where: new Set() }; e.n++; if (extra && e.where.size < 3) e.where.add(extra); m.set(k, e) }
const top = (m, n = 12) => [...m].sort((a, b) => b[1].n - a[1].n).slice(0, n)
const filter = process.argv[2] || ''
const files = fs.readdirSync('samples/audit').filter((f) => f.endsWith('.json') && f.includes(filter))
if (!files.length) { console.log('No captures in samples/audit/. Capture first (see tools/audit/serve.mjs).'); process.exit(0) }

const A = { nodes: 0, frames: 0, texts: 0, ds: new Map(), icons: 0, col: { tok: 0, raw: 0, alpha: 0 }, rawCols: new Map(), alphaCols: new Map(), unstyled: new Map(), styled: 0, lhShift: new Map(), ls: new Map(), deco: 0, wrapBad: [], widthBad: [], pad: new Map(), radius: new Map(), frac: 0, dsDropped: new Map() }
function colour(c, role, where) {
  if (!c) return
  if (c.tk) { A.col.tok++; return }
  if (c.a < 1) { A.col.alpha++; bump(A.alphaCols, `${hex(c)} @${c.a} (${role})`, where); return }
  A.col.raw++; const nr = nearest(c); bump(A.rawCols, `${hex(c)} (${role}) ~ ${nr.n} Δ${nr.d.toFixed(1)}`, where)
}
function text(n, where) {
  A.texts++
  colour(n.color, 'text', where)
  const key = `${n.size}px/${n.weight}/lh${n.lhDom}`
  if (!n.style) bump(A.unstyled, key, `"${n.lines[0].slice(0, 24)}"`); else { A.styled++; if (n.lhDom !== n.lh) bump(A.lhShift, `${n.style}: page ${n.lhDom} vs DS ${n.lh}`, `"${n.lines[0].slice(0, 24)}"`) }
  if (n.ls) bump(A.ls, `${n.ls}px`, `"${n.lines[0].slice(0, 24)}"`)
  if (n.deco) A.deco++
  const base = { fonts, weight: n.weight, fontSize: n.size, lineHeight: n.lh, blobBase: 0, fontMeta: { key: {} } }
  const joined = n.lines.join(' ')
  if (n.lines.length === 1) {
    const w = layoutText({ ...base, text: joined }).size.x
    if (Math.abs(w - n.w) > 1) A.widthBad.push(`${n.w.toFixed(1)} page vs ${w.toFixed(1)} Figma  "${joined.slice(0, 30)}"`)
  } else {
    const lines = layoutText({ ...base, text: joined, width: Math.ceil(n.w) + 2 }).derivedTextData.baselines.length
    if (lines !== n.lines.length) A.wrapBad.push(`${n.lines.length} lines on page vs ${lines} in Figma  "${joined.slice(0, 40)}"`)
  }
}
function visit(n, parent, path) {
  A.nodes++
  for (const k of ['x', 'y', 'w', 'h']) if (n[k] !== undefined && Math.abs(n[k] - Math.round(n[k])) > 0.01) { A.frac++; break }
  const where = path
  if (n.t === 'text') return text(n, where)
  if (n.t === 'icon') { A.icons++; return }
  if (n.t === 'ds') {
    bump(A.ds, n.ds)
    const lost = n.kids.filter((k) => k.t === 'frame').length
    if (lost) bump(A.dsDropped, `${n.ds}: ${lost} inner frame(s) not rebuilt`, where)
    return
  }
  A.frames++
  colour(n.fill, 'fill', where); colour(n.stroke, 'stroke', where)
  const rs = Array.isArray(n.radius) ? n.radius : [n.radius]
  for (const r of rs) if (!RADII.has(Math.round(r * 100) / 100) && r < 999) bump(A.radius, `${r}px`, where)
  const ks = n.kids.filter((k) => k.w > 0 || k.t === 'text')
  if (ks.length && n.t === 'frame' && n.w < 1400) {
    const pads = { left: Math.min(...ks.map((k) => k.x)), top: Math.min(...ks.map((k) => k.y)), right: n.w - Math.max(...ks.map((k) => k.x + k.w)), bottom: n.h - Math.max(...ks.map((k) => k.y + k.h)) }
    for (const [side, v] of Object.entries(pads)) { const b = Math.round(v * 100) / 100; if (b > 0 && !SPACING.has(b)) bump(A.pad, `${side} ${b}px`, `${n.name} ${n.w}x${n.h}`) }
  }
  for (const k of n.kids) visit(k, n, `${path}>${n.name}`)
}
for (const f of files) { const d = JSON.parse(fs.readFileSync('samples/audit/' + f, 'utf8')); for (const s of d.screens ?? [d]) visit(s, null, s.name) }

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0) + '%'
const list = (m, n) => top(m, n).map(([k, e]) => `  - ${k}  ×${e.n}${e.where.size ? '  e.g. ' + [...e.where].join(' | ') : ''}`).join('\n') || '  (none)'
const cTot = A.col.tok + A.col.raw + A.col.alpha
console.log(`# Audit of ${files.length} capture file(s): ${A.nodes} nodes (${A.frames} frames, ${A.texts} texts, ${A.icons} icons, ${[...A.ds.values()].reduce((a, e) => a + e.n, 0)} DS components)\n`)
console.log(`## Colours: ${A.col.tok}/${cTot} linked to DS variables (${pct(A.col.tok, cTot)}); ${A.col.raw} raw opaque, ${A.col.alpha} semi-transparent`)
console.log('Raw opaque (nearest DS token):\n' + list(A.rawCols, 15)); console.log('Semi-transparent:\n' + list(A.alphaCols, 10))
console.log(`\n## Typography: ${A.styled}/${A.texts} texts linked to a DS style (${pct(A.styled, A.texts)})`)
console.log('No DS style for:\n' + list(A.unstyled, 12)); console.log('Line height differs from the DS style (text is shifted to keep the first line):\n' + list(A.lhShift, 10))
console.log(`Letter-spacing not carried over: ${[...A.ls.values()].reduce((a, e) => a + e.n, 0)} text(s)${A.ls.size ? '\n' + list(A.ls, 5) : ''}; text-decoration not carried over: ${A.deco}`)
console.log(`\n## Text fit (HarfBuzz layout with Figma's Inter): ${A.widthBad.length} single-line width mismatches, ${A.wrapBad.length} wrapping mismatches`)
console.log(A.widthBad.slice(0, 8).map((s) => '  - ' + s).join('\n')); console.log(A.wrapBad.slice(0, 8).map((s) => '  - ' + s).join('\n'))
console.log(`\n## Spacing: paddings (frame edge to content) off the spacing scale: ${[...A.pad.values()].reduce((a, e) => a + e.n, 0)}\n` + list(A.pad, 15))
console.log(`\n## Radii off the token scale: ${[...A.radius.values()].reduce((a, e) => a + e.n, 0)}\n` + list(A.radius, 8))
console.log(`\n## Geometry: ${A.frac} nodes have fractional x/y/w/h`)
console.log(`\n## DS components: ${[...A.ds].map(([k, e]) => `${k} ×${e.n}`).join(', ') || 'none'}\nInner frames dropped inside components:\n` + list(A.dsDropped, 10))
