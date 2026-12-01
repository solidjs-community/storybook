# Release pipeline and pull requests

Snapshot: 2026-12-01. Registry `npm view storybook-solidjs-vite dist-tags --json` reported `latest: 10.7.4` and `next: 11.0.0-next-20261130132538`. `storybook` and `@storybook/react-vite` both reported `latest: 11.0.0` and `next: 11.1.0-alpha.0`.

## Workflow

`.github/workflows/release.yml` runs on pushes to `main` and `next`. The `main` job installs the frozen lock, builds, and invokes `changesets/action@v2` with `bun run version-packages` (`changeset version`) and `bun run release` (`changeset publish`). The action creates a release PR for pending changesets, then publishes after version changes land. `package.json` contains `publishConfig.access: public` and no `publishConfig.tag`. The main command does not pass `--tag next`.

The separate `next` snapshot job checks for changesets, runs `changeset version --snapshot next`, then `changeset publish --no-git-tag --tag next`. This explains the registry tag without implying that `main` would use it. `.changeset/pre.json` is not tracked and no such file was found in the current change listing; this branch uses snapshots rather than Changesets prerelease mode. The action and npm trusted publishing must still be checked in the repository's actual settings and next run; the YAML alone does not prove publishing will succeed. The [Changesets publish guide](https://github.com/changesets/changesets/blob/main/docs/command-line-options.md) documents the normal commands.

`package.json` remains at 10.7.4 and multiple pending changesets specify a major bump, including `.changeset/sb11-catchup.md` and `.changeset/csf-next-types.md`. Version output and generated changelog should be inspected before the release PR merges. Do not promote an existing timestamped snapshot as though it were a normal stable 11.0.0 release.

## Pull requests

- [Solid #65](https://github.com/solidjs-community/storybook/pull/65) is `next` → `main`, open and marked clean at `7444847`. GitHub reported successful test and snapshot checks, but those ran the pinned prerelease dependencies. Its description is only an upstream issue link and does not convey the breaking migration and release sequence.
- [Storybook #37517](https://github.com/storybookjs/storybook/pull/37517) is open at `6a07ef9`, review required, with `focus-generated` in progress when queried. It enables Solid CSF 4 scaffolding and skills, adds `solid-component-meta` to a core type, and changes sandbox and migration notes. It is not present in Storybook 11.0.0 just because Solid's framework can publish independently. Its current text and migration guidance tell users to install the Solid `next` tag until stable promotion; re-evaluate that guidance and the age-gate exception after release. Do not assume this PR has merged or that a released Storybook CLI includes its integration.

Not checked: repository rules, npm publisher identity, secrets, release action history, generated version PR, or an actual publish. Snapshot and latest tags may have changed since the query.
