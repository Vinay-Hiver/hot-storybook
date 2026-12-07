// Walks a page's DOM and builds Figma nodes: frames (fills, borders, radii, shadows, clipping), text (DS text styles + colour variables), icons as named placeholders.
import { TokenBook, frame, text, message, resetGuids } from '../extension/lib/figma-payload.js'
import { layoutText } from '../extension/lib/figma-text.js'
import { CssTokens, parseColor, snapWeight } from './css-tokens.js'

const STYLE_NAME = { 400: 'Regular', 500: 'Medium', 600: 'Semi Bold' }
const num = (v) => parseFloat(v) || 0

export function capture({ root, tokens, fonts }) {
  resetGuids()
  const book = new TokenBook(tokens), css = new CssTokens(tokens), blobs = [], nodes = [], stats = { frames: 0, texts: 0, icons: 0, tokenColors: 0, rawColors: 0, styled: 0, unstyled: 0 }
  const canvas = { guid: { sessionID: 0, localID: 1 } }

  const paint = (c, role) => {
    const tok = css.colorToken(c, role)
    if (tok) { stats.tokenColors++; return book.paint(tok) }
    stats.rawColors++
    return book.paint({ r: c.r, g: c.g, b: c.b }, c.a)
  }
  const visibleRect = (el) => el.getBoundingClientRect()
  const nameOf = (el) => {
    const c = [...el.classList].find((k) => k.startsWith('hot-')) ?? [...el.classList][0]
    return c ?? el.tagName.toLowerCase()
  }
  const shadows = (cs) => {
    if (!cs.boxShadow || cs.boxShadow === 'none') return []
    const out = []; const re = /(rgba?\([^)]+\))\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px(?:\s+(-?[\d.]+)px)?(\s+inset)?/g; let m
    while ((m = re.exec(cs.boxShadow))) { const c = parseColor(m[1]); out.push({ type: m[6] ? 'INNER_SHADOW' : 'DROP_SHADOW', color: { r: c.r, g: c.g, b: c.b, a: c.a }, offset: { x: num(m[2]), y: num(m[3]) }, radius: num(m[4]), spread: num(m[5]), visible: true, blendMode: 'NORMAL', showShadowBehindNode: false }) }
    return out
  }

  function textFrom(str, el, cs, fr, pr, geom) {
    // geom: { x, y, lines: [string], widthDom, hasWrap }
    const fs = num(cs.fontSize), lhDom = cs.lineHeight === 'normal' ? Math.round(fs * 1.21) : num(cs.lineHeight)
    const weight = snapWeight(parseInt(cs.fontWeight) || 400), styleName = css.textStyle(fs, lhDom, weight)
    // The DS style decides the line height; keep the text's first line where the page has it.
    const lh = styleName ? tokens.styles[styleName].lineHeight.value : lhDom
    geom.y += (lhDom - lh) / 2
    const tr = cs.textTransform
    const conv = (s) => (tr === 'uppercase' ? s.toUpperCase() : tr === 'lowercase' ? s.toLowerCase() : tr === 'capitalize' ? s.replace(/\b\w/g, (c) => c.toUpperCase()) : s)
    const lines = geom.lines.map(conv).filter((l) => l.length), preserve = /^pre/.test(cs.whiteSpace)
    if (!lines.length) return
    const joined = lines.join(preserve ? '\n' : ' ')
    const base = { fonts, weight, fontSize: fs, lineHeight: lh, blobBase: 0, fontMeta: tokens.fonts[`Inter|${STYLE_NAME[weight]}`] }
    let w
    if (lines.length > 1) {
      const maxLine = Math.max(...lines.map((l) => layoutText({ ...base, text: l }).size.x))
      const ok = (width) => layoutText({ ...base, text: joined, width }).derivedTextData.baselines.length === lines.length
      w = [maxLine, maxLine + 1, geom.widthDom].find(ok) ?? maxLine
    }
    const color = parseColor(cs.color)
    const styleDef = styleName ? tokens.styles[styleName] : { fontName: { family: 'Inter', style: STYLE_NAME[weight], postscript: '' } }
    const node = text({ name: joined.slice(0, 40), x: geom.x - pr.left, y: geom.y - pr.top, w, chars: joined, style: styleName ? book.style(styleName) : undefined, styleDef, fill: paint(color, 'Text'), parent: fr, fontSize: fs, lineHeight: lh, weight, fonts, blobs, fontMeta: base.fontMeta, align: lines.length > 1 ? ({ center: 'CENTER', right: 'RIGHT', end: 'RIGHT' }[cs.textAlign] ?? 'LEFT') : 'LEFT', opacity: 1 })
    nodes.push(node); stats.texts++; styleName ? stats.styled++ : stats.unstyled++
  }

  function addTextNode(tn, el, cs, fr, pr) {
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
    const clean = preserve ? lines : lines.map((l) => l.replace(/\s+/g, ' ').trim())
    if (!first) return
    const lh = cs.lineHeight === 'normal' ? Math.round(num(cs.fontSize) * 1.21) : num(cs.lineHeight)
    textFrom(raw, el, cs, fr, pr, { x: minLeft, y: first.top - (lh - first.height) / 2, lines: clean, widthDom: maxRight - minLeft })
  }

  function addFormText(el, cs, fr, pr) {
    const val = el.tagName === 'SELECT' ? el.selectedOptions[0]?.text : el.value || el.getAttribute('placeholder')
    if (!val) return
    const r = el.getBoundingClientRect(), lh = cs.lineHeight === 'normal' ? Math.round(num(cs.fontSize) * 1.21) : num(cs.lineHeight)
    const placeholder = !el.value && el.tagName !== 'SELECT'
    const pcs = placeholder ? getComputedStyle(el, '::placeholder') : cs
    textFrom(val, el, { ...Object.fromEntries(['fontSize', 'lineHeight', 'fontWeight', 'textTransform', 'whiteSpace', 'textAlign'].map((k) => [k, cs[k]])), color: pcs.color }, fr, pr, { x: r.left + num(cs.paddingLeft) + num(cs.borderLeftWidth), y: r.top + (r.height - lh) / 2, lines: [val], widthDom: r.width })
  }

  function walk(el, fr, pr) {
    if (!(el instanceof Element) || /^(SCRIPT|STYLE|LINK|META|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) return
    const cs = getComputedStyle(el)
    if (cs.display === 'none') return
    const r = el.getBoundingClientRect()
    if (cs.display !== 'contents' && r.width <= 1 && r.height <= 1) return
    const isSvg = el instanceof SVGElement
    if (isSvg && el.tagName.toLowerCase() !== 'svg') return
    const bg = parseColor(cs.backgroundColor), hasBg = bg.a > 0
    const bw = { t: num(cs.borderTopWidth), r: num(cs.borderRightWidth), b: num(cs.borderBottomWidth), l: num(cs.borderLeftWidth) }
    const bcol = { t: cs.borderTopStyle, r: cs.borderRightStyle, b: cs.borderBottomStyle, l: cs.borderLeftStyle }
    for (const k of 't r b l'.split(' ')) if (bcol[k] === 'none' || bcol[k] === 'hidden') bw[k] = 0
    const hasBorder = bw.t + bw.r + bw.b + bw.l > 0
    const fx = shadows(cs)
    const clip = ['overflow-x', 'overflow-y'].some((p) => cs.getPropertyValue(p) !== 'visible')
    const opacity = parseFloat(cs.opacity)
    const radii = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map((v) => (v.endsWith('%') ? (num(v) / 100) * Math.min(r.width, r.height) : num(v)))
    const hasRadius = radii.some((v) => v > 0)
    const component = [...el.classList].some((c) => c.startsWith('hot-') && !c.includes('__') && !c.includes('--'))
    const styled = hasBg || hasBorder || fx.length || (clip && hasRadius) || opacity < 1
    const kids = el.children.length

    const formEl = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)
    const make = isSvg || formEl || styled || (component && kids > 0) || clip && kids > 0 && el === root
    if (!make) { for (const n of el.childNodes) n.nodeType === 3 ? addTextNode(n, el, cs, fr, pr) : walk(n, fr, pr); return }

    const borderColor = hasBorder ? parseColor(cs[['borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor'][['t', 'r', 'b', 'l'].findIndex((k) => bw[k] > 0)]]) : null
    const uniform = hasBorder && bw.t === bw.r && bw.r === bw.b && bw.b === bw.l
    const f = frame({
      name: isSvg ? 'Icon' : nameOf(el), x: r.left - pr.left, y: r.top - pr.top, w: r.width, h: r.height,
      fill: hasBg ? paint(bg, 'Surface') : null, parent: fr, radius: radii.every((v) => v === radii[0]) ? radii[0] : radii,
      stroke: hasBorder ? paint(borderColor, 'Border') : null, strokeWeight: uniform ? bw.t : Math.max(bw.t, bw.r, bw.b, bw.l), sides: hasBorder && !uniform ? bw : null,
      clip: clip && !isSvg, effects: fx, opacity: isNaN(opacity) ? 1 : opacity,
    })
    nodes.push(f); stats.frames++
    if (isSvg) { stats.icons++; return }
    const here = { left: r.left, top: r.top }
    if (formEl) { addFormText(el, cs, f, here); return }
    for (const n of el.childNodes) n.nodeType === 3 ? addTextNode(n, el, cs, f, here) : walk(n, f, here)
  }

  const rr = root.getBoundingClientRect()
  const top = frame({ name: document.title || 'Page', x: 0, y: 0, w: rr.width, h: rr.height, fill: paint(parseColor(getComputedStyle(root).backgroundColor.replace('rgba(0, 0, 0, 0)', 'rgb(255,255,255)')), 'Surface'), parent: canvas, clip: true })
  top.parentIndex.position = '!'; nodes.push(top)
  const here = { left: rr.left, top: rr.top }
  for (const n of root.childNodes) n.nodeType === 3 ? addTextNode(n, root, getComputedStyle(root), top, here) : walk(n, top, here)
  return { book, nodes, blobs, topGuid: top.guid, stats, tokens }
}
export { message }
