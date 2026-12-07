// Audit helper: serves extension/dist/json.js and saves captures POSTed to /save?name=... into samples/audit/. Run: node tools/audit/serve.mjs
import http from 'node:http'
import fs from 'node:fs'
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Private-Network': 'true' }
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
  if (url.pathname === '/json.js') { res.writeHead(200, { ...cors, 'Content-Type': 'text/javascript' }); return res.end(fs.readFileSync('extension/dist/json.js')) }
  if (url.pathname === '/save' && req.method === 'POST') {
    const parts = []; req.on('data', (c) => parts.push(c)); req.on('end', () => {
      const name = (url.searchParams.get('name') || 'screen').replace(/[^\w-]+/g, '_'); fs.mkdirSync('samples/audit', { recursive: true })
      fs.writeFileSync(`samples/audit/${name}.json`, Buffer.concat(parts)); res.writeHead(200, cors); res.end('saved ' + name)
    }); return
  }
  res.writeHead(404, cors); res.end()
}).listen(7779, () => console.log('audit server on :7779'))
