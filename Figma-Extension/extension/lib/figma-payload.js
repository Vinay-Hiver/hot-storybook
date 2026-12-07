// Builds Figma's clipboard message: your layers + the DS token definitions they use, so styles and variables stay linked on paste.
import { layoutText } from './figma-text.js'
const SESSION = 3400
let next = 1
export const guid = () => ({ sessionID: SESSION, localID: next++ })
export const resetGuids = () => { next = 1 }
const ID = { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0 }
const at = (x, y) => ({ ...ID, m02: x, m12: y })
const rgbaOf = (c) => ({ r: c.r, g: c.g, b: c.b, a: c.a ?? 1 })

export class TokenBook {
  constructor(tokens) { this.t = tokens; this.usedVars = new Set(); this.usedStyles = new Set(); this.varByKey = Object.fromEntries(tokens.variables.map((v) => [v.key, v])) }
  /** A solid paint bound to a DS colour variable, e.g. 'Slate/Text/Body'. Falls back to plain rgb when given {r,g,b}. */
  paint(nameOrRgb, opacity = 1) {
    if (typeof nameOrRgb !== 'string') return { type: 'SOLID', color: rgbaOf(nameOrRgb), opacity, visible: true, blendMode: 'NORMAL', authoredColor: { space: 'DEFAULT', c0: nameOrRgb.r, c1: nameOrRgb.g, c2: nameOrRgb.b, c3: nameOrRgb.a ?? 1 } }
    const c = this.t.colors[nameOrRgb]; if (!c) throw new Error('Unknown colour token ' + nameOrRgb)
    this.usedVars.add(c.key)
    return { type: 'SOLID', color: rgbaOf(c.color), opacity, visible: true, blendMode: 'NORMAL', colorVar: { value: { alias: { assetRef: { key: c.key, version: c.version } } }, dataType: 'ALIAS', resolvedDataType: 'COLOR' }, authoredColor: { space: 'DEFAULT', c0: c.color.r, c1: c.color.g, c2: c.color.b, c3: c.color.a ?? 1 } }
  }
  style(name) { const s = this.t.styles[name]; if (!s) throw new Error('Unknown text style ' + name); this.usedStyles.add(name); return { assetRef: { key: s.key, version: s.version } } }
  /** Definition nodes for everything used: the base document, variables with their alias chain and sets, text styles. */
  supportNodes() {
    const vars = new Map(); const add = (key) => { if (vars.has(key)) return; const v = this.varByKey[key]; if (!v) return; vars.set(key, v); for (const e of v.variableDataValues?.entries ?? []) { const a = e.variableData?.value?.alias?.assetRef; if (a) add(a.key) } }
    this.usedVars.forEach(add)
    const setKeys = new Set([...vars.values()].map((v) => v.variableSetID.assetRef.key))
    return [...this.t.base, ...this.t.variableSets.filter((s) => setKeys.has(s.key)), ...vars.values(), ...[...this.usedStyles].map((n) => this.t.styles[n])]
  }
}
const frameBase = { visible: true, opacity: 1, strokeWeight: 1, strokeAlign: 'INSIDE', strokeJoin: 'MITER', proportionsConstrained: false, frameMaskDisabled: false }
/** Sort key for the nth child of a parent (Figma orders siblings by these strings). */
export const pos = (i) => String.fromCharCode(33 + Math.floor(i / 8836) % 94, 33 + Math.floor(i / 94) % 94, 33 + i % 94)
export const nextPos = (parent) => pos(parent._n = (parent._n ?? -1) + 1)
export function frame({ name, x = 0, y = 0, w, h, fill, parent, position, radius, stroke, strokeWeight, sides, clip = false, effects, opacity = 1 }) {
  const n = { ...frameBase, frameMaskDisabled: !clip, guid: guid(), phase: 'CREATED', type: 'FRAME', name, opacity, size: { x: w, y: h }, transform: at(x, y), parentIndex: parent ? { guid: parent.guid, position: position ?? nextPos(parent) } : undefined, fillPaints: fill ? [fill] : [] }
  if (Array.isArray(radius)) { const [tl, tr, br, bl] = radius; Object.assign(n, { rectangleCornerRadiiIndependent: true, rectangleTopLeftCornerRadius: tl, rectangleTopRightCornerRadius: tr, rectangleBottomRightCornerRadius: br, rectangleBottomLeftCornerRadius: bl, cornerRadius: tl }) }
  else if (radius) n.cornerRadius = radius
  if (stroke) { n.strokePaints = [stroke]; n.strokeWeight = strokeWeight ?? 1; if (sides) Object.assign(n, { borderStrokeWeightsIndependent: true, borderTopWeight: sides.t, borderRightWeight: sides.r, borderBottomWeight: sides.b, borderLeftWeight: sides.l }) }
  if (effects?.length) n.effects = effects
  return n
}
export function text({ name, x = 0, y = 0, w, chars, style, styleDef, fill, parent, position, fontSize, lineHeight, weight = 400, fonts, blobs, fontMeta, align, opacity = 1 }) {
  const L = layoutText({ fonts, weight, text: chars, fontSize, lineHeight, width: w ?? null, blobBase: blobs.length, fontMeta })
  blobs.push(...L.newBlobs)
  return { guid: guid(), phase: 'CREATED', parentIndex: { guid: parent.guid, position: position ?? nextPos(parent) }, type: 'TEXT', name: name ?? chars.slice(0, 40), styleIdForText: style, fontSize, textAlignVertical: 'TOP', lineHeight: { value: lineHeight, units: 'PIXELS' }, fontName: styleDef.fontName, textData: { characters: chars, lines: chars.split('\n').map(() => ({ lineType: 'PLAIN', styleId: 0, indentationLevel: 0, sourceDirectionality: 'AUTO', listStartOffset: 0, isFirstLineOfList: false })) }, fontVariantCommonLigatures: true, fontVariantContextualLigatures: true, letterSpacing: { value: 0, units: 'PIXELS' }, fontVersion: '', textUserLayoutVersion: 5, textExplicitLayoutVersion: 1, fontVariations: [], textBidiVersion: 1, emojiImageSet: 'APPLE', visible: true, opacity, size: { x: w ?? L.size.x, y: L.size.y }, transform: at(x, y), strokeWeight: 1, strokeAlign: 'OUTSIDE', strokeJoin: 'MITER', fillPaints: [fill], textDecorationSkipInk: true, horizontalConstraint: 'MIN', autoRename: false, verticalConstraint: 'MIN', textAutoResize: w ? 'HEIGHT' : 'WIDTH_AND_HEIGHT', derivedTextData: L.derivedTextData, ...(align && align !== 'LEFT' ? { textAlignHorizontal: align } : {}) }
}
/** Assembles the message object ready for kiwi encoding. `layers` are top-level-first nodes whose parent is the page canvas. */
export function message({ tokens, book, nodes, blobs, rootGuids }) {
  for (const n of nodes) delete n._n
  const env = { ...tokens.envelope, pasteID: Math.floor(Math.random() * 1e9), clipboardSelectionRegions: [{ ...tokens.envelope.clipboardSelectionRegions[0], nodes: rootGuids }] }
  return { ...env, nodeChanges: [...book.supportNodes(), ...nodes], blobs }
}
