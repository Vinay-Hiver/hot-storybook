// Matches what the page renders (computed colours, font size/weight/line-height) to DS tokens.
const WEIGHT = { Regular: 400, Medium: 500, 'Semi Bold': 600 }
export const snapWeight = (w) => (w <= 450 ? 400 : w <= 550 ? 500 : 600)
export function parseColor(css) {
  const m = /^rgba?\(([^)]+)\)$/.exec(css.trim())
  if (m) { const p = m[1].split(/[,\s/]+/).filter(Boolean).map(parseFloat); return { r: p[0] / 255, g: p[1] / 255, b: p[2] / 255, a: p[3] ?? 1 } }
  const ctx = (parseColor.ctx ??= document.createElement('canvas').getContext('2d')); ctx.fillStyle = '#000'; ctx.fillStyle = css
  const h = ctx.fillStyle; if (h.startsWith('#')) return { r: parseInt(h.slice(1, 3), 16) / 255, g: parseInt(h.slice(3, 5), 16) / 255, b: parseInt(h.slice(5, 7), 16) / 255, a: 1 }
  return parseColor(h)
}
export class CssTokens {
  constructor(tokens) {
    this.colors = Object.entries(tokens.colors).map(([name, c]) => ({ name, role: name.split('/')[1], color: c.color }))
    this.styles = new Map(Object.entries(tokens.styles).map(([n, s]) => [`${s.fontSize}|${s.lineHeight.value}|${WEIGHT[s.fontName.style]}`, n]))
  }
  /** DS colour token name for a colour, or null. role: 'Text' | 'Surface' | 'Border' guides ties. */
  colorToken(c, role) {
    if (c.a < 1) return null
    const hits = this.colors.filter((t) => Math.abs(t.color.r - c.r) < 0.004 && Math.abs(t.color.g - c.g) < 0.004 && Math.abs(t.color.b - c.b) < 0.004)
    if (!hits.length) return null
    return (hits.find((h) => h.role === role) ?? hits.find((h) => h.name.startsWith('Slate/')) ?? hits[0]).name
  }
  /** DS text style for size + weight. The line height picks between styles of the same size; a page that uses a slightly different line height still gets the DS style. */
  textStyle(fs, lh, weight) {
    const exact = this.styles.get(`${fs}|${lh}|${weight}`); if (exact) return exact
    const same = [...this.styles].filter(([k]) => { const [f, , w] = k.split('|').map(Number); return f === fs && w === weight })
    return same.sort((a, b) => Math.abs(+a[0].split('|')[1] - lh) - Math.abs(+b[0].split('|')[1] - lh))[0]?.[1] ?? null
  }
}
