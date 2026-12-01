---
"storybook-solidjs-vite": major
---

### Docgen server (Storybook 11)

- Add `experimental_docgenProvider` and `experimental_storyDocsProvider` so Controls, Docs, snippets, and the components manifest run on the Storybook server. The preset enables `features.docgenServer`.
- Resolve `meta.subcomponents` in the manifest.
- Find a story's component through directory indexes, barrel re-exports, tsconfig `paths` aliases and `.js` specifiers, and a package's declaration file, as Storybook's docgen does for React.
- Pick the tsconfig (including project `references`) whose `fileNames` contain the source file.
- Recycle the TypeScript LanguageService when heap pressure hits 70% of the V8 limit.

### Testing

- The CLI scaffold (`template/cli`) uses CSF 4 with a `.test()` on every story, and the preset turns on `experimentalTestSyntax` by default. Run the tests with `@storybook/addon-vitest`.

### Solid 2 default

- The default renderer is `solid2` (`preview-addon` → Solid 2 APIs). Solid 1 uses `solid1`; `STORYBOOK_ENV` and `parameters.renderer` are `'solid2'` and `'solid1'`.

### Storybook 11 peers

- Peer `storybook` is `^11.0.0`, plus the 11.1 to 11.4 prereleases so `npm` accepts them. Vite peer is `^6.3 || ^7 || ^8`.
- CLI template stories import `.storybook/preview` (CSF 4). Register `@storybook/addon-docs` via `definePreview` in that file.

### Breaking

- Stop auto-injecting the Solid Vite plugin. Add it in `vite.config.ts` yourself — Storybook 8+ already stopped doing this for other frameworks. Solid 2 uses `@solidjs/vite-plugin`; Solid 1 stays on `vite-plugin-solid@^2`.
- Remove preview `__docgenInfo` injection and `experimental_enrichCsf`; Autodocs snippets and Controls come from the docgen server only.
- Stop shipping `src/` and remove the `code` export condition, which pointed at it. Imports still resolve to `dist/`.
- Remove the typed `features.experimentalDocgenServer` option. Turn docgen off with `framework.options.docgen: false`.
- Rename the renderer subpaths `storybook-solidjs-vite/renderer/solid-legacy` and `solid-next` to `storybook-solidjs-vite/renderer/solid1` and `solid2`. The renderer ids `'solid'` and `'solid-next'` are now `'solid1'` and `'solid2'`.
- Solid 1 projects that run stories in plain Vitest alias `storybook-solidjs-vite/renderer/preview-addon` to `storybook-solidjs-vite/renderer/solid1`, because the root entry now loads the Solid 2 renderer. See `MIGRATION.md`.
