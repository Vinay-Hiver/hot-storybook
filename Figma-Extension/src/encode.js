// Message -> the HTML clipboard format Figma reads on paste.
import { deflateSync } from 'fflate'
import { encodeMessage } from './codec.generated.js'
export function toClipboardHtml(msg, schemaBin, fileKey) {
  const enc = encodeMessage(msg)
  const head = new Uint8Array(12); head.set([...'fig-kiwi'].map((c) => c.charCodeAt(0))); new DataView(head.buffer).setUint32(8, 106, true)
  const part = (b) => { const c = deflateSync(b); const l = new Uint8Array(4); new DataView(l.buffer).setUint32(0, c.length, true); return [l, c] }
  const chunks = [head, ...part(schemaBin), ...part(enc)]; const total = chunks.reduce((a, c) => a + c.length, 0); const all = new Uint8Array(total); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length }
  let bin = ''; for (let i = 0; i < all.length; i += 0x8000) bin += String.fromCharCode.apply(null, all.subarray(i, i + 0x8000))
  const b64 = (s) => btoa(s)
  const meta = b64(JSON.stringify({ fileKey, pasteID: msg.pasteID, dataType: 'scene', editorType: 'design', environment: 'www.figma.com', selectedNodeData: '', imageHashes: {} }))
  return `<meta charset='utf-8'><div><span data-metadata="<!--(figmeta)${meta}(/figmeta)-->"></span><span data-buffer="<!--(figma)${b64(bin)}(/figma)-->"></span></div>`
}
