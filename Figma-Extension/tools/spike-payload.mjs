// Phase 1 spike: a card with DS-linked text styles, text colours and fill, built with the extension's own modules, put on the clipboard.
// Usage: node tools/spike-payload.mjs   then CMD+V in the Figma file that has the HOT library.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { deflateSync } from 'fflate'
import { decodeBinarySchema, compileSchema } from 'kiwi-schema'
import * as hb from 'harfbuzzjs'
import { loadFonts } from '../extension/lib/figma-text.js'
import { TokenBook, frame, text, message, resetGuids } from '../extension/lib/figma-payload.js'
const tokens = JSON.parse(fs.readFileSync('extension/lib/tokens.json', 'utf8'))
const schemaBin = fs.readFileSync('extension/lib/schema.bin'); const compiled = compileSchema(decodeBinarySchema(schemaBin))
const ab = (w) => { const b = fs.readFileSync(`extension/fonts/inter-${w}.ttf`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
const fonts = loadFonts(hb, { 400: ab(400), 500: ab(500), 600: ab(600) })
resetGuids(); const book = new TokenBook(tokens); const blobs = []
const canvas = { guid: { sessionID: 0, localID: 1 } }
const card = frame({ name: 'Spike card', w: 320, h: 130, fill: book.paint('Slate/Surface/Subtle'), parent: canvas, radius: 8, stroke: book.paint('Slate/Border/Light') })
const mk = (name, y, chars, styleName, weight, color, _fs, _lh, pos) => text({ name, x: 16, y, w: 288, chars, style: book.style(styleName), styleDef: tokens.styles[styleName], fill: book.paint(color), parent: card, position: pos, fontSize: tokens.styles[styleName].fontSize, lineHeight: tokens.styles[styleName].lineHeight.value, weight, fonts, blobs, fontMeta: tokens.fonts[`Inter|${weight === 400 ? 'Regular' : weight === 500 ? 'Medium' : 'Semi Bold'}`] })
const t1 = mk('Title', 16, 'Spike card title (body/md/semibold)', 'body/md/semibold', 600, 'Slate/Text/Title', 14, 20, '!')
const t2 = mk('Body', 44, 'Body text in body/sm/regular with the Slate/Text/Body colour, long enough to wrap onto a second line.', 'body/sm/regular', 400, 'Slate/Text/Body', 13, 20, '"')
const msg = message({ tokens, book, nodes: [card, t1, t2], blobs, rootGuids: [card.guid] })
const enc = compiled.encodeMessage(msg)
const head = Buffer.alloc(12); head.write('fig-kiwi', 0); head.writeUInt32LE(106, 8)
const part = (b) => { const c = Buffer.from(deflateSync(b)); const l = Buffer.alloc(4); l.writeUInt32LE(c.length); return Buffer.concat([l, c]) }
const buffer = Buffer.concat([head, part(schemaBin), part(enc)])
const meta = Buffer.from(JSON.stringify({ fileKey: tokens.envelope.pasteFileKey, pasteID: msg.pasteID, dataType: 'scene', editorType: 'design', environment: 'www.figma.com', selectedNodeData: '', imageHashes: {} })).toString('base64')
fs.writeFileSync('samples/spike.html', `<meta charset='utf-8'><div><span data-metadata="<!--(figmeta)${meta}(/figmeta)-->"></span><span data-buffer="<!--(figma)${buffer.toString('base64')}(/figma)-->"></span></div>`)
execFileSync('osascript', ['-l', 'JavaScript', '-e', 'ObjC.import("AppKit"); var p=$.NSPasteboard.generalPasteboard; p.clearContents; p.setStringForType($.NSString.stringWithContentsOfFileEncodingError("samples/spike.html",4,null),"public.html")'])
console.log('copied', buffer.length, 'bytes;', msg.nodeChanges.length, 'nodes;', msg.blobs.length, 'blobs')
