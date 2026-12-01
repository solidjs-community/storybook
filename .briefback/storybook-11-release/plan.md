# Storybook 11 release readiness

**Goal:** Prepare the Solid adapter for a stable Storybook 11 release from `main`.

**Approach:** Test against released Storybook packages, fix compatibility and relevant React parity gaps, then validate the stable release path and representative projects. Keep the existing `next` snapshot channel until the branch is merged.

**Decisions**

- Target released Storybook 11 and prepare PR #65 for `main`; stable publication should use npm `latest`.
- Compare with React's released implementation, preserving Solid-specific behavior where appropriate.
- Keep publishing and merging subject to the existing project release workflow.

**Reuse:** Changesets release workflow in `.github/workflows/release.yml`; existing docgen and example tests.

## Stage 1 — Released Storybook compatibility

**This stage:** Update the package and both examples to released Storybook 11, replace removed internal API usage with the supported equivalent, and resolve relevant React parity differences exposed by the comparison.

- [x] Complete
  - [x] Released dependencies install and build, and component metadata works with the stable API.
  - [x] React component metadata paths match the released implementation.
  - [x] Examples build against released packages and migration guidance matches the supported versions.

**Files**

- `package.json`, `bun.lock`, `examples/lab/package.json`, `examples/solid1/package.json` and example lockfiles — released dependency versions.
- `src/internal/componentManifest/solidComponentMeta/serializeComponentDoc.ts` — component JSDoc extraction.
- `src/spec/` — compatibility and behavior coverage.
- `MIGRATION.md` — supported stable versions.

**Done when:** The adapter builds and its affected tests and examples use stable Storybook 11.
**Verify:** `bun run typecheck`, `bun run test`, `bun run build`, and example checks.

## Stage 2 — Released React snippet behavior

**This stage:** Compare Solid's generated snippets and live updates with released React, particularly the new line wrapping and live-hole layout. Preserve Solid namespaced attributes and existing behavior while addressing demonstrated gaps.

- [ ] Complete
  - [ ] Long synthesized and written JSX examples use readable layout and live updates remain correct.
  - [ ] Relevant Solid-specific attributes and multiline values remain intact.

**Files**

- `src/internal/codeExamples/generateCodeSnippet.ts`, `src/internal/codeExamples/snippet-values.ts` — snippet formatting and live updates.
- `src/spec/` — affected snippet behavior coverage.

**Done when:** Generated snippets cover the relevant released React layout behavior without regressing Solid-specific syntax.
**Verify:** Focused snippet tests and `bun run test`.

## Stage 3 — Stable release readiness

**This stage:** Check the Changesets version and publish paths and the upstream integration assumptions; adjust configuration only where the stable release would fail or publish to the wrong channel.

- [ ] Complete
  - [ ] A dry run establishes the intended stable version and publish tag without publishing.
  - [ ] Remaining release and upstream PR dependencies are recorded with verification evidence.

**Files**

- `.github/workflows/release.yml`, `package.json`, `.changeset/` — release configuration and changesets, if a verified change is needed.

**Done when:** The branch is ready for its normal stable release workflow, with unresolved external prerequisites identified.
**Verify:** Changesets status/version dry run in an isolated copy and release workflow review; integrated tests and user flows.
