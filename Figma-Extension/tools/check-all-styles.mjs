// Compares my text layout with Figma's real numbers for every DS text style (figma-measured.json): widths, wrapped heights, baselines.
import fs from 'node:fs'
import * as hb from 'harfbuzzjs'
import { loadFonts, layoutText } from '../extension/lib/figma-text.js'
const ab = (w) => { const b = fs.readFileSync(`extension/fonts/inter-${w}.ttf`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
const fonts = loadFonts(hb, { 400: ab(400), 500: ab(500), 600: ab(600) })
const strs = ['Spike card title (body/md/semibold)', 'Body text in body/sm/regular with the Slate/Text/Body colour, long enough to wrap onto a second line.', 'AVATAR To Wa Ty fi fl 1,200.50 (x) -- WA']
const W = { Regular: 400, Medium: 500, 'Semi Bold': 600 }
const M = JSON.parse(fs.readFileSync('tools/figma-measured.json', 'utf8')); let bad = 0
for (const [n, m] of Object.entries(M)) {
  const base = { fonts, weight: W[m.style], fontSize: m.fs, lineHeight: m.lh, blobBase: 0, fontMeta: { key: {} } }
  const w = strs.map((s) => layoutText({ ...base, text: s }).size.x), h = strs.map((s) => layoutText({ ...base, text: s, width: 288 }).size.y)
  const b = layoutText({ ...base, text: 'H\nH' }).derivedTextData.baselines[1].position.y
  const ok = w.every((x, i) => x === m.w[i]) && h.every((x, i) => x === m.h[i]) && b === m.b2
  if (!ok) { bad++; console.log('MISMATCH', n, { w, wantW: m.w, h, wantH: m.h, b, wantB: m.b2 }) }
}
console.log(bad ? `${bad} of ${Object.keys(M).length} styles differ` : `all ${Object.keys(M).length} styles match Figma (widths, wrapped heights, baselines)`)
