// Reads the macOS clipboard and, if it holds Figma layers (copied in Figma), saves the decoded schema + message for study.
// Usage: copy a layer in Figma, then: node tools/read-clipboard.mjs
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { inflateSync } from 'fflate'
import zlib from 'node:zlib'
import { decodeBinarySchema, compileSchema } from 'kiwi-schema'
const html = execFileSync('osascript', ['-l', 'JavaScript', '-e', 'ObjC.import("AppKit"); ObjC.unwrap($.NSPasteboard.generalPasteboard.stringForType("public.html"))'], { maxBuffer: 1 << 28 }).toString()
const meta = /\(figmeta\)([^]*?)\(\/figmeta\)/.exec(html), buf = /\(figma\)([^]*?)\(\/figma\)/.exec(html)
if (!buf) { console.log('No Figma data on the clipboard. Copy a layer in Figma first.'); process.exit(1) }
fs.mkdirSync('samples', { recursive: true })
if (meta) { fs.writeFileSync('samples/meta.json', Buffer.from(meta[1], 'base64')); console.log('meta:', Buffer.from(meta[1], 'base64').toString()) }
const raw = Buffer.from(buf[1], 'base64'); fs.writeFileSync('samples/buffer.bin', raw)
const head = raw.subarray(0, 8).toString(); const ver = raw.readUInt32LE(8)
console.log('header', head, 'version', ver, 'bytes', raw.length)
let off = 12; const chunks = []
while (off < raw.length) { const len = raw.readUInt32LE(off); chunks.push(raw.subarray(off + 4, off + 4 + len)); off += 4 + len }
console.log('chunks', chunks.map((c) => c.length))
const dec = (c) => { try { return Buffer.from(inflateSync(c)) } catch { try { return zlib.zstdDecompressSync(c) } catch { return null } } }
const schemaBin = dec(chunks[0]); const dataBin = dec(chunks[1])
console.log('decoded', schemaBin?.length, dataBin?.length, 'chunk0 magic', chunks[0].subarray(0, 4).toString('hex'))
if (!schemaBin || !dataBin) process.exit(1)
fs.writeFileSync('samples/schema.bin', schemaBin); fs.writeFileSync('samples/data.bin', dataBin)
const schema = decodeBinarySchema(schemaBin); const msg = compileSchema(schema).decodeMessage(dataBin)
fs.writeFileSync('samples/message.json', JSON.stringify(msg, (k, v) => (v instanceof Uint8Array ? `<bytes ${v.length}>` : typeof v === 'bigint' ? v.toString() : v), 1))
console.log('nodeChanges:', msg.nodeChanges?.length, 'types:', [...new Set(msg.nodeChanges?.map((n) => n.type))].join(','))
