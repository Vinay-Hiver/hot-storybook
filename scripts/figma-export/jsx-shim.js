// Wraps every named function component in a <hot-node> marker so the rendered HTML keeps the component tree (name + simple props).
import { createRequire } from 'node:module'
const real = createRequire(import.meta.url)('react/jsx-dev-runtime')
export const Fragment = real.Fragment
const simple = (v) => ['string', 'number', 'boolean'].includes(typeof v)
export function jsxDEV(type, props, key, isStatic, source, self) {
  const el = real.jsxDEV(type, props, key, isStatic, source, self)
  if (typeof type === 'function' && /^[A-Z]/.test(type.name || '') && !type.$$typeof) {
    const p = {}
    for (const [k, v] of Object.entries(props || {})) if (k !== 'children' && simple(v)) p[k] = v
    return real.jsxDEV('hot-node', { 'data-c': type.name, 'data-p': JSON.stringify(p), children: el }, key, false, source, self)
  }
  return el
}
export const jsx = jsxDEV, jsxs = jsxDEV
