// Shared: set up fonts + HarfBuzz, capture the page, return the clipboard HTML.
import * as hb from 'harfbuzzjs'
import { ready } from 'harfbuzzjs'
import tokens from '../extension/lib/tokens.json'
import schemaBin from '../extension/lib/schema.bin'
import f400 from '../extension/fonts/inter-400.ttf'
import f500 from '../extension/fonts/inter-500.ttf'
import f600 from '../extension/fonts/inter-600.ttf'
import { loadFonts } from '../extension/lib/figma-text.js'
import { capture, message } from './capture.js'
import { toClipboardHtml } from './encode.js'
const ab = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)
export async function captureToHtml(root = document.querySelector('#storybook-root') || document.body) {
  await ready
  const fonts = loadFonts(hb, { 400: ab(f400), 500: ab(f500), 600: ab(f600) })
  const res = capture({ root, tokens, fonts })
  const msg = message({ tokens, book: res.book, nodes: res.nodes, blobs: res.blobs, rootGuids: [res.topGuid] })
  return { html: toClipboardHtml(msg, schemaBin, tokens.envelope.pasteFileKey), stats: { ...res.stats, nodes: res.nodes.length } }
}
