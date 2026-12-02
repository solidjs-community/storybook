# storybook-solidjs-vite

Storybook framework adapter for SolidJS on Vite. Supports Solid 1 and Solid 2.

Larger than a quick fix: follow @BRIEFBACK.md.

[Briefback](https://briefback.dev) is installed in `.agents/skills/briefback/`. Do not edit `BRIEFBACK.md` or the skill by hand; refresh both with `npx @reforma/briefback@latest update`.

## Layout

- `src/framework/` — Storybook preset / public config API
- `src/renderer/` — canvas render, decorators, Solid 1 vs Solid 2
- `src/preview/` — `definePreview` / CSF 4 preview
- `src/internal/` — docgen, component manifest, code snippets
- `src/spec/` — Vitest tests
- `examples/lab` — Solid 2 playground and integration checks
- `examples/solid1` — Solid 1 playground
- `examples/*` install the package from `.pack/storybook-solidjs-vite` (`bun run build && bun run stage`, then `bun install` in the example). Never point them at `file:../..` (bun copies the whole repo and nests `node_modules`) or add root `workspaces` (Changesets then refuses to version the root package).
- `template/` — files copied by `create-storybook --type=solid`

Published package: `storybook-solidjs-vite`. Consume via `bun` (`packageManager` in `package.json`).

## Commands

```bash
bun install
bun run typecheck
bun run test
bun run lint
bun run build
bun run lab # build JS, then Storybook in examples/lab
bun run check-docgen # lab static build + docgen check
bun run check-ui # lab static build, then edit Controls and toggle toolbar tools in Chromium
bun run check-ui:solid1 # the same for the Solid 1 example
```

Verify with the smallest command that covers the change. Renderer/docgen work usually needs `bun run test`; preset or lab-only work may also need `bun run lab` or `bun run check-docgen`. Renderer changes also need `bun run check-ui` (and `check-ui:solid1` for Solid 1): unit tests simulate Storybook, this drives the real UI.

## Conventions

- Match nearby code. Do not add a new abstraction when an existing one fits.
- JSX decorators for stories must use `createJSXDecorator` so they do not remount on args/globals updates. Side-effect-only decorators use `createDecorator`.
- Docgen runs on the Storybook server (`features.docgenServer`, on by default). There is no Vite `__docgenInfo` inject.
- `framework.options.docgen: false` turns off `docgenServer` from this preset.
- User Vite config must include the Solid Vite plugin (`@solidjs/vite-plugin` for Solid 2, `vite-plugin-solid` for Solid 1). This package does not inject it.
- Commits: conventional (`feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `ci`, `perf`, `revert`) via commitlint.
- User-facing changes: add a changeset (`bun run changelog`).
- Do not commit `dist/`. `prepack` builds it.
- Use English language in comments and docs.
