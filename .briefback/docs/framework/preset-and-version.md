# Preset and version routing

How the Node preset wires Storybook’s Vite builder, default features, and Solid 1 vs 2 resolution.

See also: [modules index](./modules.md), [package surface](./package-surface.md), [docgen](./docgen.md).

## Storybook version

Peer: `storybook: ^11.0.0 || ^11.1.0-0 || ^11.2.0-0 || ^11.3.0-0 || ^11.4.0-0`. A prerelease only satisfies a range that names its own `major.minor.patch`, so each upcoming minor needs its `-0` entry; extend the list when Storybook goes past 11.4. `@storybook/builder-vite` is a dependency at `^11.0.0-beta.3`.

The floor comes from two upstream changes:

- `11.0.0-beta.0` brought storybookjs/storybook#36613: `storybook/internal/babel` is gone and `CsfFile` exposes ESTree, with the `csf-tools` helpers our snippet, manifest and docgen readers import (`createStoryArgsResolver`, `createStoryReferenceResolver`, `unresolvedWarning`, …). On earlier 11 prereleases those named imports do not exist, so the preset fails to load.
- `11.0.0-beta.2` brought live snippets (#37170): `storybook/internal/docs-tools` exports `createHoleMarks`, `stripHoles`, `withHoleSpace`, `printValue` and the `SnippetTemplate` types that [snippets](./manifests-and-snippets.md#live-snippets) use.

We test against `beta.3` and do not support older betas.

### Preset-load build check

Storybook logs "Failed to load preset" and still exits 0, so a broken preset ships a static build without our renderer. `scripts/build-storybook.ts` runs `storybook build`, forwards its output, and exits 1 when that message appears. `examples/lab` and `examples/solid1` use it as `build-storybook`.

## Builder and renderer

`src/framework/preset.ts` sets:

- `core.builder` → `@storybook/builder-vite`
- `core.renderer` → `storybook-solidjs-vite/renderer`

The renderer preset (`src/renderer/index.ts`) exports `previewAnnotations` (the active renderer entry plus `renderer/docs`), `experimental_manifests`, `experimental_docgenProvider`, `experimental_storyDocsProvider` and `internal_getArgTypesData`. See [docgen](./docgen.md) and [manifests and snippets](./manifests-and-snippets.md).

## Default features

On by default:

- `componentsManifest`
- `docgenServer`
- `experimentalTestSyntax`

`framework.options.docgen: false` forces `docgenServer` off from this preset (Storybook then skips the docgen worker and story docs). `isDocgenProviderEnabled`, which core asks when it defaults the flag, answers from the same option, and `features` applies it again after earlier presets.

`experimentalTestSyntax` is on so `.test()` stories work. A user who sets it to `false` gets React's `test-fn` error from the renderer (see [canvas renderer](./canvas-renderer.md#interaction-tests-and-docs-defaults)). `experimentalCodeExamples` is not set or read: it is a React-only flag that `docgenServer` supersedes (Storybook's `main-config-features` docs). Snippets go away only with docgen.

## Solid major detection

`viteFinal` and `previewAnnotations` both call `resolveSolidVersion(configDir)` (`src/internal/solidVersion.ts`). The major is the `version` of the `solid-js` package.json that Node resolves from `.storybook`, via Storybook’s `readDependencyManifest`. That is the copy the bundler loads, whether the install is hoisted, isolated, or declared as `catalog:` / `workspace:*`. The walk goes up from `configDir`, not sideways into other workspace packages. Only majors 1 and 2 are supported.

If nothing on that walk resolves, it throws that `solid-js` is not installed.

| Major | Renderer entry                           |
| ----- | ---------------------------------------- |
| 2     | `storybook-solidjs-vite/renderer/solid2` |
| 1     | `storybook-solidjs-vite/renderer/solid1` |

Stable import ids:

- `SOLID_2_RENDERER_IMPORT` — solid2
- `SOLID_1_RENDERER_IMPORT` — solid1
- `SOLID_PREVIEW_ADDON_IMPORT` — preview-addon

## Vite `viteFinal`

Aliases:

1. `preview-addon` (specifier and resolved file URL) → active renderer file
2. The **inactive** renderer specifier and file URL → active renderer file

`resolve.dedupe` always includes `solid-js`, `@solidjs/web`, `@solidjs/signals`, `@solidjs/router`, `@solidjs/meta`.

### No `optimizeViteDeps`

React lists `react`, `react-dom/client`, `react-dom/test-utils` and `react/jsx-runtime` in `optimizeViteDeps` (#36682, #36824). Those fix two failures: the browser loading React's CJS `index.js` raw when the scan missed `react`, and a mid-run re-optimize when plugins emit `react/jsx-runtime` imports. Neither applies to Solid, so this preset does not export `optimizeViteDeps`:

- `solid-js`, `@solidjs/web` and `@solidjs/signals` (2.x) and `solid-js` 1.x are `"type": "module"`, and their `browser` → `import` exports are ESM (`dist/solid.js`, `dist/web.js`, `dist/dev.js`). A raw, unoptimized load still links.
- The user's Solid plugin already pre-bundles the runtime in `serve` (dev and Vitest). `@solidjs/vite-plugin` 3.0.0-next adds `solid-js`, `@solidjs/web` and `solid-js/refresh`. `vite-plugin-solid` 2.11 adds `solid-js`, `solid-js/web`, `solid-js/store`, `solid-js/html` and `solid-js/h`. Both add Solid packages found by `vitefu`. Compiled JSX imports `@solidjs/web` / `solid-js/web`, which is in that list.
- builder-vite's optimize-deps plugin adds every preview annotation, including our renderer entry, to `optimizeDeps.entries`. The scanner crawls it even though `storybook-solidjs-vite` itself is excluded.

Confirmed 2026-11-05: a lab Vitest browser run from a fresh install (no `node_modules/.vite`) passed with no dependency re-optimization or reload.

This package never injects the Solid Vite plugin (`@solidjs/vite-plugin` / `vite-plugin-solid`); the user’s Vite config owns that. There is no Vite `__docgenInfo` plugin on this branch.

## Public `main` types

`StorybookConfig` and `defineMain` live in `src/framework/public-api.ts`, exported from the package root and from `./node` (see [package surface](./package-surface.md)). `FrameworkOptions` allows Vite builder options and `docgen?: false`. `features.experimentalTestSyntax` is added to core's `features` type.

## Key modules and tests

- `src/framework/preset.ts`
- `src/framework/docgenOption.ts`
- `src/framework/public-api.ts`
- `src/internal/solidVersion.ts`
- `src/renderer/index.ts`
- `scripts/build-storybook.ts`
- `src/spec/framework/*`
- `src/spec/internal/solidVersion.test.ts`
