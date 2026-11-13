# Design

## Context

See proposal.md for the reasons. The current state that shapes the approach (names below assume `rebrand-abinest` has landed):

- Changesets `fixed: [["@abinest/*"]]` bumps every workspace package together. `scripts/release.mjs` tags the root `package.json` version as `X.Y.Z` (no `v`) and pushes it.
- `.github/workflows/release.yml` triggers on `X.Y.Z` tags. It already has `permissions: contents: write, packages: write`. It runs a `build-and-push` matrix (api, panel → `ghcr.io/${{ github.repository }}/…`) and then `github-release`, which uses `scripts/extract-changelog.mjs` to write `release-notes.md`.
- The root package is not a workspace member (see `pnpm-workspace.yaml`), so it is not part of the fixed group. Its version is tagged, but nothing enforces that it matches the packages.
- Compiled packages (`contracts`, `logger`, `plugin-sdk-server`, `cli`) have `files: ["dist"]`, and `tsc` emits `*.spec.js` into `dist`. `eslint-config` ships `*.js`, and `tsconfig` ships `*.json`.
- `build.yml` uses `pnpm/action-setup@v4` with the `packageManager` field and Node 22.

## Goals / Non-Goals

**Goals:**
- One tag publishes all `packages/*` atomically in intent. All versions are checked before the first upload.
- Consumers resolve the full `@abinest/*` chain from one registry.
- The workflow is safe to re-run.

**Non-Goals:**
- Publishing to npmjs.com or making packages public.
- Per-package independent versioning or per-package tags.
- Canary or prerelease channels.
- Retention cleanup for old ghcr images or package versions.
- A plugin starter template repo. It can come later and would consume these packages.

## Decisions

### D1. `pnpm -r publish`, not `changeset publish`
`changeset publish` creates per-package git tags (`@abinest/contracts@1.2.0`), which conflict with the single `X.Y.Z` tag scheme. Its `access` setting only matters for npmjs. Instead, `pnpm -r --filter "./packages/*" publish --no-git-checks` does the following:
- Rewrites `workspace:*` to the exact version at pack time.
- Publishes in topological order.
- Skips versions that already exist in the registry, which gives the rerun idempotency the spec requires.

`--no-git-checks` is needed because the tag checkout is a detached HEAD. The filter is path-based, so new `packages/*` entries are included automatically.

### D2. Version guard as a script, run before publish
`scripts/check-release-versions.mjs <tag>` reads every `packages/*/package.json` and exits non-zero, naming each mismatching package, unless every version equals the tag. It also checks that each manifest has the D3 metadata (`publishConfig.registry`, `repository`) and no `private: true`, so a forgotten field fails before the first upload rather than halfway through. It uses Node built-ins only, which matches the existing release scripts.
*Alternative:* trust Changesets. Rejected because the root version is bumped outside the fixed group, so a tag can drift from the packages.

### D3. Registry binding lives in each manifest
Every `packages/*` manifest gets the following fields:
```json
"publishConfig": { "registry": "https://npm.pkg.github.com" },
"repository": { "type": "git", "url": "git+https://github.com/abinest/abinest.git", "directory": "packages/<dir>" }
```
`private: true` is removed. The registry is declared per manifest, not only in the CI `.npmrc`, so that a local `pnpm publish` can never reach npmjs. The `repository` URL is what links the package to the repo and gives it the repo's private visibility and Actions access.

### D4. Tarball contents via `files` negation
Compiled packages use `"files": ["dist", "!dist/**/*.spec.*", "!dist/**/*.test.*"]`. Declaration maps and source maps stay. They are small, and dropping them would need tsconfig changes outside this scope. `eslint-config` and `tsconfig` keep their current `files`. Local verification uses `pnpm pack` and inspects the tarball listing.

### D5. Workflow shape
`publish-packages` runs in parallel with `build-and-push`. The `build-and-push` job runs in the `docker-release` environment, whose required reviewers gate the image push. `github-release` needs only `publish-packages`, so a pending or failed image approval never blocks the GitHub Release. If images fail after packages were published, a rerun skips the published packages (D1) and retries the images.

```mermaid
flowchart TD
  T[push tag X.Y.Z] --> B[build-and-push matrix: api, panel -> ghcr]
  T --> P1[publish-packages: checkout, pnpm install --frozen-lockfile]
  P1 --> P2[node scripts/check-release-versions.mjs X.Y.Z]
  P2 -- mismatch --> F[fail: nothing uploaded]
  P2 -- ok --> P3[turbo run build --filter ./packages/*]
  P3 --> P4["pnpm -r --filter ./packages/* publish --no-git-checks<br/>(NODE_AUTH_TOKEN = GITHUB_TOKEN)"]
  P4 --> R[github-release]
  R --> R1[extract-changelog.mjs -> release-notes.md]
  R1 --> R2[append published package list]
  R2 --> R3[softprops/action-gh-release]
```

Registry auth uses `actions/setup-node` with `registry-url: https://npm.pkg.github.com` and `scope: '@abinest'`. This writes an `.npmrc` that reads `NODE_AUTH_TOKEN`, which is set to `secrets.GITHUB_TOKEN`. That token can publish packages linked to the workflow's own repository.

### D6. Release notes list packages
`scripts/extract-changelog.mjs` already writes `release-notes.md`. The `github-release` job then appends a "Packages" section generated from `packages/*/package.json` (name@version), using a small additional mode of `check-release-versions.mjs` (`--notes`). This keeps a single place that enumerates the shared packages. Its candidate list is updated to `packages/cli/CHANGELOG.md` and `packages/plugin-sdk-server/CHANGELOG.md`.

### D7. Consumer docs in README
A README section titled "Paketleri kullanma", written in Turkish to match the README, shows:
- that org membership is required,
- how to create a PAT (classic) with `read:packages`,
- the `.npmrc` contents:
  ```
  @abinest:registry=https://npm.pkg.github.com
  //npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
  ```
- `pnpm add @abinest/plugin-sdk-server` and `pnpm add -D @abinest/cli`.

It notes that GitHub Packages requires a token even for public packages.

## Risks / Trade-offs

- [The first publish of a scope may need org-level permission for Actions to create packages] → Check the org's `Settings > Packages` and `Settings > Actions` before the first tag. The first run fails loudly, and a rerun is safe (D1).
- [A partial publish if the job dies mid-way] → Versions are already guarded before upload. A rerun completes the remaining packages because existing versions are skipped. A published version can never be overwritten, so a bad release is fixed by a new patch version.
- [Private-org package storage and transfer quota] → The npm packages are tiny. ghcr images dominate usage. Retention is a non-goal and is tracked separately.
- [A consumer installs only `@abinest/cli` and its `@abinest/logger` / `@abinest/plugin-sdk-server` deps fail to resolve] → The `.npmrc` scope mapping covers every `@abinest/*`. The README makes the scope line mandatory.
- [`tsconfig` and `eslint-config` gain public-contract semantics] → They are published with the same version. Breaking config changes are communicated through Changesets like any other package.

## Migration Plan

1. Land `rebrand-abinest` and transfer the repo (prerequisite).
2. Land this change. Before tagging, run `pnpm -r --filter "./packages/*" pack` locally and inspect the tarballs.
3. Create a changeset for the first real version and run `pnpm version-packages`. Bump the root `package.json` to the same version, commit, and run `pnpm release`.
4. Watch the release workflow, then confirm that the six packages appear under `abinest/abinest` → Packages.

Rollback: published versions cannot be removed cleanly from use. Stop future publishing by reverting the workflow job. A broken version is superseded with a patch release.
