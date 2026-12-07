// Shrinks an exported tree into a build plan: drops icons/tooltips/popovers, and stops at components that are one baked Figma component.
// Usage: node scripts/figma-export/export-tree.mjs ... | node scripts/figma-export/compact.mjs
import fs from 'node:fs'
const tree = JSON.parse(fs.readFileSync(0, 'utf8'))
const DROP = new Set(['Icon', 'ItemIcon', 'NavIcon', 'Tooltip', 'Popover', 'SortableContext', 'HiverLogo', 'CustomizeWidgets', 'Checkbox', 'SelectValue', 'EditableText', 'EditableDate'])
const BAKED = new Set(['MainNav', 'ConversationsSidebar', 'TagsSidebar', 'AllViewsSidebar', 'AdminSidebar', 'SubNav'])
const KEEP = ['defaultExpanded', 'title', 'subtitle', 'channel', 'name', 'date', 'unread', 'from', 'variant', 'size', 'kind', 'status', 'color', 'label', 'value', 'iconOnly', 'disabled', 'selectedId']
const walk = (n) => {
  if (DROP.has(n.c)) return n.k ? (n.k.flatMap((k) => { const r = walk(k); return r ? [r] : [] })) : null
  const out = { c: n.c }
  if (n.p) { const p = Object.fromEntries(Object.entries(n.p).filter(([k]) => KEEP.includes(k))); if (Object.keys(p).length) out.p = p }
  if (n.t) out.t = n.t
  if (BAKED.has(n.c)) return out
  const kids = (n.k || []).flatMap((k) => { const r = walk(k); return r == null ? [] : Array.isArray(r) ? r : [r] })
  if (kids.length) out.k = kids
  return out
}
console.log(JSON.stringify(walk(tree)))
