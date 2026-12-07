// Figma plugin: builds the captured prototype screens with the Plugin API, linked to the live HOT Design System (components, text styles, colour and radius variables).
figma.showUI(__html__, { width: 420, height: 340 })
figma.ui.postMessage({ type: 'version', text: DATA.version })

const STYLE_NAME = { 400: 'Regular', 500: 'Medium', 600: 'Semi Bold' }
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '')
const ROLE = { placeholder: 'text', value: 'text' }
const cache = { style: new Map(), variable: new Map(), set: new Map() }
const log = { layouts: 0, layoutsSkipped: 0, spaceVars: 0, styles: 0, colors: 0, rawColors: 0, comps: 0, icons: 0, svgIcons: 0, frames: 0, texts: 0, notes: new Set() }

async function importVar(key) {
  if (!cache.variable.has(key)) cache.variable.set(key, figma.variables.importVariableByKeyAsync(key).catch(() => null))
  return cache.variable.get(key)
}
async function importStyle(key) {
  if (!cache.style.has(key)) cache.style.set(key, figma.importStyleByKeyAsync(key).catch(() => null))
  return cache.style.get(key)
}
async function paint(c) {
  let p = { type: 'SOLID', color: { r: c.r, g: c.g, b: c.b }, opacity: c.a }
  const key = c.tk && DATA.colors[c.tk]
  const v = key && (await importVar(key))
  if (v) { p = figma.variables.setBoundVariableForPaint(p, 'color', v); log.colors++ } else log.rawColors++
  return p
}
const effects = (fx) => fx.map((e) => ({ type: e.inner ? 'INNER_SHADOW' : 'DROP_SHADOW', color: { r: e.c[0], g: e.c[1], b: e.c[2], a: e.c[3] }, offset: { x: e.x, y: e.y }, radius: e.blur, spread: e.spread, visible: true, blendMode: 'NORMAL' }))

async function applyRadius(f, radius) {
  const corners = ['topLeftRadius', 'topRightRadius', 'bottomRightRadius', 'bottomLeftRadius']
  const rs = Array.isArray(radius) ? radius : [radius, radius, radius, radius]
  for (let i = 0; i < 4; i++) {
    f[corners[i]] = rs[i]
    const hit = rs[i] > 0 && Object.values(DATA.radius).find((r) => r.value === rs[i])
    const v = hit && (await importVar(hit.key))
    if (v) f.setBoundVariable(corners[i], v)
  }
}

// Auto-layout: turn a frame into an auto-layout frame when the page lays it out with flexbox, then check that every child ended up where the page has it
// (within 3px); if any child moved, undo it and keep the absolute positions. So auto-layout never changes how the screen looks.
async function bindSpace(f, prop, px) {
  const hit = DATA.spacing[px]
  const v = hit && (await importVar(hit))
  if (!v) return
  try { f.setBoundVariable(prop, v); if (Math.abs(f[prop] - px) > 0.01) { f[prop] = px; log.notes.add(`spacing variable for ${px}px has another value in the library, left unlinked`) } else log.spaceVars++ } catch (e) {}
}
async function applyLayout(f, n) {
  const L = n.lay, kids = f.children
  if (!L || kids.length < 2 || kids.length !== n.kids.length) return
  const was = kids.map((k) => ({ x: k.x, y: k.y, w: k.width, h: k.height }))
  const H = L.dir === 'H', [pt, pr, pb, pl] = L.pad
  f.layoutMode = H ? 'HORIZONTAL' : 'VERTICAL'
  f.primaryAxisSizingMode = 'FIXED'; f.counterAxisSizingMode = 'FIXED'
  // Setting layoutMode shrinks f to hug its children before FIXED takes effect; restore the captured size before laying out kids.
  f.resize(Math.max(n.w, 0.01), Math.max(n.h, 0.01))
  if (L.wrap && H) { f.layoutWrap = 'WRAP'; f.counterAxisSpacing = L.crossGap }
  f.itemSpacing = L.main === 'SPACE_BETWEEN' ? 0 : L.gap
  f.paddingTop = pt; f.paddingRight = pr; f.paddingBottom = pb; f.paddingLeft = pl
  f.primaryAxisAlignItems = L.main; f.counterAxisAlignItems = L.cross
  const innerCross = (H ? n.h - pt - pb : n.w - pl - pr)
  kids.forEach((k, i) => {
    const it = n.kids[i].item || {}
    if (it.abs) { k.layoutPositioning = 'ABSOLUTE'; return }
    if (it.grow) k.layoutGrow = 1
    if (it.stretch && Math.abs((H ? was[i].h : was[i].w) - innerCross) <= 3 && k.type !== 'TEXT') k.layoutAlign = 'STRETCH'
  })
  const moved = Math.abs(f.width - n.w) > 3 || Math.abs(f.height - n.h) > 3 || kids.some((k, i) => {
    if (n.kids[i].item && n.kids[i].item.abs) return false
    return Math.abs(k.x - was[i].x) > 3 || Math.abs(k.y - was[i].y) > 3 || Math.abs(k.width - was[i].w) > 3 || Math.abs(k.height - was[i].h) > 3
  })
  if (moved) {
    if (L.wrap && H) f.layoutWrap = 'NO_WRAP'
    f.layoutMode = 'NONE'
    f.resize(Math.max(n.w, 0.01), Math.max(n.h, 0.01))
    kids.forEach((k, i) => { k.layoutPositioning = 'AUTO'; k.layoutGrow = 0; k.layoutAlign = 'INHERIT'; k.x = was[i].x; k.y = was[i].y; if (Math.abs(k.width - was[i].w) > 0.01 || Math.abs(k.height - was[i].h) > 0.01) k.resize(Math.max(was[i].w, 0.01), Math.max(was[i].h, 0.01)) })
    log.layoutsSkipped++
    return
  }
  if (L.main !== 'SPACE_BETWEEN') await bindSpace(f, 'itemSpacing', L.gap)
  if (L.wrap && H) await bindSpace(f, 'counterAxisSpacing', L.crossGap)
  for (const [prop, px] of [['paddingTop', pt], ['paddingRight', pr], ['paddingBottom', pb], ['paddingLeft', pl]]) await bindSpace(f, prop, px)
  // If a non-stretched, non-space-between flex wrapper matches its DS children closely, hug along the primary axis so minor font-width diffs (e.g. 1-2px on Buttons) don't leave trailing space.
  if (L.main !== 'SPACE_BETWEEN' && !L.wrap && !(n.item && n.item.grow) && !kids.some((k) => k.layoutGrow === 1)) {
    const targetPrimary = H ? n.w : n.h
    f.primaryAxisSizingMode = 'AUTO'
    const hugged = H ? f.width : f.height
    if (Math.abs(hugged - targetPrimary) > 4) {
      f.primaryAxisSizingMode = 'FIXED'
      f.resize(Math.max(n.w, 0.01), Math.max(n.h, 0.01))
    }
  }
  log.layouts++
}

async function buildFrame(n, parent) {
  if (n.ds) { const inst = await tryDs(n, parent); if (inst) return inst }
  const f = figma.createFrame()
  parent.appendChild(f)
  f.name = n.name; f.x = n.x; f.y = n.y; f.resize(Math.max(n.w, 0.01), Math.max(n.h, 0.01))
  f.fills = n.fill ? [await paint(n.fill)] : []
  if (n.stroke) {
    f.strokes = [await paint(n.stroke)]; f.strokeAlign = 'INSIDE'
    if (n.sides) { f.strokeTopWeight = n.sides.t; f.strokeRightWeight = n.sides.r; f.strokeBottomWeight = n.sides.b; f.strokeLeftWeight = n.sides.l } else f.strokeWeight = n.sw
  }
  await applyRadius(f, n.radius)
  f.clipsContent = !!n.clip; f.opacity = n.opacity
  if (n.fx.length && n.fill) f.effects = effects(n.fx)
  else if (n.fx.length) {
    // Shadows on a frame with no fill follow its children's shapes (the text gets a ghost edge). A hard inset shadow is a line on one side
    // (the tab bar's underline), so draw it as a line; any other shadow on an empty frame is skipped.
    for (const e of n.fx) {
      if (e.inner && !e.blur && !e.spread && (!!e.x !== !!e.y)) {
        const line = figma.createRectangle(); f.appendChild(line); f.insertChild(0, line)
        const t = Math.abs(e.x || e.y), vert = !!e.y
        line.name = 'inset line'; line.resize(vert ? n.w : t, vert ? t : n.h)
        line.x = vert ? 0 : e.x > 0 ? 0 : n.w - t; line.y = vert ? (e.y > 0 ? 0 : n.h - t) : 0
        line.fills = [{ type: 'SOLID', color: { r: e.c[0], g: e.c[1], b: e.c[2] }, opacity: e.c[3] }]
        log.notes.add('an inset shadow on an empty frame was drawn as a line')
      } else log.notes.add('a shadow on a frame with no fill was skipped (it would blur its text)')
    }
  }
  log.frames++
  for (const k of n.kids) await build(k, f)
  if (n.lay && !f.children.some((c) => c.name === 'inset line')) await applyLayout(f, n)
  return f
}

async function buildText(n, parent) {
  const t = figma.createText()
  parent.appendChild(t)
  const styleKey = n.style && DATA.styles[n.style]
  const style = styleKey && (await importStyle(styleKey))
  const font = style ? style.fontName : { family: 'Inter', style: STYLE_NAME[n.weight] || 'Regular' }
  await figma.loadFontAsync(font)
  t.fontName = font; t.fontSize = n.size; t.lineHeight = { unit: 'PIXELS', value: n.lh }
  t.textAlignHorizontal = n.align.toUpperCase()
  t.fills = [await paint(n.color)]
  t.name = n.lines.join(' ').slice(0, 40)
  const setStyle = async () => { if (style) { await t.setTextStyleIdAsync(style.id); log.styles++ } }
  t.x = n.x; t.y = n.y
  if (n.truncate) {
    t.characters = n.lines[0]; t.textAutoResize = 'NONE'; t.resize(Math.max(n.w, 1), Math.max(n.lh, 1))
    try { t.textTruncation = 'ENDING' } catch (e) {}
  } else if (n.lines.length === 1) { t.characters = n.lines[0]; t.textAutoResize = 'WIDTH_AND_HEIGHT' }
  else {
    // Wrap like the page: fixed width; if Figma breaks differently, use the page's own line breaks.
    t.characters = n.lines.join(' '); t.textAutoResize = 'HEIGHT'; t.resize(Math.ceil(n.w) + 2, t.height)
    await setStyle()
    if (Math.round(t.height / n.lh) !== n.lines.length) { t.characters = n.lines.join('\n'); t.textAutoResize = 'WIDTH_AND_HEIGHT' }
    log.texts++; t.x = n.x; t.y = n.y
    if (n.ls) t.letterSpacing = { unit: 'PIXELS', value: n.ls }
    return t
  }
  await setStyle(); log.texts++; t.x = n.x; t.y = n.y
  if (n.ls) t.letterSpacing = { unit: 'PIXELS', value: n.ls }
  return t
}

async function importSet(name) {
  if (cache.set.has(name)) return cache.set.get(name)
  const reg = DATA.components[name]; let found = null
  for (const key of reg.keys) {
    try { found = { node: await figma.importComponentSetByKeyAsync(key), set: true }; break } catch (e) {}
    try { found = { node: await figma.importComponentByKeyAsync(key), set: false }; break } catch (e) {}
  }
  cache.set.set(name, found)
  return found
}

// Class modifiers (e.g. "primary", "md", "disabled") -> extra words that name the same Figma variant value.
const ALIAS = { secondaryfilled: ['filled'], removable: ['close', 'stroke'], regular: ['regulardefault'], lightblue: ['info'], default: ['neutral'], error: ['invalid'], invalid: ['error'], success: ['validated'], checked: ['selected'], red: ['error'], green: ['success'], yellow: ['warning'], light: ['info'], small: ['sm'], large: ['lg'] }
// Pick the variant that matches the most modifiers: an option named by a modifier, or a True/Yes option of a property named by one.
// Same score: the variant closest in height to the page (this is how Tag and Avatar sizes are chosen).
function pickVariant(set, mods, h, off) {
  const defs = set.componentPropertyDefinitions, want = new Set(mods.map(norm))
  for (const w of [...want]) for (const a of ALIAS[w] || []) want.add(a)
  const chosen = {}
  for (const [k, d] of Object.entries(defs)) {
    if (d.type !== 'VARIANT') continue
    const hit = d.variantOptions.find((o) => want.has(norm(o))) || (want.has(norm(k)) && d.variantOptions.find((o) => /^(true|yes)$/i.test(o)))
    if (hit) chosen[k] = hit
  }
  for (const k of off || []) { const d = Object.entries(defs).find(([n, x]) => x.type === 'VARIANT' && norm(n) === k); if (d && !chosen[d[0]]) { const no = d[1].variantOptions.find((o) => /^(false|no)$/i.test(o)); if (no) chosen[d[0]] = no } }
  const dv = set.defaultVariant.variantProperties || {}
  let best = set.defaultVariant, bestScore = -1
  for (const c of set.children) {
    const vp = c.variantProperties || {}
    // a point per matched modifier, a hair for every other property that keeps the component's default value (so an unstated State stays Default)
    const score = Object.entries(chosen).filter(([k, v]) => vp[k] === v).length + 0.01 * Object.entries(vp).filter(([k, v]) => !chosen[k] && dv[k] === v).length
    if (score > bestScore || (score === bestScore && Math.abs(c.height - h) < Math.abs(best.height - h))) { best = c; bestScore = score }
  }
  return best
}

// d = the captured node's `ds` part: { name, mods, texts }, plus `icons` (every icon inside, relative to the component).
async function setTexts(inst, d, name) {
  const props = inst.componentProperties, textProps = Object.entries(props).filter(([, p]) => p.type === 'TEXT')
  const todo = d.texts.slice(), set = {}
  for (const [key] of textProps) {
    const base = norm(key.split('#')[0])
    let i = todo.findIndex((t) => { const r = norm(ROLE[t.role] || t.role); return t.role && (base === r || base.startsWith(r)) })
    if (i < 0 && (textProps.length === 1 || DATA.components[name].single)) i = 0
    if (i >= 0) { set[key] = todo[i].s; todo.splice(i, 1) }
  }
  // Show/hide switches follow what the page actually shows (label, helper, suffix/counter, required marker).
  const SHOW = { showlabel: ['label'], showhelper: ['helper'], showsuffix: ['suffix', 'count', 'affix'], required: ['required'] }
  for (const [key, p] of Object.entries(props)) {
    const want = SHOW[norm(key.split('#')[0])]
    if (p.type === 'BOOLEAN' && want) set[key] = d.texts.some((t) => want.some((w) => String(t.role).includes(w))) || (want[0] === 'suffix' && d.icons.length > 0)
  }
  // Fonts of the instance's own text must be loaded before editing.
  for (const t of inst.findAllWithCriteria({ types: ['TEXT'] })) for (const s of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(s.fontName)
  try { if (Object.keys(set).length) inst.setProperties(set) } catch (e) { log.notes.add(`${name}: could not set text (${e.message})`) }
  if (!textProps.length && todo.length) {
    // No text properties (e.g. Button, Tab, Avatar): write the captured texts into the instance's text layers, top-left first.
    const layers = inst.findAllWithCriteria({ types: ['TEXT'] }).filter((t) => t.visible).sort((a, b) => a.absoluteTransform[1][2] - b.absoluteTransform[1][2] || a.absoluteTransform[0][2] - b.absoluteTransform[0][2])
    const used = todo.splice(0, layers.length)
    for (const [i, t] of used.entries()) { try { layers[i].characters = t.s } catch (e) { log.notes.add(`${name}: text layer not editable`) } }
    // Text layers the page has no text for (e.g. a Tab's count badge): hide the layer, or the nested part that holds it.
    for (const l of layers.slice(used.length)) { const holder = l.parent && l.parent.id !== inst.id && l.parent.type !== 'COMPONENT' ? l.parent : l; holder.visible = false }
    return
  }
  if (todo.length) log.notes.add(`${name}: ${todo.length} text(s) not mapped (${todo.map((t) => t.role || '?').join(', ')}; props: ${textProps.map(([k]) => k.split('#')[0]).join(', ') || 'none'})`)
}

// Icons drawn inside a component (e.g. a Button's): swap the instance's icon slots for the DS icons the page shows, left to right.
// Icons the component has no slot for are returned, to be placed on top of it (never dropped).
async function swapIcons(inst, d) {
  const icons = d.icons.slice().sort((a, b) => a.x - b.x), loose = []
  if (!icons.length) return loose
  const imp = await importSet('Icon')
  const slots = []
  if (imp && imp.set) {
    for (const i of inst.findAllWithCriteria({ types: ['INSTANCE'] })) {
      if (!i.visible) continue
      const main = await i.getMainComponentAsync() // the sync `mainComponent` is not allowed in this plugin's document access mode
      if (main && main.parent && main.parent.key === imp.node.key) slots.push(i)
    }
    slots.sort((a, b) => a.absoluteTransform[0][2] - b.absoluteTransform[0][2])
  }
  for (const [i, ic] of icons.entries()) {
    const names = DATA.icons[ic.sig] || [], name = names.find((x) => x.startsWith(`Size=${Math.round(ic.w)}px,`)) || names[0]
    const target = name && imp && imp.set && imp.node.children.find((c) => c.name === name)
    if (slots[i] && target) { slots[i].swapComponent(target); log.icons++ } else if (!slots[i]) loose.push(ic)
    else log.notes.add(`${d.name}: an icon is not in the DS icon set, left as the component's default`)
  }
  return loose
}

// Swap a captured element for its DS component. Returns null (and the element is built as plain frames instead) when the library has no such
// component or the best variant is not the size the page shows, so a mismatch never changes the layout.
async function tryDs(n, parent) {
  const d = n.ds, reg = DATA.components[d.name]
  if (!reg) return null
  const imp = await importSet(d.name)
  if (!imp) { log.notes.add(`${d.name}: not found in the library, drawn as plain frames`); return null }
  let mods = d.texts.some((t) => t.role === 'value') ? [...d.mods, 'filled'] : d.mods
  // A tab with no state named is the Default one (the component's own default variant can be Active).
  if (reg.dflt && !mods.some((m) => /^(active|hover)$/.test(m))) mods = [...mods, 'default']
  const main = imp.set ? pickVariant(imp.node, mods, n.h, reg.off) : imp.node
  if (reg.fit && !reg.fieldH && Math.abs(main.height - n.h) > 2) { log.notes.add(`${d.name}: no ${Math.round(n.h)}px variant (closest ${Math.round(main.height)}px), drawn as plain frames`); return null }
  const icons = []; const flat = (ks, ox, oy) => ks.forEach((k) => { if (k.t === 'icon') icons.push({ ...k, x: k.x + ox, y: k.y + oy }); else if (k.kids) flat(k.kids, ox + k.x, oy + k.y) })
  flat(n.kids, 0, 0)
  const dd = { ...d, icons }
  const inst = main.createInstance()
  parent.appendChild(inst); inst.x = n.x; inst.y = n.y; inst.name = n.name
  if (reg.stretch && Math.abs(inst.width - n.w) > 1) inst.resize(n.w, reg.stretchH ? n.h : inst.height)
  else if (d.name === 'Button' && n.w - inst.width > 12) inst.resize(n.w, inst.height)
  else if (reg.stretchH && Math.abs(inst.height - n.h) > 1) inst.resize(inst.width, n.h)
  await setTexts(inst, dd, d.name)
  if (reg.fieldH) {
    // The Field is a fixed 128px; let it hug its text, then add bottom padding up to the page's height.
    const field = inst.findOne((x) => x.name === 'Field')
    if (field) { field.layoutSizingVertical = 'HUG'; field.paddingBottom = Math.max(0, field.paddingBottom + (n.h - inst.height)) }
    if (Math.abs(inst.height - n.h) > 2) { log.notes.add(`${d.name}: height ${Math.round(inst.height)}px vs ${Math.round(n.h)}px on the page, drawn as plain frames`); inst.remove(); return null }
  }
  if (reg.fitW && Math.abs(inst.width - n.w) > reg.fitW) { log.notes.add(`${d.name}: width ${Math.round(inst.width)}px vs ${Math.round(n.w)}px on the page, drawn as plain frames`); inst.remove(); return null }
  if (d.name === 'Avatar') {
    if (n.fill && (Math.abs(n.fill.r - 119 / 255) > 0.01 || Math.abs(n.fill.g - 173 / 255) > 0.01 || Math.abs(n.fill.b - 217 / 255) > 0.01)) inst.fills = [await paint(n.fill)]
    if (d.color && (Math.abs(d.color.r - 1) > 0.01 || Math.abs(d.color.g - 1) > 0.01 || Math.abs(d.color.b - 1) > 0.01)) {
      const p = await paint(d.color)
      for (const t of inst.findAllWithCriteria({ types: ['TEXT'] })) t.fills = [p]
    }
  }
  for (const ic of await swapIcons(inst, dd)) await buildIcon({ ...ic, x: ic.x + n.x, y: ic.y + n.y }, parent)
  log.comps++
  return inst
}

const isDefaultIconColor = (c) => Math.abs(c.r - 0x33 / 255) < 0.01 && Math.abs(c.g - 0x41 / 255) < 0.01 && Math.abs(c.b - 0x55 / 255) < 0.01

async function buildIcon(n, parent) {
  const names = DATA.icons[n.sig] || [], want = `Size=${Math.round(n.w)}px`
  const name = names.find((s) => s.startsWith(want + ',')) || names[0]
  const imp = name && (await importSet('Icon'))
  if (imp && imp.set) {
    const main = imp.node.children.find((c) => c.name === name)
    if (main) {
      const inst = main.createInstance(); parent.appendChild(inst); inst.x = n.x; inst.y = n.y; inst.name = name; log.icons++
      if (n.color && !isDefaultIconColor(n.color)) {
        const p = await paint(n.color)
        for (const v of inst.findAllWithCriteria({ types: ['VECTOR', 'BOOLEAN_OPERATION', 'LINE', 'ELLIPSE', 'RECTANGLE', 'POLYGON', 'STAR'] })) {
          if (!v.visible) continue
          if (v.strokes.length) v.strokes = [p]
          if (v.fills.length) v.fills = [p]
        }
      }
      return inst
    }
  }
  const s = figma.createNodeFromSvg(n.svg); parent.appendChild(s); s.x = n.x; s.y = n.y; s.name = 'Icon'; log.svgIcons++
  return s
}

async function build(n, parent) {
  if (n.t === 'frame') return buildFrame(n, parent)
  if (n.t === 'text') return buildText(n, parent)
  if (n.t === 'icon') return buildIcon(n, parent)
}

figma.ui.onmessage = async (m) => {
  if (m.type !== 'import') return
  try {
    let x = 0
    for (const c of figma.currentPage.children) x = Math.max(x, c.x + c.width)
    x = x ? x + 120 : 0
    const made = []
    for (const [i, s] of m.data.screens.entries()) {
      figma.ui.postMessage({ type: 'progress', text: `Building screen ${i + 1} of ${m.data.screens.length}…` })
      const f = await buildFrame({ ...s, x, y: 0 }, figma.currentPage)
      x += s.w + 120; made.push(f)
    }
    figma.currentPage.selection = made; figma.viewport.scrollAndZoomIntoView(made)
    const notes = [...log.notes]
    figma.ui.postMessage({ type: 'done', text: `Done: ${made.length} screen(s), ${log.comps} DS components, ${log.icons} DS icons (${log.svgIcons} drawn as vectors), ${log.styles}/${log.texts} texts with DS styles, ${log.colors} linked colours (${log.rawColors} raw), ${log.layouts} auto-layout frames (${log.layoutsSkipped} kept absolute), ${log.spaceVars} linked spacings.` + (notes.length ? '\n' + notes.join('\n') : '') })
  } catch (e) { figma.ui.postMessage({ type: 'error', text: e.message }) }
}
