# Storybook 11 compatibility and React

Snapshot: Solid `7444847`, upstream Storybook `v11.0.0` (`8a7443609ea8ff8e32142e454b233aebbc5af5dc`), 2026-12-01. `npm view storybook dist-tags --json` returned `latest: 11.0.0` and `next: 11.1.0-alpha.0`.

## Definite compatibility break

`src/internal/componentManifest/solidComponentMeta/serializeComponentDoc.ts` imports `extractComponentJsDocInfo` from `storybook/internal/component-meta` and calls it while constructing component metadata. Storybook removed that export from `code/core/src/component-meta/index.ts` after rc.2; inspecting the installed rc.2 module with `node --input-type=module` returned a function. An ESM static import against stable cannot link when the worker module is loaded; typechecking the upgraded dependencies should also catch the missing export. This is a source-based conclusion; the stable runtime failure was not run.

Released React follows exported components through `followExport` and reads declaration docblocks via `readDeclarationDocs` (`code/renderers/react/src/componentManifest/getComponentImports.ts`). Its `buildReactComponentDocgen.ts` merges this metadata into descriptions, summary, tags and import overrides. Core's `csf-tools/jsdoc.ts` now exposes `extractDeclarationJSDocInfo`. This is not a drop-in replacement for the removed TypeScript-checker helper: compare declaration, re-export, aliases, overloads and tags as well as behavior when docgen is disabled.

## Version and configuration

`package.json` pins development `storybook` to `11.0.0-rc.2`, requires peer `^11.0.0-rc.2 || ^11.0.0`, and requests `@storybook/builder-vite` `^11.0.0-beta.3`. Both `examples/lab/package.json` and `examples/solid1/package.json` pin Storybook and addons to rc.2. Their lockfiles currently resolve the builder to beta.3. `bun install --frozen-lockfile` in `.github/workflows/ci.yml` means the CI build, docgen and browser checks are against those older versions. `MIGRATION.md:14` says beta.0 and quotes a peer range that no longer matches the manifest. The package advertises stable compatibility, but these checks do not establish it.

The peer range accepts 11.0.0, while the beta builder range can resolve stable 11.x on a fresh install; that does not change the checked-in locks. Registry reports stable builder 11.0.0 has peer `storybook: ^11.0.0`.

## React comparison

- `src/preview/define-preview.ts` uses core's preview and CSF 4 types, requiring `addons` like released React. Solid creates a reactive `story.Component`, appropriate for its runtime. `src/preview/portable-stories.ts` implements compose APIs; Solid 1 requires the documented Vitest alias.
- `src/renderer/index.ts` exports manifest and both provider hooks, parallel to React's renderer preset. `src/framework/preset.ts` enables the server and installs Solid 1/2 aliases. Solid intentionally uses a bundled TypeScript 6 API, with no builder docgen fallback; React resolves the user's compiler and has optional fallback engines. These are design differences, not automatically defects.
- The Solid `features` preset always returns `docgenServer: docgenEnabled`, so its own function overwrites an existing false when the framework option remains enabled. Whether a user-level `features.docgenServer: false` takes precedence in the complete preset order needs an end-to-end check; no failure is claimed from this observation alone.
- Between rc.2 and 11.0.0 React changed `generateCodeSnippet.ts` to lay out long generated JSX tags with shared docs-tools helpers. Solid's `src/internal/codeExamples/generateCodeSnippet.ts` has not adopted those helpers. Compare resulting output and live holes, including Solid namespaced attributes; absence of matching formatting is not by itself a functional defect.
- Released React normalizes component and subcomponent paths relative to the story with `componentPathFromStory`, and relativizes metadata file paths. Inspect Solid's `docgen-worker.ts`, `getComponents.ts` and `manifests.ts` with linked packages and paths outside the project; applicability and user-visible impact remain unverified.
- `src/internal/componentManifest/docgen/storyDocsProvider.ts` resolves story snippets and imports and composes downstream provider output. The associated unit tests exist in `src/spec/componentManifest/`; the real stable service flow has not been tested.

Upstream rc.2-to-stable diff spans component extraction, JSDoc parsing, snippets and core CSF helpers. This is a targeted comparison, not a full audit of every changed path or feature. See the Storybook [11 migration guide](https://storybook.js.org/docs/11/releases/migration-guide) for published minimums and behavior.
