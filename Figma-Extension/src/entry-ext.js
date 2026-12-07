// Extension content script: capture the page and put it on the clipboard.
import { captureToHtml } from './run.js'
const isPreview = !!document.querySelector('#storybook-root')
const hasPreviewFrame = !!document.querySelector('#storybook-preview-iframe')
;(async () => {
  if (window !== window.top && !isPreview) return
  if (window === window.top && hasPreviewFrame) return
  const toast = (msg, ok = true) => { const d = document.createElement('div'); d.textContent = msg; Object.assign(d.style, { position: 'fixed', zIndex: 2147483647, right: '16px', bottom: '16px', padding: '10px 14px', borderRadius: '8px', font: '13px Inter, sans-serif', color: '#fff', background: ok ? '#0f172a' : '#b91c1c' }); document.body.appendChild(d); setTimeout(() => d.remove(), 3500) }
  try {
    const { html, stats } = await captureToHtml()
    const onCopy = (e) => { e.clipboardData.setData('text/html', html); e.clipboardData.setData('text/plain', 'Figma capture'); e.preventDefault(); document.removeEventListener('copy', onCopy, true) }
    document.addEventListener('copy', onCopy, true); document.execCommand('copy')
    toast(`Copied ${stats.nodes} layers. Paste into Figma with CMD+V.`)
  } catch (err) { console.error(err); toast('Capture failed: ' + err.message, false) }
})()
