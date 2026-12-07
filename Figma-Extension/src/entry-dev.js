// Dev harness: window.__capture() captures the page and posts it to the local clipboard server (tools/serve-clipboard.mjs).
import { captureToHtml } from './run.js'
window.__capture = async () => { const { html, stats } = await captureToHtml(); const r = await fetch('http://localhost:7777/clipboard', { method: 'POST', body: html }); return { stats, server: await r.text() } }
