# HOT Prototype Import (Figma plugin)

Install: Figma desktop > Plugins > Development > Import plugin from manifest > `plugin/manifest.json`. The HOT Design System library must be enabled in the file.
Use: paste the copied capture into the box, click Import. Screens land to the right of existing content.

- Rebuild after editing `src/` or the tokens: `node plugin/build.mjs` (writes `code.js`).
- Capture side (dev): `node build.mjs`, load `extension/dist/json.js` on a story, run `await window.__copyJson('Screen name')`; paste into the plugin. Payload: `{ v: 1, screens: [tree] }`, tree built by `src/capture-json.js`.
- Component keys and what they swap: `src/data.mjs`. Variants are picked by matching the prototype's class modifiers (`hot-btn--primary`, `--md`, disabled, checked) to variant values (aliases in `ALIAS` in `src/main.js`).
- Not done: spacing variables (frames use absolute positions, no auto-layout), Popover/SLA stay plain frames.

## Extension
Load: chrome://extensions > Developer mode > Load unpacked > `Figma-Extension/extension`. Rebuild with `node build.mjs` in `Figma-Extension`. Nothing runs until you click the extension's toolbar icon on a page (works on localhost and hosted prototypes; click again to hide). The panel appears bottom-right: name the screen, Add screen (repeat per screen/state), Copy all, then paste in the plugin.
