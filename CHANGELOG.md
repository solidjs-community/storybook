# storybook-solidjs-vite

## 11.0.3

### Patch Changes

- ec9a59c: Remove unused `@volar/language-core` and `@volar/typescript` dependencies by using TypeScript's `LanguageServiceHost` directly in `SolidComponentMetaProject`.

## 11.0.2

### Patch Changes

- 2ad8843: Support Storybook 11.0.8's list-based docgen and story docs provider APIs while keeping compatibility with Storybook 11.0.0–11.0.7.
  - `createDocgenProvider` and `experimental_storyDocsProvider` check at runtime whether Storybook passes a single entry or a list, returning settled results per input when called with a list.
  - Batch docgen and story docs calls share one module resolver across the batch, and docgen preloads each project's component files before TypeScript builds its program.

## 11.0.1

### Patch Changes

- 1dc4ffa: Fix Solid 2 stories disappearing when a toolbar global changes. Toggling Outline or Grid, or changing the Background, emptied the story canvas, and any story that re-ran this way lost its live Controls. The story now runs once, as a component body does, and later args and globals reach it through the stores.

## 11.0.0

### Major Changes

- 9699e59: ### CSF 4 types on Storybook 11's meta-args model

  `SolidPreview`, `SolidMeta` and `SolidStory` now build on core's `MetaInput`, `MetaTypes`, `StoryArgs`, `TypedMetaArgKeys` and `PreviewAddonEntry`, like `@storybook/react`.
  - Meta args need no `as const`. `meta.input.args` is typed as the component declares those props.
  - **Breaking:** every key in meta args must be an arg (a prop, a typed `render` arg, a decorator arg, or one declared with `preview.type<{ args }>()`).
  - **Breaking:** args set to `fn()` in meta are typed as the component declares them. Use `mocked()` from `storybook/test` for the mock API.
  - `meta.type<S>()` returns a `SolidMeta`, so its stories keep the `.story()` overloads and `story.Component`.
  - **Breaking:** `definePreview()` requires `addons`. Pass `[]` if you have none. Addon preview namespaces are accepted.
  - **Breaking:** the second type argument of `SolidMeta` is the union of arg names set in meta, not the meta input type.

  See `MIGRATION.md` → "CSF 4 types".

- 9699e59: ### Docgen server (Storybook 11)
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

### Minor Changes

- 9699e59: Bring the server docgen payload in line with `@storybook/react`:
  - `description` now merges the meta docblock with the component's JSDoc (the meta wins, like React), and the payload carries `summary` from `@summary`. Subcomponents get `summary` too.
  - A story file whose meta has no `component` returns an `error` named `No component found`. A component whose file cannot be read returns `No component import found`. Both include a code frame at the meta and the story source. A declared subcomponent with no import returns its own `No component import found` error. Before, these returned nothing.
  - The component id comes from Storybook's `getComponentIdFromEntry`.
  - The payload `path` is now the story file import path, as Storybook's `DocgenPayload` type defines it. Before, it was the component file path. Subcomponent `path` is still the component file.
  - Fix `internal_getArgTypesData` for absolute component paths, which `@storybook/addon-vitest` passes. Component tests no longer get `null` argTypes. Relative paths now resolve against the Storybook project root instead of `process.cwd()`.
  - The payload no longer carries `import` for the component itself; story docs serve the file's import block. A subcomponent's `import` uses the component's package name when that package is importable, like story docs.
  - A story file whose meta has no `component` is matched to a component by its title, like React, instead of returning `No component found`. Story docs use the same match.
  - Name a subcomponent payload by its declared key (`{ Header: Card.Header }` documents `Header`), as React does.

- 9699e59: Story snippets can follow the controls. Each story's snippet now comes with a template, and the preview fills it with the current args, like `@storybook/react`. Turn it on with `features.experimentalLiveServerSnippets: true`. Solid's namespaced attributes, such as `use:tooltip={args.label}`, follow the controls too.
- 9699e59: ### Portable stories and a `./node` entry
  - `setProjectAnnotations`, `composeStory`, `composeStories` and `INTERNAL_DEFAULT_PROJECT_ANNOTATIONS` are exported from the package root, like `@storybook/react`. They use the Solid renderer annotations, so plain Vitest, Jest or Playwright CT can render Solid stories. `composeStories` also takes CSF 4 modules that have no `export default`. With `@storybook/addon-vitest` you do not need them. The root entry now has a `browser` condition ahead of `node`, so Vitest in a DOM environment loads the preview API instead of the Node entry. Solid 1 projects alias `storybook-solidjs-vite/renderer/preview-addon` to `storybook-solidjs-vite/renderer/solid1` in their Vitest config (see [TESTING.md](https://github.com/solidjs-community/storybook/blob/main/TESTING.md#solid-1-in-manual-vitest-tests)).
  - New `storybook-solidjs-vite/node` subpath for `.storybook/main.ts` (`defineMain`, `StorybookConfig`). `storybook automigrate csf-factories` writes this import, which did not resolve before.

- 9699e59: Story docs match `@storybook/react`'s payload:
  - `import` lists the components and imported arg values the snippets use, so **Show code** prepends a working import block.
  - A component in a publishable package is imported by its package name; app-private packages keep the story's import.
  - Story JSDoc `@summary` is served as `summary`.
  - Args read from other files, such as `...Base.args` of an imported story, resolve in snippets instead of being reported as unresolved.
  - `features.experimentalCodeExamples` is no longer set by the preset or read by the framework, as in `@storybook/react`: the docgen server always generates snippets. Turn snippets off with `framework.options.docgen: false`.
  - Without `meta.component`, the component is matched by the story title and the payload `name` is the last title segment, like React. The component id comes from Storybook's `getComponentIdFromEntry`.

### Patch Changes

- 9699e59: The docgen server's TypeScript program manager now builds on Storybook's `storybook/internal/component-meta`, like `@storybook/react`. Tsconfig lookup is unchanged. Two visible differences:
  - The heap-pressure warning uses Storybook's wording and shows once per process.
  - A file with no `tsconfig.json` or `jsconfig.json` above it now gets the intended default compiler options (`strict`, `allowJs`, `jsx: preserve`). Before, they were ignored.

- 9699e59: Docgen fixes to match Storybook 11's other frameworks:
  - The components manifest reports its engine as `solid-component-meta` instead of `react-component-meta`, and docgen payloads carry `renderer: 'solid'`.
  - With `framework.options.docgen: false`, the manifest no longer reports a docgen engine.
  - Ghost stories (addon-vitest) reuse one TypeScript program instead of building a new one for every component.

- 9699e59: Honor `framework.options.docgen: false` by disabling the docgen server.
- 9699e59: Build against the released Storybook 11 packages: `@storybook/builder-vite` is now `^11.0.0`.
- 9699e59: Support Storybook 11's ESTree csf-tools. Storybook 11 removes `storybook/internal/babel`, so code snippets, the component manifest and docgen now read story files through `storybook/internal/csf-tools`. Snippets keep the story's code as written instead of reprinting it, and read args and `render` with the same story-shape helpers as Storybook's React renderer: through local constants, spreads, `Story.args` assignments and story aliases.
- 9699e59: Fix several code snippet and component docs issues:
  - A story whose args use a value built from other local names (for example `const label = prefix + '!'`) now gets a warning next to its snippet, saying which names could not be resolved. Before, the snippet looked complete but did not work when copied.
  - A `render` function that reads parameters other than `args`, such as `(args, context) => …`, keeps those parameters in the snippet instead of leaving them undefined.
  - Multi-line `children` added to a tag split over several lines are now indented to match the line they land on.
  - Components imported with `import Button = require('./Button')`, or with `import Button = UI.Button` through a namespace import, now get their props in docs. A name that only points into a namespace declared in the story file is no longer listed as a component.
  - Arg names written as computed keys (`['size']`, ``[`size`]``) or as numbers now count as story args when docs decide which props to show.

- 9699e59: Match two small React behaviors:
  - `.test()` stories (`test-fn` tag) now throw React's error when `features.experimentalTestSyntax` is `false`. The flag stays on by default.
  - The `create-storybook` templates document every `Button` and `Header` prop: JSDoc `@param` types in JS and doc comments in TS. Server docgen now shows prop types and descriptions in JS projects. The JS `Page` template now imports `Header`.

- 9699e59: Support the story docs and live snippet APIs in Storybook 11.
- 9699e59: Support the released Storybook 11.0.0 packages, including component documentation extraction. The minimum supported Storybook version is now 11.0.0.

## 10.7.4

### Patch Changes

- c222daa: Fix Solid 2 first render so story args and globals are committed before a new reactive reader mounts.

## 10.7.3

### Patch Changes

- 9e700ca: Fix `Story.Component` so props stay reactive when a CSF factory story is rendered outside the Storybook canvas.

## 10.7.2

### Patch Changes

- 17a6c29: Detect Solid 1 vs 2 from the `solid-js` package Node resolves next to `.storybook`, so Bun isolated installs and `catalog:` specifiers no longer look like a missing dependency.

  Fix version detection under Bun `linker = "isolated"` ([#68](https://github.com/solidjs-community/storybook/issues/68)).

- 17a6c29: Align integration dependencies with Storybook 10.6 and Solid 2.0.0-rc.6.

  Drop `storybook-solidjs-vite/experimental-playwright`. Storybook 10.6 removed experimental Playwright CT (`createPlaywrightTest`);

- 17a6c29: Build JS and declarations with `tsdown` instead of `tsup` + `tsc` emit, so published `.d.ts` files use NodeNext-legal relative specifiers.

  Fix public types under `moduleResolution: "nodenext"` ([#67](https://github.com/solidjs-community/storybook/issues/67)).

## 10.7.1

### Patch Changes

- 15d74bd: Rewrite the CLI example components to avoid Solid 1-only `mergeProps`/`splitProps`, so `create-storybook --type=solid` works on both Solid 1 and Solid 2. Fixes [#57](https://github.com/solidjs-community/storybook/issues/57).

## 10.7.0

### Minor Changes

- 698a324: ### Docgen & autodocs
  - Pin Solid component-meta to `@typescript/typescript6` so prop extraction no longer depends on the consumer's installed `typescript` version (including TypeScript 7 projects without a programmatic compiler API).
  - Exclude Solid JSX-only namespaces from extracted props and Controls: `use:`, `prop:`, `attr:`, `bool:`, `on:`, and `oncapture:` (compile-time JSX syntax, not meaningful Storybook args). Fixes [#56](https://github.com/solidjs-community/storybook/issues/56).
  - Fix `./renderer` package export types path (`dist/renderer/index.d.ts`).

  ### Build
  - Split JS and declaration emit (`tsup` + `tsc`) and rewrite dev-only `solid-js-next` imports in published output.

  ### Compatibility
  - Align Storybook integration dependencies with Storybook **10.5.x**.
  - Peer range already includes Vite **8**; lab example updated to validate against it.

## 10.6.0

### Minor Changes

- 8f3e296: Improved autodocs types/args generation

## 10.5.2

### Patch Changes

- ff64120: Fix for Solid 1

## 10.5.1

### Patch Changes

- 560d2e9: Fix for Solid 2

## 10.5.0

### Minor Changes

- bd143ec: Unify Solid 1 and Solid 2 logic

## 10.4.0

### Minor Changes

- ad5de44: Reorganize renderer, preview API & internal modules

## 10.3.0

### Minor Changes

- 7c5101a: Enable static Autodocs code snippets by default via Storybook's experimental code examples pipeline.
  - Add `generateCodeSnippet` AST helper and `experimental_enrichCsf` preset hook
  - Enable `features.experimentalCodeExamples` by default; opt out in `.storybook/main.ts`
  - Include per-story `snippet` fields in the components manifest

- 7c5101a: Replace react-docgen-typescript with solid-component-meta for Controls, Docs, and the components manifest.
  - Add `componentManifest/` pipeline: TypeScript LanguageService extraction, Vite `__docgenInfo` injection, and manifest hooks (`experimental_manifests`, `internal_getArgTypesData`)
  - Enable components manifest debugger by default (`features.componentsManifest`); opt out of docgen via `framework.options.docgen: false`
  - Trim runtime docs layer to RCM-only (`entry-preview-argtypes` reads injected `__docgenInfo`); remove legacy acorn/propTypes docgen (~1500 lines)
  - Make `framework.options` optional in `StorybookConfig`
  - Add `bun run typecheck`; exclude CLI `template/` from TypeScript project (scaffold files, not built)
  - Update README and MIGRATION for RCM, manifest debugger, and Storybook MCP

### Patch Changes

- 7c5101a: Fix CSF4 story arg types and published SolidComponent inference

## 10.2.0

### Minor Changes

- 28b8951: Replace react-docgen-typescript with solid-component-meta for Controls, Docs, and the components manifest.
  - Add `componentManifest/` pipeline: TypeScript LanguageService extraction, Vite `__docgenInfo` injection, and manifest hooks (`experimental_manifests`, `internal_getArgTypesData`)
  - Enable components manifest debugger by default (`features.componentsManifest`); opt out of docgen via `framework.options.docgen: false`
  - Trim runtime docs layer to RCM-only (`entry-preview-argtypes` reads injected `__docgenInfo`); remove legacy acorn/propTypes docgen (~1500 lines)
  - Make `framework.options` optional in `StorybookConfig`
  - Add `bun run typecheck`; exclude CLI `template/` from TypeScript project (scaffold files, not built)
  - Update README and MIGRATION for RCM, manifest debugger, and Storybook MCP

### Patch Changes

- 28b8951: Fix CSF4 story arg types and published SolidComponent inference

## 10.1.2

### Patch Changes

- 1582b23: Fix CSF4 story arg types and published SolidComponent inference

## 10.1.1

### Patch Changes

- fa5706c: Fix git path in package

## 10.1.0

### Minor Changes

- 9058c6f: ### Solid 2 support

  Solid 2 projects should import types and APIs from `storybook-solidjs-vite/next` in stories, preview, and other app code for correct Solid 2 typings:

  ```ts
  import type { Preview, Meta, StoryObj } from "storybook-solidjs-vite/next";
  ```

  You can still import from `storybook-solidjs-vite` without `/next` on Solid 2, but that may produce TypeScript errors because those types target the Solid 1 renderer.

  In `.storybook/main.ts`, both framework names are valid:
  - `storybook-solidjs-vite` — auto-detects Solid version from installed `solid-js` (works for Solid 2 projects)
  - `storybook-solidjs-vite/next` — pins the Solid 2 renderer explicitly

  ```ts
  // Either is fine for a Solid 2 app
  framework: "storybook-solidjs-vite";
  framework: "storybook-solidjs-vite/next";
  ```

  Solid 1 projects keep using `storybook-solidjs-vite` for imports and framework config.

  ### CSF Next (optional)

  `definePreview`, `preview.meta`, and `meta.story` are also available on both Solid 1 and Solid 2. CSF 3 (`Meta`, `StoryObj`, default export meta) continues to work; migrate to CSF Next when you want factory-based typing, not as a requirement for Solid 2.

  ```ts
  // .storybook/main.ts
  import { defineMain } from "storybook-solidjs-vite/node";

  export default defineMain({
    framework: { name: "storybook-solidjs-vite/next" },
  });
  ```

  ```ts
  // .storybook/preview.tsx
  import { definePreview } from "storybook-solidjs-vite/next";
  ```

  ### Removals
  - **Removed `setProjectAnnotations`** — it only mattered for portable stories, which this integration does not support. If you adopt CSF Next, use `definePreview` in `.storybook/preview` and import that preview in story files.

  ### Internal

  Large refactor of renderer internals: shared preview pipeline, separate Solid 1 / Solid 2 renderers, and streamlined docgen integration.

## 10.0.13

### Patch Changes

- 28dd848: Component type fix

## 10.0.12

### Patch Changes

- b1e9733: Update deps

## 10.0.11

### Patch Changes

- f1a29bd: Update readme

## 10.0.10

### Patch Changes

- 9c29c1f: Add vite v8 to peerDependencies

## 10.0.9

### Patch Changes

- a148c37: chore: Added template files for storybook native CLI

## 10.0.8

### Patch Changes

- 9c504c3: Fix #22 and #23

## 10.0.7

### Patch Changes

- 8583b1e: version bump

## 10.0.6

### Patch Changes

- 5b1cb90: Reactivity fix (?)

## 10.0.5

### Patch Changes

- a8fbb10: chore: Refactor type imports and fix build config for declarations

## 10.0.4

### Patch Changes

- dadba20: Fix error with story render

## 10.0.3

### Patch Changes

- c07a6b8: chore: Update package files and build config

## 10.0.2

### Patch Changes

- 2bd67c2: Fix storybook tests

## 10.0.1

### Patch Changes

- 30482d3: Fix #15

## 10.0.0-rc.0

### Patch Changes

- Support for Storybook 10 rc.0

## 10.0.0-beta.0

### Minor Changes

- Support for Storybook 10 beta.2
- Package now builds only in ESM format
- Simplified configuration for docgen

## 9.0.2

### Patch Changes

- 7cd5760: chore: cleanup deps

## 9.0.1

### Patch Changes

- 3d0c18d: fix: ensure @storybook/builder-vite is required properly to prevent missing module error in yarn setups

## 9.0.0

### Minor Changes

- a47cdca: Storybook v9 Support
