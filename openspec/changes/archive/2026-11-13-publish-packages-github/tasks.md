# Tasks

## 1. Package manifests

- [x] 1.1 In each `packages/*/package.json`, remove `"private": true` and add `publishConfig.registry` (`https://npm.pkg.github.com`) and `repository` (`git+https://github.com/abinest/abinest.git`, `directory: packages/<dir>`) per design D3. Verify that `pnpm install` still succeeds and that `git grep -n '"private": true' -- 'packages/*/package.json'` returns nothing.
- [x] 1.2 Change `files` in `contracts`, `logger`, `plugin-sdk-server` and `cli` to `["dist", "!dist/**/*.spec.*", "!dist/**/*.test.*"]`. Build the packages, then run `pnpm -r --filter "./packages/*" pack --pack-destination <scratch>`. Verify the tarball listings: no `*.spec.*`, `*.test.*` or `src/` entries, and every manifest inside has no `workspace:` range.
- [x] 1.3 Confirm that `apps/*`, `plugins/*` and the root manifest keep `"private": true`, and that `pnpm -r --filter "./packages/*" publish --dry-run --no-git-checks` lists exactly the six shared packages.

## 2. Release guard and notes script

- [x] 2.1 Add `scripts/check-release-versions.mjs <tag>` per design D2. It fails, naming each package, on a version mismatch, a missing `publishConfig.registry`, a missing `repository`, or `private: true`, and otherwise exits 0. Verify by running it locally against the current version (passes) and against a different version (fails and names all six packages).
- [x] 2.2 Add the `--notes` mode per design D6. It prints a Markdown "Packages" section listing `@abinest/<name>@<version>` for every `packages/*`. Verify by running it locally and checking that the output lists the six packages.
- [x] 2.3 Update the candidate list in `scripts/extract-changelog.mjs` to include `packages/cli/CHANGELOG.md` and `packages/plugin-sdk-server/CHANGELOG.md`. Verify with `node scripts/extract-changelog.mjs <existing-version>` (or a fixture section), which still writes `release-notes.md`.

## 3. Release workflow

- [x] 3.1 Add the `publish-packages` job to `.github/workflows/release.yml` per design D5. It does: checkout, `pnpm/action-setup@v4`, `actions/setup-node` with `registry-url: https://npm.pkg.github.com` and `scope: '@abinest'`, `pnpm install --frozen-lockfile`, `node scripts/check-release-versions.mjs "$TAG"`, `pnpm exec turbo run build --filter "./packages/*"`, and `pnpm -r --filter "./packages/*" publish --no-git-checks` with `NODE_AUTH_TOKEN: ${{ secrets.GITHUB_TOKEN }}`. Verify by linting the workflow with `actionlint` if available, or otherwise by checking the YAML with `node -e` plus a YAML parse.
- [x] 3.2 Make `github-release` depend only on `publish-packages` (not on the image job, which waits for manual approval), and append the `--notes` output to `release-notes.md` before the release step. Verify by reading the job graph and checking that `needs` is `publish-packages`.

## 4. Documentation

- [x] 4.1 Add a README "Paketleri kullanma" section per design D7: org access, PAT with `read:packages`, the `.npmrc` scope lines, and install commands for `@abinest/plugin-sdk-server` and `@abinest/cli`. Also update the README release section to say that a tag also publishes the `packages/*` packages. Verify that the documented `.npmrc` matches the registry URL in the manifests.
- [x] 4.2 Add an ARCHITECTURE.md decision-log entry, dated on the day the change lands, that records the distribution decision: GitHub Packages, `pnpm -r publish`, the version guard, and private visibility through the repo link. Verify that the entry names the registry and the publish command.

## 5. Integration verification

- [ ] 5.1 Run `pnpm exec turbo run lint`, `pnpm typecheck` and `pnpm test`, and verify that all pass.
- [x] 5.2 Run `openspec validate publish-packages-github --strict`, and verify that it passes.

## Workflow follow-up

- Before the first tag, check that the `abinest` org allows Actions to create packages (`Settings > Packages`, `Settings > Actions`).
- First real release: changeset, then `pnpm version-packages`, then bump the root version to match, then `pnpm release`. Confirm six packages under `abinest/abinest` → Packages and a GitHub Release whose notes list them.
- Follow the README steps from a scratch project outside the repo with an org member's PAT, and confirm that `abinest build` runs.
- Archive the change after review.
