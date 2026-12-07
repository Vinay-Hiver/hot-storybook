Maintainer notes for AI working in THIS repo (the Storybook). The designers' prototype instructions are in starter/CLAUDE.md and public/PRODUCT-GUIDE.md.
- HOT DS Figma file: https://www.figma.com/design/NH9zVKuqGYXraKuomW7niY/HOT-Design-System?node-id=103-16&t=GvcT4gRzXqI7yhhE-1
- `npm run storybook` runs it; run `npm run build-storybook` before pushing (it also runs `npm run agent-docs`).
- `npm run agent-docs` regenerates public/COMPONENTS.md, public/docs/, public/ICONS.md, refreshes starter/, and runs `npm run sync-extension` (which rebuilds Figma-Extension when Storybook icons/tokens/extension sources change). Never hand-edit starter/src except starter/src/App.tsx; starter/CLAUDE.md and starter/package.json are hand-maintained.
- public/PRODUCT-GUIDE.md is hand-written, AI-facing: add a PLAYBOOK line whenever a designer request needed a decision it did not make. Keep it terse.
- The designers' start: public/START-HERE.md, fetched from the raw GitHub URL in README.md (repo is public, branch main).
- LOG.md = history; THINGS_TO_BE_FIXED.md = open items only.
- Update a component's .mdx Docs page whenever its values change. Use spacing/radius/iconSize tokens when the value is exact. Never test in the browser unless asked.
- After changing what the starter needs (new asset, dependency, folder), copy starter/ to a scratch folder and run `npm install && npx tsc --noEmit && npx vite build` there: a missing file only shows when a designer runs it.
