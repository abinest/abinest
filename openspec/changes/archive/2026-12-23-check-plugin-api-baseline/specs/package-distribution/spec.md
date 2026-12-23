# Spec Delta

## MODIFIED Requirements

### Requirement: Release tag publishes every shared package
Pushing a release tag `X.Y.Z` MUST publish every workspace package under `packages/*` to `https://npm.pkg.github.com` at version `X.Y.Z`. The set is `@abinest/contracts`, `@abinest/logger`, `@abinest/plugin-sdk-server`, `@abinest/plugin-sdk-panel`, `@abinest/cli`, `@abinest/api-baseline`, `@abinest/eslint-config` and `@abinest/tsconfig`, plus any package added under `packages/*` later.

#### Scenario: Tag publishes all shared packages
- **WHEN** tag `1.2.0` is pushed and every `packages/*` manifest has version `1.2.0`
- **THEN** each of the eight `@abinest/*` shared packages exists in GitHub Packages at version `1.2.0`

#### Scenario: New shared package is included
- **WHEN** a new package is added under `packages/` and a release tag is pushed
- **THEN** that package is published with the others without a workflow edit
