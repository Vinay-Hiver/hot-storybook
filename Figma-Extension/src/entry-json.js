// Dev harness: window.__captureJson() returns the tree; window.__copyJson() puts one screen on the clipboard as a Figma-plugin payload.
import { captureJson, auditCss } from './capture-json.js'
window.__captureJson = captureJson
window.__auditCss = auditCss
window.__copyJson = async (name) => { const s = JSON.stringify({ v: 1, screens: [captureJson(undefined, name)] }); await navigator.clipboard.writeText(s); return s.length }
