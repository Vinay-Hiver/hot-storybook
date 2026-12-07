// Renders a page on the server (no browser) and prints its component tree as JSON: { c: 'Button', p: {...props}, t: ['text'...], k: [children] }.
// Usage: node scripts/figma-export/export-tree.mjs src/pages/HomePage/HomePage.tsx HomePage '{"prop":1}'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const [file, exportName, propsJson = '{}'] = process.argv.slice(2)
const shim = path.join(root, 'scripts/figma-export/jsx-shim.js')
const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom', plugins: [react()], resolve: { alias: [{ find: /^react\/jsx-dev-runtime$/, replacement: shim }, { find: /^react\/jsx-runtime$/, replacement: shim }] }, ssr: { noExternal: [] } })
try {
  const React = (await import('react')).default
  const { renderToStaticMarkup } = await import('react-dom/server')
  const mod = await server.ssrLoadModule('/' + file)
  const html = renderToStaticMarkup(React.createElement(mod[exportName], JSON.parse(propsJson)))
  // Tiny parser: only <hot-node> nesting and the text between tags matter.
  const dec = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  const rootNode = { k: [], t: [] }; const stack = [rootNode]
  const re = /<hot-node data-c="([^"]+)" data-p="([^"]*)">|<\/hot-node>|<[^>]+>|([^<]+)/g
  let m
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1]
    if (m[1]) { const n = { c: m[1], p: JSON.parse(dec(m[2])), t: [], k: [] }; top.k.push(n); stack.push(n) }
    else if (m[0] === '</hot-node>') stack.pop()
    else if (m[3] !== undefined) { const s = dec(m[3]).trim(); if (s) top.t.push(s) }
  }
  const prune = (n) => { n.k.forEach(prune); if (!n.t.length) delete n.t; if (!n.k.length) delete n.k; if (n.p && !Object.keys(n.p).length) delete n.p; return n }
  console.log(JSON.stringify(prune(rootNode.k[0]), null, 1))
} finally { await server.close() }
