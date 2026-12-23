# package-distribution Specification

## Purpose
Defines how the workspace's shared packages under `packages/*` are published to the GitHub Packages npm registry on release, and what a consumer outside the monorepo can rely on when installing them.

## Requirements

### Requirement: Release tag publishes every shared package
Pushing a release tag `X.Y.Z` MUST publish every workspace package under `packages/*` to `https://npm.pkg.github.com` at version `X.Y.Z`. The set is `@abinest/contracts`, `@abinest/logger`, `@abinest/plugin-sdk-server`, `@abinest/plugin-sdk-panel`, `@abinest/cli`, `@abinest/api-baseline`, `@abinest/eslint-config` and `@abinest/tsconfig`, plus any package added under `packages/*` later.

#### Scenario: Tag publishes all shared packages
- **WHEN** tag `1.2.0` is pushed and every `packages/*` manifest has version `1.2.0`
- **THEN** each of the eight `@abinest/*` shared packages exists in GitHub Packages at version `1.2.0`

#### Scenario: New shared package is included
- **WHEN** a new package is added under `packages/` and a release tag is pushed
- **THEN** that package is published with the others without a workflow edit

### Requirement: Apps and plugins are never published
Packages under `apps/*` and `plugins/*`, and the root package, MUST stay `private` and MUST NOT be published by the release workflow.

#### Scenario: App package is skipped
- **WHEN** a release tag is published
- **THEN** no `@abinest/api`, `@abinest/panel`, `@abinest/plugin-hello` or root `abinest` package version appears in GitHub Packages

### Requirement: Version mismatch aborts before any upload
Before uploading anything, the release workflow MUST compare the tag with the version of every `packages/*` manifest. If any version differs, it MUST fail without publishing any package.

#### Scenario: One package lags the tag
- **WHEN** tag `1.2.0` is pushed and `packages/logger/package.json` has version `1.1.0`
- **THEN** the publish job fails naming `@abinest/logger` and no package version `1.2.0` is published

### Requirement: Published manifests pin internal dependencies
A published manifest MUST NOT contain a `workspace:` protocol range. Each dependency on another `@abinest/*` shared package MUST be the exact release version, so that the whole dependency chain resolves from the same registry.

#### Scenario: SDK depends on the same contracts release
- **WHEN** `@abinest/plugin-sdk-server@1.2.0` is installed from GitHub Packages
- **THEN** its manifest depends on `@abinest/contracts` at `1.2.0` and the install resolves it from GitHub Packages

### Requirement: Packages are bound to the GitHub Packages registry and source repo
Every `packages/*` manifest MUST declare `publishConfig.registry` as `https://npm.pkg.github.com`. It MUST also declare a `repository` pointing at `https://github.com/abinest/abinest` with that package's directory, so the package is linked to the repo and inherits its visibility.

#### Scenario: Accidental publish targets GitHub Packages
- **WHEN** a maintainer runs a publish command for a shared package without a registry flag
- **THEN** the publish targets `https://npm.pkg.github.com`, not `registry.npmjs.org`

#### Scenario: Package page links to the repo
- **WHEN** a shared package is published
- **THEN** GitHub shows it under the `abinest/abinest` repository with the repository's private visibility

### Requirement: Re-running a release does not overwrite or fail on published versions
If the release workflow runs again for a tag whose package versions already exist in the registry, it MUST skip those packages, publish any that are missing, and succeed. It MUST NOT overwrite an existing version.

#### Scenario: Rerun after a later job failed
- **WHEN** packages for `1.2.0` were published and the workflow is re-run for tag `1.2.0`
- **THEN** the publish job succeeds and the existing `1.2.0` versions are unchanged

### Requirement: Tarballs ship build output without tests
Each published tarball MUST contain the package manifest and its runtime files: built `dist` output for compiled packages, and the config files for `eslint-config` and `tsconfig`. It MUST NOT contain compiled test files (`*.spec.*`, `*.test.*`) or TypeScript sources.

#### Scenario: SDK tarball excludes specs
- **WHEN** the `@abinest/plugin-sdk-server` tarball is packed
- **THEN** it includes `dist/index.js` and `dist/index.d.ts` and includes no `dist/*.spec.js`

### Requirement: GitHub Release follows successful package publish
The release workflow MUST create the GitHub Release for a tag only after package publishing has succeeded. It MUST NOT wait for image publishing, because the image push is gated by a manual approval. The release notes MUST list every published package with its version.

#### Scenario: Publish failure blocks the release page
- **WHEN** the package publish job fails for tag `1.2.0`
- **THEN** no GitHub Release `1.2.0` is created

#### Scenario: Pending image approval does not block the release page
- **WHEN** package publishing succeeded for tag `1.2.0` and the image push awaits manual approval
- **THEN** the GitHub Release `1.2.0` is created

#### Scenario: Notes list packages
- **WHEN** the GitHub Release `1.2.0` is created
- **THEN** its notes include each published `@abinest/*` package at `1.2.0`

### Requirement: Consumer installation is documented
The repository README MUST document how a consumer installs the shared packages from outside the monorepo. It MUST cover the required `abinest` org access, a token with `read:packages`, and the `.npmrc` mapping of the `@abinest` scope to `https://npm.pkg.github.com`.

#### Scenario: Plugin author follows the docs
- **WHEN** a member of the `abinest` org follows the README steps in an empty project
- **THEN** installing `@abinest/plugin-sdk-server` and `@abinest/cli` succeeds and `abinest build` is runnable
