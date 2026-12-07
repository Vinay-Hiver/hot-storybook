// Syncs Figma-Extension (Chrome extension + Figma plugin) with Storybook's latest icons, tokens, and components.
// Usage: node scripts/sync-figma-extension.mjs [--force] [--bump] [--check]
import { execSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const args = new Set(process.argv.slice(2))
const force = args.has('--force')
const bump = args.has('--bump')
const checkOnly = args.has('--check')

// The built extension is only needed on a maintainer's machine: never install or build it on CI or Vercel (a deploy stays fast and cannot fail here).
if ((process.env.VERCEL || process.env.CI) && !force) {
  console.log('CI/Vercel build: skipping the Figma-Extension sync.')
  process.exit(0)
}

const root = process.cwd()
const extDir = path.join(root, 'Figma-Extension')
if (!existsSync(extDir)) {
  console.log('Figma-Extension/ not present; skipping.')
  process.exit(0)
}

const walkFiles = (dir) => {
  if (!existsSync(dir)) return []
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full))
    else out.push(full)
  }
  return out
}

const mtime = (p) => (existsSync(p) ? statSync(p).mtimeMs : 0)

const inputs = [
  path.join(root, 'tokens/icons-raw/all.json'),
  path.join(root, 'src/icons/iconData.ts'),
  path.join(root, 'src/tokens/tokens.json'),
  path.join(root, 'src/tokens/typography.css'),
  path.join(extDir, 'build.mjs'),
  path.join(extDir, 'extension/manifest.json'),
  path.join(extDir, 'extension/lib/tokens.json'),
  path.join(extDir, 'plugin/build.mjs'),
  ...walkFiles(path.join(extDir, 'src')).filter((f) => !f.endsWith('codec.generated.js')),
  ...walkFiles(path.join(extDir, 'plugin/src')),
]

const outputs = [
  path.join(extDir, 'extension/dist/content.js'),
  path.join(extDir, 'extension/dist/json.js'),
  path.join(extDir, 'extension/dist/dev.js'),
  path.join(extDir, 'extension/dist/clipboard.js'),
  path.join(extDir, 'plugin/code.js'),
]

const newestInput = Math.max(...inputs.map(mtime))
const oldestOutput = Math.min(...outputs.map(mtime))
const stale = newestInput > oldestOutput

if (!checkOnly && (force || bump || stale)) {
  if (!existsSync(path.join(extDir, 'node_modules'))) {
    console.log('Installing Figma-Extension dependencies...')
    execSync('npm install --silent --no-audit --no-fund', { cwd: extDir, stdio: 'inherit' })
  }
  if (bump) {
    const manifestPath = path.join(extDir, 'extension/manifest.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const parts = manifest.version.split('.').map(Number)
    parts[2] = (parts[2] || 0) + 1
    manifest.version = parts.join('.')
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
    console.log(`Bumped extension/plugin version to ${manifest.version}`)
  }
  execSync('node build.mjs', { cwd: extDir, stdio: 'inherit' })
  execSync('node plugin/build.mjs', { cwd: extDir, stdio: 'inherit' })
} else if (!checkOnly) {
  console.log('Figma-Extension bundles are up to date.')
}

// Parity audit: Storybook <-> Figma-Extension
const extTokens = JSON.parse(readFileSync(path.join(extDir, 'extension/lib/tokens.json'), 'utf8'))
const sbTokens = JSON.parse(readFileSync(path.join(root, 'src/tokens/tokens.json'), 'utf8'))
const pluginCode = readFileSync(path.join(extDir, 'plugin/code.js'), 'utf8')
const pluginData = JSON.parse(pluginCode.match(/const DATA = (\{.*?\});\n/s)[1])

// 1. Icons parity
const iconDataSrc = readFileSync(path.join(root, 'src/icons/iconData.ts'), 'utf8')
const iconData = JSON.parse(iconDataSrc.match(/export const iconData[^=]*= (\{.*\})/s)[1])
const GEOM = ['d', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'y1', 'x2', 'y2']
const missingIcons = []
for (const [name, sizes] of Object.entries(iconData)) {
  for (const [sz, els] of Object.entries(sizes)) {
    const sig = els.map(([tag, attrs]) => tag + ':' + GEOM.filter((a) => a in attrs).map((a) => `${a}=${attrs[a]}`).join(',')).join('|')
    if (!pluginData.icons[sig]) missingIcons.push(`${name}@${sz}`)
  }
}

// 2. Color tokens parity
const missingColors = []
for (const [fam, roles] of Object.entries(sbTokens.styleTokens || {})) {
  for (const [role, arr] of Object.entries(roles)) {
    for (const item of arr) {
      const k = `${fam}/${role}/${item.label}`
      if (!(k in extTokens.colors)) missingColors.push(k)
    }
  }
}

// 3. Spacing & radius parity
const extVars = new Set(extTokens.variables.map((v) => v.name))
const missingSpacing = (sbTokens.numeric?.spacing || []).map((s) => `spacing/${s.key}`).filter((k) => !extVars.has(k))
const missingRadius = (sbTokens.numeric?.radius || []).map((r) => `radius/${r.key}`).filter((k) => !extVars.has(k))

// 4. Typography parity
const typoCss = readFileSync(path.join(root, 'src/tokens/typography.css'), 'utf8')
const extStyleSet = new Set(Object.keys(extTokens.styles).map((s) => s.toLowerCase().replace(/[\s_-]+/g, '/')))
const sbStyleNames = [...typoCss.matchAll(/--text-([a-z0-9-]+):/g)].map((m) => m[1].replace(/-/g, '/'))
const missingStyles = sbStyleNames.filter((n) => !extStyleSet.has(n))

console.log(
  `Parity: ${Object.keys(iconData).length} icons (${missingIcons.length} missing in plugin), ` +
  `${Object.keys(extTokens.colors).length} colours (${missingColors.length} missing), ` +
  `${Object.keys(pluginData.spacing).length}/${(sbTokens.numeric?.spacing || []).length} spacings, ` +
  `${Object.keys(pluginData.radius).length}/${(sbTokens.numeric?.radius || []).length} radii, ` +
  `${Object.keys(extTokens.styles).length}/${sbStyleNames.length} text styles`
)

if (missingIcons.length) console.warn('  Icons missing in plugin DATA.icons:', missingIcons.join(', '))
if (missingColors.length) console.warn('  Colours missing in extension/lib/tokens.json (re-extract from Figma):', missingColors.join(', '))
if (missingSpacing.length) console.warn('  Spacings missing in extension/lib/tokens.json:', missingSpacing.join(', '))
if (missingRadius.length) console.warn('  Radii missing in extension/lib/tokens.json:', missingRadius.join(', '))
if (missingStyles.length) console.log('  Text styles without Figma key in tokens.json (fallback to Inter font/size/lh):', missingStyles.join(', '))

if (checkOnly && (stale || missingIcons.length || missingColors.length)) {
  process.exitCode = 1
}
