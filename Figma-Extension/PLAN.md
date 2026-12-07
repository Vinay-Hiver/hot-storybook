# Figma extension: where we are and what is next

## Decision (to build next): extension + Figma plugin, no clipboard-format hacking
1. Chrome extension: on each prototype screen click **Add screen**; **Copy all** puts the captured tree (JSON) on the clipboard.
2. Figma plugin (one install per designer): paste into the plugin box, click **Import**. It builds every screen with the Plugin API: DS components (live library, right variant and label), DS text styles, colour variables, spacing/radius variables, auto-layout.
3. Why: one paste and one click for any number of screens; Figma lays text out itself; always uses the live library; does not depend on Figma's undocumented paste format.

## DS-linked scope (agreed)
Typography, colours, spacing/radius, and these components: Input (Input field, Text Input), Textarea, Dropdown, Tabs, Modal, Radio, Checkbox, Switch, Tooltip, Button, Tags, Avatar. Popover and SLA have no Figma component: plain frames with linked colours/text. Icons: swap for the DS Icon set (`Size=16px, Icon=<Name>`, names from tokens/icons-raw/all.json). Everything else stays plain frames.

## Reusable from what is built
- `src/capture.js` (DOM walk: frames, borders, radii, shadows, clipping, text lines), `src/css-tokens.js` (computed colour/typography to DS token), `extension/lib/tokens.json` (colour variables, text styles with Figma keys).
- Dev harness: `node build.mjs`, `node tools/serve-clipboard.mjs`, open a story at `iframe.html?id=...`, load `http://localhost:7777/capture.js`, run `window.__capture()`.

## Retired if the plugin route is built
The clipboard encoder (`src/encode.js`, `src/codec.generated.js`, `extension/lib/figma-payload.js`, `figma-text.js`, `schema.bin`, fonts) and the `tools/check-*` scripts. They work (paste with linked styles/variables, text matches Figma exactly) and can stay as a no-plugin fallback.

## Facts learned
- Paste carries styles/variables by key (`styleIdForText`, `colorVar`) but component instances need embedded copies of every component: stale and heavy. Hence the plugin.
- Figma uses Inter 3.19 (npm `@fontsource/inter@4.5.15`), baselines on whole pixels, line breaks after `/` and `-`.
- Prototype line height for 13px/500 labels is 18px; DS `body/sm/medium` is 19px.
- Storybook reloads when files in the repo change (the clipboard server writes `samples/`), which cuts a running capture short; retry.
- Nothing in Figma-Extension is committed yet.

## Status
- Plugin built in `plugin/` (see plugin/README.md); JSON capture in `src/capture-json.js` (bundle `extension/dist/json.js`). Not yet run inside Figma. Chrome extension built (`extension/manifest.json`, `src/entry-panel.js` -> `extension/dist/content.js`): toolbar icon opens/hides a panel (Add screen / Copy all / Clear) on any http(s) page, nothing runs automatically, list kept in chrome.storage across pages. Not yet loaded in Chrome. Old clipboard content script now builds to `dist/clipboard.js` (unused fallback).
- Library facts: Input has a richer set at key 656a… (text props, Size, State) than e3b0…; Button variants are Type/State/Icon/Size (no label prop).
- Versioning: every change to the extension or plugin bumps `version` in `extension/manifest.json` (the plugin window shows the same number). Rebuild with `node build.mjs && node plugin/build.mjs`.
