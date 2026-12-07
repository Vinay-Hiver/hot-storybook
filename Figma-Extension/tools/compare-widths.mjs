import fs from 'node:fs'
import * as hb from 'harfbuzzjs'
import { loadFonts, layoutText } from '../extension/lib/figma-text.js'
const ab = (w) => { const b = fs.readFileSync(`extension/fonts/inter-${w}.ttf`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
const fonts = loadFonts(hb, { 400: ab(400), 500: ab(500), 600: ab(600) })
const S = { 'body/md/regular': [400, 14, 20], 'body/md/semibold': [600, 14, 20], 'body/sm/regular': [400, 13, 19], 'body/xs/medium': [500, 12, 18], 'body/sm/medium': [500, 13, 19] }
const strs = ['Spike card title (body/md/semibold)', 'Body text in body/sm/regular with the Slate/Text/Body colour, long enough to wrap onto a second line.', 'Kavya Reddy', 'Thanks for reaching out. Let me take a look at your account.', 'AVATAR To Wa Ty fi fl 1,200.50 (x) -- WA']
const figma = { 'body/md/regular': [237, 676, 87, 398, 266], 'body/md/semibold': [243, 690, 88, 404, 273], 'body/sm/regular': [220, 628, 80, 369, 247], 'body/xs/medium': [206, 586, 75, 344, 231], 'body/sm/medium': [223, 635, 81, 372, 250] }
for (const [n, [w, fs_, lh]] of Object.entries(S)) {
  const row = strs.map((s, i) => { const L = layoutText({ fonts, weight: w, text: s, fontSize: fs_, lineHeight: lh, blobBase: 0, fontMeta: { key: {} } }); return (L.size.x - figma[n][i]).toFixed(2) })
  console.log(n.padEnd(18), row.join('  '))
}
