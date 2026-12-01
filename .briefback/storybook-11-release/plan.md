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

## Stage 2 — Released React snippet comparison

React 11 wraps long generated JSX and preserves the resulting layout for live updates. Solid currently leaves some long examples on one line. An attempted port regressed live updates and Solid-specific indentation, so it was removed; formatting parity is follow-up work, not a demonstrated compatibility blocker.

- [x] Complete
  - [x] Compared the released React formatting and live-hole implementation with Solid.
  - [x] Preserved existing Solid live-update behavior and recorded the remaining difference.

**Files reviewed:** `src/internal/codeExamples/generateCodeSnippet.ts`, `src/internal/codeExamples/snippet-values.ts`, `src/renderer/print-hole.ts` and their tests.

**Verify:** `bunx --no-install vitest run src/spec/codeExamples/generateCodeSnippet.test.ts src/spec/componentManifest/storyDocsProvider.test.ts`

## Stage 3 — Stable release readiness

**This stage:** Check the Changesets version and publish paths and the upstream integration assumptions; adjust configuration only where the stable release would fail or publish to the wrong channel.

- [x] Complete
  - [x] A dry run establishes the intended stable version and publish tag without publishing.
  - [x] Remaining release and upstream PR dependencies are recorded with verification evidence.

**Files**

- `.github/workflows/release.yml`, `package.json`, `.changeset/` — release configuration and changesets, if a verified change is needed.

**Done when:** The branch is ready for its normal stable release workflow, with unresolved external prerequisites identified.
**Verify:** Changesets status/version dry run in an isolated copy and release workflow review; integrated tests and user flows.

The isolated Changesets version and npm publish dry run both exited 0 and reported 11.0.0 with `latest`. The main workflow creates a version PR before publishing; npm trusted-publisher authorization and the actual publication were not tested. Upstream PR #37517 still says to install Solid from `next`; that note must be revisited once the stable package is published. React snippet layout remains a separate follow-up.
