// Converts the Inter .woff files to .ttf (HarfBuzz needs the raw font tables). Usage: node tools/woff-to-ttf.mjs
import fs from 'node:fs'
import { unzlibSync } from 'fflate'
for (const w of [400, 500, 600]) {
  const b = fs.readFileSync(`extension/fonts/inter-latin-${w}-normal.woff`); const n = b.readUInt16BE(12), flavor = b.readUInt32BE(4)
  const tables = []
  for (let i = 0; i < n; i++) { const o = 44 + i * 20; const tag = b.subarray(o, o + 4), off = b.readUInt32BE(o + 4), comp = b.readUInt32BE(o + 8), orig = b.readUInt32BE(o + 12), sum = b.readUInt32BE(o + 16); const data = comp < orig ? Buffer.from(unzlibSync(b.subarray(off, off + comp))) : b.subarray(off, off + orig); tables.push({ tag, data, sum }) }
  let off = 12 + n * 16; const head = Buffer.alloc(off); head.writeUInt32BE(flavor, 0); head.writeUInt16BE(n, 4)
  const pow = 2 ** Math.floor(Math.log2(n)); head.writeUInt16BE(pow * 16, 6); head.writeUInt16BE(Math.log2(pow), 8); head.writeUInt16BE(n * 16 - pow * 16, 10)
  const parts = [head]
  tables.forEach((t, i) => { const o = 12 + i * 16; t.tag.copy(head, o); head.writeUInt32BE(t.sum, o + 4); head.writeUInt32BE(off, o + 8); head.writeUInt32BE(t.data.length, o + 12); const pad = (4 - (t.data.length % 4)) % 4; parts.push(t.data, Buffer.alloc(pad)); off += t.data.length + pad })
  fs.writeFileSync(`extension/fonts/inter-${w}.ttf`, Buffer.concat(parts)); console.log('wrote', w)
}
