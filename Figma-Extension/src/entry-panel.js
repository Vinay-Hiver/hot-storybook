// Injected by the toolbar icon (extension/background.js; a second click hides or shows it). A small panel on the prototype. Add screen = capture this page into the list (kept across pages);
// Copy all = put every screen on the clipboard for the Figma plugin; Clear = empty the list.
import { captureJson } from './capture-json.js'

const inStorybookPreview = !!document.querySelector('#storybook-root')
const hasPreviewFrame = !!document.querySelector('#storybook-preview-iframe')
if ((window !== window.top && !inStorybookPreview) || (window === window.top && hasPreviewFrame)) throw new Error('hot-figma: not the prototype frame')
const existing = document.getElementById('hot-figma-capture')
if (existing) { existing.style.display = existing.style.display === 'none' ? '' : 'none'; throw new Error('hot-figma: toggled') }

const SIZE = { w: 1440, h: 900 }
const send = (type) => new Promise((res) => { try { chrome.runtime.sendMessage({ type, ...SIZE }, (r) => res(!!(r && r.ok))) } catch { res(false) } })
const settle = () => new Promise((res) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(res)), 500))
// Same-origin iframe (Storybook's preview): give it the screen size for the capture, then put its style back.
function fitFrame() {
  let fe = null
  try { fe = window.frameElement } catch { return null }
  if (!fe) return null
  const keep = fe.getAttribute('style')
  for (const [k, v] of [['width', SIZE.w + 'px'], ['height', SIZE.h + 'px'], ['min-width', SIZE.w + 'px'], ['min-height', SIZE.h + 'px'], ['max-width', 'none'], ['max-height', 'none'], ['flex', 'none']]) fe.style.setProperty(k, v, 'important')
  return () => (keep === null ? fe.removeAttribute('style') : fe.setAttribute('style', keep))
}
const KEY = 'hot-figma-screens'
const store = {
  get: () => new Promise((res) => chrome.storage.local.get(KEY, (r) => res(r[KEY] || []))),
  set: (v) => new Promise((res) => chrome.storage.local.set({ [KEY]: v }, res)),
}

const host = document.createElement('div')
host.id = 'hot-figma-capture'
host.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;'
const root = host.attachShadow({ mode: 'open' })
root.innerHTML = `
<style>
  .p{font:13px/1.2 Inter,system-ui,sans-serif;color:#fff;background:#0f172a;border-radius:10px;box-shadow:0 8px 24px rgba(15,23,42,.35);padding:8px;display:flex;flex-direction:column;gap:8px;width:240px}
  .row{display:flex;gap:6px}
  input{flex:1;min-width:0;height:28px;border:1px solid #334155;border-radius:6px;background:#1e293b;color:#fff;padding:0 8px;font:inherit}
  button{height:28px;border:0;border-radius:6px;padding:0 10px;font:600 12px Inter,system-ui,sans-serif;cursor:pointer;color:#fff;background:#334155}
  button.pri{background:#1037ff;flex:1}
  button:disabled{opacity:.45;cursor:default}
  .msg{color:#94a3b8;font-size:12px;min-height:14px}
  .head{display:flex;justify-content:space-between;align-items:center;font-weight:600}
  .min{background:none;height:20px;padding:0 4px;color:#94a3b8}
  .pill{height:32px;border-radius:16px;padding:0 14px;background:#0f172a;box-shadow:0 8px 24px rgba(15,23,42,.35)}
</style>
<div class="p" id="p">
  <div class="head"><span>To Figma · <span id="n">0</span> screens · 1440×900</span><button class="min" id="min" title="Hide">–</button></div>
  <input id="name" placeholder="Screen name">
  <div class="row"><button class="pri" id="add">Add screen</button><button id="copy">Copy all</button><button id="clear" title="Remove all screens">Clear</button></div>
  <div class="msg" id="msg"></div>
</div>
<button class="pill" id="pill" style="display:none">To Figma</button>`
document.body.appendChild(host)
const $ = (id) => root.getElementById(id)
const say = (t) => { $('msg').textContent = t }
const refresh = async () => { const s = await store.get(); $('n').textContent = s.length; $('copy').disabled = $('clear').disabled = !s.length; return s }
const defaultName = async () => `${(document.title || 'Screen').replace(/^Storybook$/, 'Screen')} ${(await store.get()).length + 1}`

$('add').onclick = async () => {
  try {
    const name = $('name').value.trim() || (await defaultName())
    host.style.display = 'none'
    // Lay the page out at 1440x900 (the browser's device emulation, set by background.js) for the capture only.
    // In an iframe (the Storybook Canvas) the iframe itself is resized for the capture; otherwise the tab is emulated at that size.
    const restoreFrame = fitFrame()
    const emulated = restoreFrame ? false : await send('emulate-on')
    let tree, off = ''
    try {
      if (emulated || restoreFrame) await settle()
      if ((!emulated && !restoreFrame) || innerWidth !== SIZE.w || innerHeight !== SIZE.h) off = ` The view is ${innerWidth}×${innerHeight}, not ${SIZE.w}×${SIZE.h}: open the story on its own (iframe.html?id=…) for exact layout.`
      tree = captureJson(document.body, name, SIZE)
    } finally { host.style.display = ''; if (restoreFrame) restoreFrame(); if (emulated) await send('emulate-off') }
    const s = await store.get(); s.push(tree); await store.set(s)
    $('name').value = ''; $('name').placeholder = await defaultName()
    say(`Added “${name}” (${SIZE.w}×${SIZE.h}).${off}`); refresh()
  } catch (e) { console.error(e); say('Capture failed: ' + e.message) }
}
$('copy').onclick = async () => {
  try {
    const s = await store.get()
    await navigator.clipboard.writeText(JSON.stringify({ v: 1, screens: s }))
    say(`Copied ${s.length} screen${s.length === 1 ? '' : 's'}. Paste into the Figma plugin.`)
  } catch (e) { console.error(e); say('Copy failed: ' + e.message) }
}
$('clear').onclick = async () => { await store.set([]); say('Cleared.'); refresh() }
$('min').onclick = () => { $('p').style.display = 'none'; $('pill').style.display = '' }
$('pill').onclick = () => { $('pill').style.display = 'none'; $('p').style.display = '' }
refresh(); defaultName().then((d) => { $('name').placeholder = d })
