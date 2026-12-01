# Storybook 11 release readiness

Question: what must be checked before merging Solid PR #65 to `main` and publishing its stable major, and how does its implementation compare with released Storybook and React? Snapshot: 2026-12-01, Solid `74448473b33941320fac1bcbc37cab2843a9ee32`, Storybook `v11.0.0` (`8a7443609ea8ff8e32142e454b233aebbc5af5dc`).

- **Release blocker:** `serializeComponentDoc.ts` imports `extractComponentJsDocInfo` from a Storybook internal module that removed that export in 11.0.0. Current CI tests rc.2, where it still exists. Upgrade the dependency and verify the real integration before considering release.
- Published Storybook `latest` is 11.0.0; this framework's `latest` is 10.7.4 and `next` is a snapshot. Root and both examples still use rc.2, with builder Vite locked to beta.3.
- `main` already has a Changesets release job that publishes normal releases; `next` separately publishes snapshots to `next`. There is no tracked Changesets prerelease mode. Merging #65 initiates the normal release-PR workflow; it does not itself show a successful stable publish.
- React changed component JSDoc extraction, source formatting, and path reporting between rc.2 and 11.0.0. Some divergences are deliberate Solid design choices; the rest require targeted review and tests against stable.
- Upstream #37517 is open, requires review, and its CI is in progress. Its migration note about installing Solid `next` becomes stale once 11 is on `latest`.

Details: [compatibility and React](./compatibility.md), [release and PRs](./release.md). Existing [React parity map](../../docs/framework/react-parity.md) is based on beta.3; it is a useful starting point, not proof of 11.0.0 parity.

Open questions: which new React behaviors apply to Solid, including declaration docblocks and package path handling? Does the release job have valid npm trusted-publisher settings and GitHub permissions? Does a generated package work in a fresh stable Storybook project for both Solid majors? These are not established by static inspection.

Coverage: compared selected framework, renderer, docgen, CSF and release configuration against local Storybook `v11.0.0`; diffed paths changed since rc.2 and reviewed significant examples. Did not execute a stable install, full suite, browser flow, publish, or review all changed React code. Registry and PR status can change.
