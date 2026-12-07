// Turns the decoded "Token sampler" clipboard sample into extension/lib/tokens.json: every DS variable (with its alias chain) and text style, as Figma stores them.
import fs from 'node:fs'
const m = JSON.parse(fs.readFileSync('samples/message.json', 'utf8'))
const ns = m.nodeChanges
const keyOf = (g) => `${g.sessionID}:${g.localID}`
const variableSets = ns.filter((n) => n.type === 'VARIABLE_SET')
const variables = ns.filter((n) => n.type === 'VARIABLE')
const styles = {}
for (const n of ns.filter((n) => n.type === 'TEXT' && n.styleType === 'TEXT')) { const c = { ...n }; delete c.derivedTextData; styles[n.name] = c }
const colors = {}
for (const n of ns.filter((n) => n.type === 'ROUNDED_RECTANGLE')) { const p = n.fillPaints?.[0]; const a = p?.colorVar?.value?.alias?.assetRef; if (a) colors[n.name] = { key: a.key, version: a.version, color: p.color } }
const fonts = {}
for (const n of ns.filter((n) => n.type === 'TEXT' && n.derivedTextData?.fontMetaData)) for (const f of n.derivedTextData.fontMetaData) fonts[`${f.key.family}|${f.key.style}`] = { key: f.key, fontDigest: f.fontDigest, fontWeight: f.fontWeight, fontStyle: f.fontStyle }
const base = ns.filter((n) => n.type === 'DOCUMENT' || (n.type === 'CANVAS'))
const envelope = { ...m }; delete envelope.nodeChanges; delete envelope.blobs
fs.writeFileSync('extension/lib/tokens.json', JSON.stringify({ variableSets, variables, styles, colors, base, envelope, fonts }))
fs.copyFileSync('samples/schema.bin', 'extension/lib/schema.bin')
console.log(Object.keys(fonts).join(' ; '))
console.log('sets', variableSets.length, 'variables', variables.length, 'styles', Object.keys(styles).length, 'colors', Object.keys(colors).length, 'bytes', fs.statSync('extension/lib/tokens.json').size)
console.log(Object.keys(styles).join(', ')); console.log(['Slate/Text/Body', 'Slate/Surface/White', 'Slate/Border/Light'].map((k) => k + ' ' + JSON.stringify(colors[k])).join('\n'))
