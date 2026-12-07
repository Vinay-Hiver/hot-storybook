// Walks a page's DOM and returns a plain JSON tree for the Figma plugin (plugin/): frames, text, icons and DS components.
import tokens from '../extension/lib/tokens.json'
import { CssTokens, parseColor, snapWeight } from './css-tokens.js'

const num = (v) => parseFloat(v) || 0
const r2 = (v) => Math.round(v * 100) / 100
// Which elements are DS components (names match plugin/src/data.mjs). Radio, Checkbox, Modal, Dropdown and the Tabs bar stay plain frames: their content is free-form, so only the parts that have a Figma
// component are swapped (a Tab, a Button, an Input...). An element the Figma component cannot show faithfully (a Tag with an icon, a violet tag, a large Avatar) stays plain too.
const TAG_NO_TONE = /hot-tag--(violet|purple|orange)\b/, AVATAR_LARGE = /hot-avatar--large\b/
function dsInfo(el) {
  const c = el.classList, cls = el.className
  if (c.contains('hot-btn')) return { name: 'Button' }
  if (c.contains('hot-field') && !c.contains('hot-field--tags')) return { name: c.contains('hot-field--textarea') ? 'Textarea' : 'Input' }
  if (c.contains('hot-tab')) return { name: el.closest('.hot-tabs--filled') ? 'TabFilled' : 'TabOutlined' }
  if (c.contains('hot-switch__track')) return { name: 'Switch', src: el.closest('.hot-switch') }
  if (c.contains('hot-tooltip')) return { name: 'Tooltip' }
  if (c.contains('hot-tag') && !TAG_NO_TONE.test(cls) && !el.querySelector('.hot-tag__icon')) return { name: 'Tag' }
  if (c.contains('hot-avatar') && !AVATAR_LARGE.test(cls)) return { name: 'Avatar' }
  return null
}
function dsMods(el, info) {
  const src = info.src || el, mods = [...src.classList].flatMap((k) => (k.includes('--') ? [k.split('--').pop()] : []))
  if (src.disabled || src.querySelector(':disabled')) mods.push('disabled')
  if (src.querySelector('input:checked')) mods.push('checked')
  if (el.getAttribute('aria-selected') === 'true') mods.push('active')
  const forced = src.getAttribute('data-force-state'); if (forced) mods.push(forced) // Storybook-pinned hover/active/disabled
  if (info.name === 'Avatar' && el.querySelector('.hot-avatar__status:not(.hot-avatar__status--offline)')) mods.push('online')
  return mods
}

// Geometry signature of an icon element; plugin/build.mjs builds the same string from the DS icon SVGs.
const GEOM = ['d', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'y1', 'x2', 'y2']
const geomSig = (e) => e.tagName.toLowerCase() + ':' + GEOM.filter((a) => e.hasAttribute(a)).map((a) => `${a}=${e.getAttribute(a)}`).join(',')

// Captures the whole page (portals such as modals and menus included) as one screen of `size`, measured from the top-left of the viewport.
export function captureJson(root = document.body, name, size = { w: 1440, h: 900 }) {
  const css = new CssTokens(tokens)
  const col = (c, role) => ({ tk: css.colorToken(c, role), r: r2(c.r), g: r2(c.g), b: r2(c.b), a: r2(c.a) })
  const colExact = (c, role) => { const k = col(c, role); const tk = css.colorToken(c, role); return { ...k, r: c.r, g: c.g, b: c.b, tk } }
  const shadows = (cs) => {
    if (!cs.boxShadow || cs.boxShadow === 'none') return []
    const out = []; const re = /(rgba?\([^)]+\))\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px(?:\s+(-?[\d.]+)px)?(\s+inset)?/g; let m
    while ((m = re.exec(cs.boxShadow))) { const c = parseColor(m[1]); out.push({ inner: !!m[6], c: [c.r, c.g, c.b, c.a], x: num(m[2]), y: num(m[3]), blur: num(m[4]), spread: num(m[5]) }) }
    return out
  }

  function textNode(tn, cs, org, out, texts, role) {
    const raw = tn.textContent
    if (!raw.trim()) return
    const range = document.createRange(); range.selectNodeContents(tn)
    if (![...range.getClientRects()].some((r) => r.width > 0 && r.height > 0)) return
    const preserve = /^pre/.test(cs.whiteSpace), lines = []
    let cur = '', top = null, first = null, minLeft = Infinity, maxRight = 0
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i]; range.setStart(tn, i); range.setEnd(tn, i + 1); const r = range.getBoundingClientRect()
      if (preserve && ch === '\n') { lines.push(cur); cur = ''; top = null; continue }
      if (r.height === 0 && r.width === 0) continue
      if (top !== null && Math.abs(r.top - top) > 2 && r.width > 0) { lines.push(cur); cur = '' }
      top = r.top; if (!first && r.width > 0) first = r
      if (r.width > 0) { minLeft = Math.min(minLeft, r.left); maxRight = Math.max(maxRight, r.right) }
      cur += ch
    }
    lines.push(cur)
    if (!first) return
    const tr = cs.textTransform
    const conv = (s) => (tr === 'uppercase' ? s.toUpperCase() : tr === 'lowercase' ? s.toLowerCase() : tr === 'capitalize' ? s.replace(/\b\w/g, (c) => c.toUpperCase()) : s)
    const ls = (preserve ? lines : lines.map((l) => l.replace(/\s+/g, ' ').trim())).map(conv).filter((l) => l.length)
    if (!ls.length) return
    const fs = num(cs.fontSize), lhDom = cs.lineHeight === 'normal' ? Math.round(fs * 1.21) : num(cs.lineHeight), weight = snapWeight(parseInt(cs.fontWeight) || 400)
    const style = css.textStyle(fs, lhDom, weight), lh = style ? tokens.styles[style].lineHeight.value : lhDom
    const y = first.top - (lhDom - first.height) / 2 + (lhDom - lh) / 2
    const box = tn.parentElement?.getBoundingClientRect()
    const clipW = box ? Math.max(1, box.width - num(cs.paddingLeft) - num(cs.paddingRight) - num(cs.borderLeftWidth) - num(cs.borderRightWidth)) : Infinity
    const truncate = ls.length === 1 && cs.textOverflow === 'ellipsis' && cs.whiteSpace === 'nowrap' && (cs.overflowX === 'hidden' || cs.overflow === 'hidden') && maxRight - minLeft > clipW + 0.5
    out.push({ t: 'text', x: r2(minLeft - org.left), y: r2(y - org.top), w: r2(truncate ? clipW : maxRight - minLeft), ...(truncate ? { truncate: true } : {}), lines: ls, style, size: fs, lh, lhDom, ls: cs.letterSpacing === 'normal' ? 0 : num(cs.letterSpacing), deco: cs.textDecorationLine === 'none' ? '' : cs.textDecorationLine, weight, color: colExact(parseColor(cs.color), 'Text'), align: ls.length > 1 ? ({ center: 'center', right: 'right', end: 'right' }[cs.textAlign] ?? 'left') : 'left' })
    texts.push({ role, s: ls.join(' ') })
  }

  function formText(el, cs, org, out, texts) {
    const val = el.tagName === 'SELECT' ? el.selectedOptions[0]?.text : el.value || el.getAttribute('placeholder')
    if (!val) return
    const r = el.getBoundingClientRect(), fs = num(cs.fontSize), lhDom = cs.lineHeight === 'normal' ? Math.round(fs * 1.21) : num(cs.lineHeight), weight = snapWeight(parseInt(cs.fontWeight) || 400)
    const placeholder = !el.value && el.tagName !== 'SELECT', pcs = placeholder ? getComputedStyle(el, '::placeholder') : cs
    const style = css.textStyle(fs, lhDom, weight), lh = style ? tokens.styles[style].lineHeight.value : lhDom
    out.push({ t: 'text', x: r2(r.left + num(cs.paddingLeft) + num(cs.borderLeftWidth) - org.left), y: r2(r.top + (r.height - lh) / 2 - org.top), w: r2(r.width), lines: [val], style, size: fs, lh, lhDom, ls: 0, deco: '', weight, color: colExact(parseColor(pcs.color), 'Text'), align: 'left' })
    texts.push({ role: placeholder ? 'placeholder' : 'value', s: val })
  }

  // Auto-layout hint for a flex container: direction, gap, padding, alignment, and per-child sizing. The plugin applies it only if the children land where the page has them.
  const JUST = { 'flex-start': 'MIN', start: 'MIN', normal: 'MIN', center: 'CENTER', 'flex-end': 'MAX', end: 'MAX', 'space-between': 'SPACE_BETWEEN' }
  const ALIGN = { 'flex-start': 'MIN', start: 'MIN', normal: 'MIN', stretch: 'MIN', baseline: 'MIN', center: 'CENTER', 'flex-end': 'MAX', end: 'MAX' }
  function layoutOf(el, cs) {
    if (cs.display !== 'flex' && cs.display !== 'inline-flex') return null
    if (!JUST[cs.justifyContent] || !ALIGN[cs.alignItems]) return null
    const row = cs.flexDirection === 'row'
    if (!row && cs.flexDirection !== 'column') return null
    if (cs.flexWrap !== 'nowrap' && !(row && cs.flexWrap === 'wrap')) return null
    return { dir: row ? 'H' : 'V', wrap: cs.flexWrap === 'wrap', gap: num(row ? cs.columnGap : cs.rowGap), crossGap: num(cs.rowGap), pad: [num(cs.paddingTop), num(cs.paddingRight), num(cs.paddingBottom), num(cs.paddingLeft)], main: JUST[cs.justifyContent], cross: ALIGN[cs.alignItems], stretch: cs.alignItems === 'stretch' || cs.alignItems === 'normal' }
  }
  // Per-child hint (read from the child's own element): grows, stretches across, or is taken out of the flow.
  function itemOf(el, parentCs) {
    const cs = getComputedStyle(el)
    if (cs.position === 'absolute' || cs.position === 'fixed') return { abs: true }
    const self = cs.alignSelf
    return { grow: parseFloat(cs.flexGrow) > 0, stretch: self === 'stretch' || (self === 'auto' && (parentCs.alignItems === 'stretch' || parentCs.alignItems === 'normal')) }
  }

  // ctx: { texts } collects the texts inside a DS component.
  function walk(el, out, org, ctx) {
    if (!(el instanceof Element) || /^(SCRIPT|STYLE|LINK|META|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) return
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return
    const r = el.getBoundingClientRect()
    if (cs.display !== 'contents' && r.width <= 1 && r.height <= 1) return
    if ((cs.overflowX === 'hidden' || cs.overflowY === 'hidden') && (r.width < 1 || r.height < 1)) return
    const isSvg = el instanceof SVGElement
    if (isSvg && el.tagName.toLowerCase() !== 'svg') return
    const children = () => { for (const n of el.childNodes) n.nodeType === 3 ? textNode(n, cs, org, out, ctx.texts, role(el)) : walk(n, out, org, { ...ctx, parentCs: null }) }
    const role = (e) => [...e.classList].map((c) => c.split('__')[1]).find(Boolean) ?? ''

    if (isSvg) {
      const rawSvg = el.outerHTML, paths = [...el.querySelectorAll('path,rect,circle,ellipse,line')].map(geomSig).join('|'), color = parseColor(cs.color)
      const item = { t: 'icon', x: r2(r.left - org.left), y: r2(r.top - org.top), w: r2(r.width), h: r2(r.height), sig: paths, svg: rawSvg.replace(/currentColor/g, `rgb(${Math.round(color.r * 255)},${Math.round(color.g * 255)},${Math.round(color.b * 255)})`) }
      if (rawSvg.includes('currentColor')) item.color = colExact(color, 'Icons')
      out.push(item)
      return
    }
    const bg = parseColor(cs.backgroundColor), hasBg = bg.a > 0
    const bw = { t: num(cs.borderTopWidth), r: num(cs.borderRightWidth), b: num(cs.borderBottomWidth), l: num(cs.borderLeftWidth) }
    const bst = { t: cs.borderTopStyle, r: cs.borderRightStyle, b: cs.borderBottomStyle, l: cs.borderLeftStyle }
    for (const k of 'trbl') if (bst[k] === 'none' || bst[k] === 'hidden') bw[k] = 0
    const hasBorder = bw.t + bw.r + bw.b + bw.l > 0, fx = shadows(cs)
    const clip = ['overflow-x', 'overflow-y'].some((p) => cs.getPropertyValue(p) !== 'visible')
    const opacity = parseFloat(cs.opacity)
    const radii = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map((v) => (v.endsWith('%') ? (num(v) / 100) * Math.min(r.width, r.height) : num(v)))
    const hasRadius = radii.some((v) => v > 0), formEl = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)
    const component = [...el.classList].some((c) => c.startsWith('hot-') && !c.includes('__') && !c.includes('--'))
    const styled = hasBg || hasBorder || fx.length || (clip && hasRadius) || opacity < 1
    const info = ctx.inDs ? null : dsInfo(el)
    const lay = !info && !formEl ? layoutOf(el, cs) : null
    const realKids = lay ? [...el.childNodes].filter((n) => (n.nodeType === 1 && getComputedStyle(n).display !== 'none') || (n.nodeType === 3 && n.textContent.trim())).length : 0
    const make = info || formEl || styled || (component && el.children.length > 0) || (lay && (realKids > 1 || lay.pad.some((p) => p > 0)))
    if (!make) return children()
    const bside = ['borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor'][['t', 'r', 'b', 'l'].findIndex((k) => bw[k] > 0)]
    const uniform = hasBorder && bw.t === bw.r && bw.r === bw.b && bw.b === bw.l
    const kids = [], f = { t: 'frame', name: [...el.classList].find((k) => k.startsWith('hot-')) ?? el.tagName.toLowerCase(), x: r2(r.left - org.left), y: r2(r.top - org.top), w: r2(r.width), h: r2(r.height), fill: hasBg ? colExact(bg, 'Surface') : null, stroke: hasBorder ? colExact(parseColor(cs[bside]), 'Border') : null, sw: uniform ? bw.t : Math.max(bw.t, bw.r, bw.b, bw.l), sides: hasBorder && !uniform ? bw : null, radius: radii.every((v) => v === radii[0]) ? radii[0] : radii, clip, opacity: isNaN(opacity) ? 1 : opacity, fx, kids }
    if (lay) f.lay = lay
    if (ctx.parentCs) { const it = itemOf(el, ctx.parentCs); if (it.abs || it.grow || it.stretch) f.item = it }
    out.push(f)
    const here = { left: r.left, top: r.top }, dctx = info ? { texts: [], inDs: true } : ctx
    if (formEl) return formText(el, cs, here, kids, dctx.texts)
    for (const n of el.childNodes) n.nodeType === 3 ? textNode(n, cs, here, kids, dctx.texts, role(el)) : walk(n, kids, here, { ...dctx, parentCs: cs })
    if (info) {
      const mods = dsMods(el, info), icons = [], flat = (ks, ox, oy) => ks.forEach((k) => { if (k.t === 'icon') icons.push({ ...k, x: k.x + ox, y: k.y + oy }); else if (k.kids) flat(k.kids, ox + k.x, oy + k.y) })
      flat(kids, 0, 0)
      const tx = dctx.texts.length
      if (info.name === 'Button' && icons.length) { if (!tx) mods.push('only'); else mods.push(icons[0].x < r.width / 2 ? 'left' : 'right') }
      f.ds = { name: info.name, mods, texts: dctx.texts }
      if (info.name === 'Avatar') f.ds.color = colExact(parseColor(cs.color), 'Text')
    }
  }

  const rcs = getComputedStyle(root), kids = [], ctx = { texts: [] }
  const bgOf = [document.documentElement, document.body, root].map((e) => parseColor(getComputedStyle(e).backgroundColor)).reverse().find((c) => c.a > 0) ?? { r: 1, g: 1, b: 1, a: 1 }
  const top = { t: 'frame', name: name || document.title || 'Page', x: 0, y: 0, w: size.w, h: size.h, fill: colExact({ ...bgOf, a: 1 }, 'Surface'), stroke: null, sw: 0, sides: null, radius: 0, clip: true, opacity: 1, fx: [], kids }
  const here = { left: 0, top: 0 }
  for (const n of root.childNodes) n.nodeType === 3 ? textNode(n, rcs, here, kids, ctx.texts, '') : walk(n, kids, here, ctx)
  return top
}

// Audit helper: every computed padding, gap and margin on the page that is not on the DS spacing scale, grouped by value and class.
const SCALE = new Set([0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 80, 96, 120, 128, 144, 160, 192, 256, 320, 384])
export function auditCss(root = document.body) {
  const out = {}, seen = { elements: 0, values: 0 }
  const props = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap']
  for (const el of root.querySelectorAll('*')) {
    if (el instanceof SVGElement || /^(SCRIPT|STYLE)$/.test(el.tagName)) continue
    const cs = getComputedStyle(el); if (cs.display === 'none') continue
    seen.elements++
    const cls = [...el.classList].find((c) => c.startsWith('hot-')) ?? el.tagName.toLowerCase()
    for (const p of props) {
      const v = parseFloat(cs[p]); if (!v) continue
      seen.values++
      if (!SCALE.has(Math.round(v * 100) / 100)) { const k = `${p.replace('padding', 'pad-').replace('Gap', '-gap')} ${v}px`; (out[k] ??= { n: 0, cls: new Set() }).n++; if (out[k].cls.size < 4) out[k].cls.add(cls) }
    }
  }
  return { ...seen, offScale: Object.entries(out).sort((a, b) => b[1].n - a[1].n).map(([k, e]) => `${k} ×${e.n}  ${[...e.cls].join(', ')}`) }
}
