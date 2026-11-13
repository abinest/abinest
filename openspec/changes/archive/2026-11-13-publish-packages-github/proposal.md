# Proposal

## Why

Plugins written outside this monorepo need `@abinest/plugin-sdk-server` and `@abinest/cli`, and through them `@abinest/contracts` and `@abinest/logger`. Today none of these can be installed from outside, because every package is `private` and is only resolved through `workspace:*`. A release tag already builds container images and creates a GitHub Release, but it ships no packages. This change depends on `rebrand-abinest`: the `@abinest` scope matches the `abinest` GitHub organization, which GitHub Packages requires.

## What Changes

- Every package under `packages/*` is published to the GitHub Packages npm registry (`https://npm.pkg.github.com`) when a release tag is pushed. These are `@abinest/contracts`, `@abinest/logger`, `@abinest/plugin-sdk-server`, `@abinest/cli`, `@abinest/eslint-config` and `@abinest/tsconfig`.
- All published packages carry the release tag's version. This follows from the existing Changesets fixed group. Publishing aborts before uploading anything if any package version differs from the tag.
- Published manifests pin internal dependencies to that exact version instead of `workspace:*`, so a consumer resolves the whole chain from the same registry.
- Each package gets `publishConfig.registry` set to GitHub Packages, which blocks an accidental publish to npmjs.com. It also gets a `repository` entry pointing at `abinest/abinest` with its directory, so the package is linked to the private repo and inherits its access.
- Packages under `apps/*` and `plugins/*` stay private and are never published.
- The release workflow gains a package publish job. The GitHub Release is created only after packages and images have both been published, and its notes list the published packages.
- Re-running the workflow for a tag whose packages already exist skips them instead of failing.
- Published tarballs contain build output and metadata only, with no compiled test files.
- README documents how a plugin author installs the packages: org access, a `read:packages` token, and an `.npmrc` scope mapping.

## Capabilities

### New Capabilities

- `package-distribution`: how the workspace's shared packages are versioned, packed and published to the GitHub Packages registry on release, and what a consumer can rely on when installing them.

### Modified Capabilities

_None._

## Impact

- **Packages:** `package.json` of all six `packages/*`. Changes: drop `private`, add `publishConfig`, add `repository`, and tighten `files` so test output is excluded.
- **CI:** `.github/workflows/release.yml` gains a publish job and new ordering for `github-release`. The existing `packages: write` permission is reused.
- **Scripts:** a release version guard and an addition to the release notes, under `scripts/`.
- **Docs:** README release and consumption section, and an ARCHITECTURE decision-log entry.
- **Database:** none.
- **External:** publishing is irreversible per version on GitHub Packages. Private-repo packages use the org's GitHub Packages storage and transfer quota.
- **Prerequisite:** `rebrand-abinest` merged, and the repo living at `abinest/abinest`.
