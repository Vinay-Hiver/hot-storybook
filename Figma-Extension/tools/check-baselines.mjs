// Checks the baseline of the first line against baselines measured in real Figma (by flattening text to outlines).
import fs from 'node:fs'
import * as hb from 'harfbuzzjs'
import { loadFonts, layoutText } from '../extension/lib/figma-text.js'
const ab = (w) => { const b = fs.readFileSync(`extension/fonts/inter-${w}.ttf`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
const fonts = loadFonts(hb, { 400: ab(400), 500: ab(500), 600: ab(600) })
const measured = [['body/md/regular', 400, 14, 20, 15], ['body/sm/regular', 400, 13, 19, 14], ['body/xs/medium', 500, 12, 18, 13], ['body/lg/semibold', 600, 16, 24, 18], ['heading/md', 600, 18, 28, 21], ['caption/regular', 400, 12, 14, 11]]
let bad = 0
for (const [n, w, fsz, lh, want] of measured) { const L = layoutText({ fonts, weight: w, text: 'H\nH', fontSize: fsz, lineHeight: lh, blobBase: 0, fontMeta: { key: {} } }); const got = L.derivedTextData.baselines.map((b) => b.position.y); const ok = got[0] === want && got[1] === want + lh; if (!ok) bad++; console.log(n.padEnd(18), 'figma', want, want + lh, ' mine', got.join(', '), ok ? 'OK' : 'MISMATCH') }
console.log(bad ? bad + ' mismatches' : 'all baselines match')
