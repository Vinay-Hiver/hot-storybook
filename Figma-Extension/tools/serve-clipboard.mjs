// Dev server: receives a captured payload on POST /clipboard and puts it on the macOS clipboard; serves the dev bundle at GET /capture.js.
import http from 'node:http'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Private-Network': 'true' }
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
  if (req.url.startsWith('/capture.js')) { res.writeHead(200, { ...cors, 'Content-Type': 'text/javascript' }); return res.end(fs.readFileSync('extension/dist/dev.js')) }
  if (req.url === '/clipboard' && req.method === 'POST') { const parts = []; req.on('data', (c) => parts.push(c)); req.on('end', () => { fs.writeFileSync('samples/capture.html', Buffer.concat(parts)); execFileSync('osascript', ['-l', 'JavaScript', '-e', 'ObjC.import("AppKit"); var p=$.NSPasteboard.generalPasteboard; p.clearContents; p.setStringForType($.NSString.stringWithContentsOfFileEncodingError("samples/capture.html",4,null),"public.html")']); res.writeHead(200, cors); res.end('copied ' + Buffer.concat(parts).length + ' bytes') }); return }
  res.writeHead(404, cors); res.end()
}).listen(7777, () => console.log('clipboard server on :7777'))
