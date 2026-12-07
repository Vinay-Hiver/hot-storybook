// Line counts at 288px wide vs the heights Figma gave for the same strings.
import fs from 'node:fs'
import * as hb from 'harfbuzzjs'
import { loadFonts, layoutText } from '../extension/lib/figma-text.js'
const ab = (w) => { const b = fs.readFileSync(`extension/fonts/inter-${w}.ttf`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
const fonts = loadFonts(hb, { 400: ab(400), 500: ab(500), 600: ab(600) })
const strs = ['Spike card title (body/md/semibold)', 'Body text in body/sm/regular with the Slate/Text/Body colour, long enough to wrap onto a second line.', 'Kavya Reddy', 'Thanks for reaching out. Let me take a look at your account.', 'AVATAR To Wa Ty fi fl 1,200.50 (x) -- WA', 'Hello,\n\nI was charged twice for my annual renewal. Could you check invoice #4821?']
const S = { 'body/md/regular': [400, 14, 20, [20, 60, 20, 40, 20, 80]], 'body/md/semibold': [600, 14, 20, [20, 60, 20, 40, 20, 80]], 'body/sm/regular': [400, 13, 19, [19, 57, 19, 38, 19, 76]], 'body/xs/medium': [500, 12, 18, [18, 54, 18, 36, 18, 72]], 'body/sm/medium': [500, 13, 19, [19, 57, 19, 38, 19, 76]] }
let bad = 0
for (const [n, [w, f, lh, hs]] of Object.entries(S)) { const got = strs.map((s) => layoutText({ fonts, weight: w, text: s, fontSize: f, lineHeight: lh, width: 288, blobBase: 0, fontMeta: { key: {} } }).size.y); const ok = got.every((g, i) => g === hs[i]); if (!ok) bad++; console.log(n.padEnd(18), got.join(' '), ok ? 'OK' : 'MISMATCH want ' + hs.join(' ')) }
const L = layoutText({ fonts, weight: 400, text: strs[1], fontSize: 13, lineHeight: 19, width: 288, blobBase: 0, fontMeta: { key: {} } }).derivedTextData.baselines.map((b) => [b.firstCharacter, b.endCharacter])
console.log('sm/regular breaks', JSON.stringify(L.map(([a, b]) => strs[1].slice(a, b))))
console.log(bad ? bad + ' mismatches' : 'all wrap heights match')
