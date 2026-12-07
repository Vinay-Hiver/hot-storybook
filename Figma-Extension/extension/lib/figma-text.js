// Builds Figma's pre-computed text layout (derivedTextData + glyph outline blobs) so pasted text is drawn right away.
// Text is shaped with HarfBuzz (what Figma uses), so kerning and ligatures match. Fonts come from `loadFonts`.
// Glyph outlines are stored as: 0x00, then per contour [1 moveTo x y | 2 lineTo x y | 3 quadTo cx cy x y | 4 cubicTo ...] ending 0x00. Floats are little-endian, in em units, y up.
const f32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setFloat32(0, n, true); return b }

/** Loads fonts: `hb` is the harfbuzzjs module, `data` maps weight -> ArrayBuffer of the .ttf. */
export function loadFonts(hb, data) {
  const fonts = {}
  for (const [w, ab] of Object.entries(data)) {
    const font = new hb.Font(new hb.Face(new hb.Blob(ab))); const ex = font.hExtents(), upm = font.face.upem
    fonts[w] = { hb, font, upm, asc: ex.ascender / upm, desc: -ex.descender / upm, outlines: new Map() }
  }
  return fonts
}
const shape = (F, text) => { const buf = new F.hb.Buffer(); buf.addText(text); buf.guessSegmentProperties(); F.hb.shape(F.font, buf); const r = [buf.getGlyphInfos(), buf.getGlyphPositions()]; buf.destroy?.(); return r }
// SVG path (absolute M L Q C Z, y up) -> Figma blob
function pathBlob(d, upm) {
  const out = [0]; const push = (cmd, nums) => { out.push(cmd); nums.forEach((n) => out.push(...f32(n / upm))) }
  const toks = d.match(/[MLQCZ]|-?\d+(?:\.\d+)?/g) || []; let i = 0, open = false, sx = 0, sy = 0, cx = 0, cy = 0
  const num = () => parseFloat(toks[i++])
  const close = () => { if (!open) return; if (cx !== sx || cy !== sy) push(2, [sx, sy]); out.push(0); open = false }
  while (i < toks.length) {
    const c = toks[i++]
    if (c === 'M') { close(); sx = cx = num(); sy = cy = num(); open = true; push(1, [sx, sy]) }
    else if (c === 'L') { cx = num(); cy = num(); push(2, [cx, cy]) }
    else if (c === 'Q') { const a = num(), b = num(); cx = num(); cy = num(); push(3, [a, b, cx, cy]) }
    else if (c === 'C') { const a = num(), b = num(), c2 = num(), d2 = num(); cx = num(); cy = num(); push(4, [a, b, c2, d2, cx, cy]) }
    else if (c === 'Z') close()
  }
  close()
  return new Uint8Array(out)
}
/**
 * Lays text out in lines. Returns { derivedTextData, size, newBlobs }. `blobBase` = number of blobs already in the message.
 * `width` = wrap width in px (null = one line). `lineHeight` in px.
 */
export function layoutText({ fonts, weight, text, fontSize, lineHeight, width = null, blobBase, fontMeta }) {
  const F = fonts[weight], k = fontSize / F.upm
  const lines = []
  const paras = text.split('\n')
  for (const [pi, para] of paras.entries()) {
    let cur = [], w = 0
    // Line-break opportunities (UAX #14 subset): after spaces, and after / or - unless a digit follows (Figma wraps "Slate/" | "Text").
    for (const word of para.split(/(?<= )|(?<=[\/-])(?!\d)/)) {
      const [infos, pos] = shape(F, word); const adv = pos.reduce((a, p) => a + p.xAdvance, 0) * k
      const trail = word.endsWith(' ') ? pos[pos.length - 1].xAdvance * k : 0
      if (width && cur.length && w + adv - trail > width) { lines.push({ segs: cur, hard: false }); cur = []; w = 0 }
      cur.push({ word, infos, pos, x: w }); w += adv
    }
    lines.push({ segs: cur, hard: pi < paras.length - 1 })
  }
  const blobs = [], blobIndex = new Map(), glyphs = [], baselines = [], map = []
  const contentH = (F.asc + F.desc) * fontSize
  let first = 0, maxW = 0
  lines.forEach(({ segs: line, hard }, li) => {
    // Figma draws the baseline on a whole pixel (measured against real Figma text)
    const lineY = li * lineHeight, baseY = lineY + Math.round((lineHeight - contentH) / 2 + F.asc * fontSize)
    const startChar = first; let lineW = 0
    for (const seg of line) {
      let pen = seg.x
      seg.infos.forEach((gi, j) => {
        const gid = gi.codepoint, p = seg.pos[j], ch = first + gi.cluster
        if (!F.outlines.has(gid)) F.outlines.set(gid, F.font.glyphToPath(gid))
        const d = F.outlines.get(gid)
        while (map.length <= ch) map.push(pen + p.xOffset * k)
        if (d) {
          const key = weight + ':' + gid
          if (!blobIndex.has(key)) { blobIndex.set(key, blobBase + blobs.length); blobs.push({ bytes: pathBlob(d, F.upm) }) }
          glyphs.push({ commandsBlob: blobIndex.get(key), position: { x: pen + p.xOffset * k, y: baseY }, fontSize, firstCharacter: ch, advance: p.xAdvance / F.upm, rotation: 0 })
        }
        pen += p.xAdvance * k
      })
      first += seg.word.length; lineW = pen
    }
    maxW = Math.max(maxW, lineW)
    baselines.push({ position: { x: 0, y: baseY }, width: lineW, lineY, lineHeight, lineAscent: Math.floor(F.asc * fontSize), firstCharacter: startChar, endCharacter: first })
    if (hard) first += 1 // only a typed line break is a character
  })
  const size = { x: Math.ceil(maxW - 0.02), y: lines.length * lineHeight }
  const derivedTextData = {
    layoutSize: size, baselines, glyphs,
    fontMetaData: [{ key: fontMeta.key, fontLineHeight: F.asc + F.desc, fontDigest: fontMeta.fontDigest, fontStyle: fontMeta.fontStyle || 'NORMAL', fontWeight: fontMeta.fontWeight }],
    truncationStartIndex: -1, truncatedHeight: -1, logicalIndexToCharacterOffsetMap: map, derivedLines: lines.map(() => ({ directionality: 'LTR' })),
  }
  return { derivedTextData, size, newBlobs: blobs }
}
