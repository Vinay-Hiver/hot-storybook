// Puts a card on the clipboard with 6 random DS text styles, each wrapping onto several lines, for a paste-and-edit check.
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
const W = { Regular: 400, Medium: 500, 'Semi Bold': 600 }
const names = Object.keys(tokens.styles).sort(() => Math.random() - 0.5).slice(0, 6)
const sample = 'Kavya Reddy asked: could you check invoice #4821 (charged twice)? Thanks/regards - Aarav, fi fl To Wa AVATAR.'
resetGuids(); const book = new TokenBook(tokens); const blobs = []; const canvas = { guid: { sessionID: 0, localID: 1 } }
const pad = 16, w = 320, nodes = []
let y = pad
const texts = names.map((n, i) => { const st = tokens.styles[n]; const style = book.style(n); return { n, st, style } })
const heights = []
const card = frame({ name: 'Typography check', w: w + pad * 2, h: 10, fill: book.paint('Slate/Surface/White'), parent: canvas, radius: 8, stroke: book.paint('Slate/Border/Light') })
texts.forEach(({ n, st, style }, i) => {
  const label = text({ name: n + ' label', x: pad, y, w, chars: n, style: book.style('caption/regular'), styleDef: tokens.styles['caption/regular'], fill: book.paint('Slate/Text/Subtle'), parent: card, position: String.fromCharCode(33 + i * 2), fontSize: tokens.styles['caption/regular'].fontSize, lineHeight: tokens.styles['caption/regular'].lineHeight.value, weight: 400, fonts, blobs, fontMeta: tokens.fonts['Inter|Regular'] })
  y += label.size.y + 2
  const t = text({ name: n, x: pad, y, w, chars: sample, style, styleDef: st, fill: book.paint('Slate/Text/Title'), parent: card, position: String.fromCharCode(34 + i * 2), fontSize: st.fontSize, lineHeight: st.lineHeight.value, weight: W[st.fontName.style], fonts, blobs, fontMeta: tokens.fonts[`Inter|${st.fontName.style}`] })
  y += t.size.y + 14; nodes.push(label, t)
})
card.size = { x: w + pad * 2, y: y + pad - 14 }
const msg = message({ tokens, book, nodes: [card, ...nodes], blobs, rootGuids: [card.guid] })
const enc = compiled.encodeMessage(msg)
const head = Buffer.alloc(12); head.write('fig-kiwi', 0); head.writeUInt32LE(106, 8)
const part = (b) => { const c = Buffer.from(deflateSync(b)); const l = Buffer.alloc(4); l.writeUInt32LE(c.length); return Buffer.concat([l, c]) }
const buffer = Buffer.concat([head, part(schemaBin), part(enc)])
const meta = Buffer.from(JSON.stringify({ fileKey: tokens.envelope.pasteFileKey, pasteID: msg.pasteID, dataType: 'scene', editorType: 'design', environment: 'www.figma.com', selectedNodeData: '', imageHashes: {} })).toString('base64')
fs.writeFileSync('samples/typo-test.html', `<meta charset='utf-8'><div><span data-metadata="<!--(figmeta)${meta}(/figmeta)-->"></span><span data-buffer="<!--(figma)${buffer.toString('base64')}(/figma)-->"></span></div>`)
execFileSync('osascript', ['-l', 'JavaScript', '-e', 'ObjC.import("AppKit"); var p=$.NSPasteboard.generalPasteboard; p.clearContents; p.setStringForType($.NSString.stringWithContentsOfFileEncodingError("samples/typo-test.html",4,null),"public.html")'])
console.log('copied; styles:', names.join(', '))
