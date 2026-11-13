# Tasks

## 1. Package identity and directory move

- [x] 1.1 Move `packages/plugin-bundler` to `packages/cli` with `git mv`, and verify that `git status` shows renames rather than delete plus add.
- [x] 1.2 Rename every workspace `package.json` `name` field and the root package. The mapping is `@app/plugin-bundler` → `@abinest/cli`, every other `@app/<x>` → `@abinest/<x>`, and root `abitrack` → `abinest`. Set the CLI `bin` to `{ "abinest": "./dist/bin.js" }`. Verify that `git grep -n '"name": "@app/' -- '*package.json'` returns nothing.
- [x] 1.3 Rewrite every `workspace:*` dependency key from `@app/…` to the new names, using `@abinest/cli` for the bundler. Update `plugins/hello` scripts to `abinest build` / `abinest watch`. Verify that `pnpm install` succeeds and regenerates `pnpm-lock.yaml` without manual edits.
- [x] 1.4 Update `.changeset/config.json` `fixed` to `[["@abinest/*"]]`, and verify that `pnpm changeset status` runs without an unknown-package error.

## 2. Source and configuration rewrite

- [x] 2.1 Replace `@app/` with `@abinest/` (and `@app/plugin-bundler` with `@abinest/cli`) in all tracked source and config. That covers imports, ESLint configs, tsconfig `extends`, the `apps/panel/vite.config.ts` contracts alias, and `PLUGIN_BUNDLE_EXTERNALS` together with its spec in the CLI package. Exclude `openspec/changes/archive/**` and `pnpm-lock.yaml`. Verify that `git grep -n "@app/" -- ':!openspec/changes/archive' ':!pnpm-lock.yaml'` returns nothing.
- [x] 2.2 Rename the CLI identifiers. `runAbitrack` becomes `runAbinest` and `ABITRACK_USAGE` becomes `ABINEST_USAGE`, and the usage text and logger name become `abinest`. Update `cli.spec.ts` to match, and verify with `pnpm exec turbo run test --filter=@abinest/cli`.
- [x] 2.3 Change the API mail defaults in `apps/api/src/config/env.schema.ts` to `abinest <noreply@localhost>` and `abinest`, and the commented examples in `apps/api/.env.example`. Update the test fixture DB URLs in `apps/api/src/plugins/*.test.ts|*.spec.ts` and `packages/plugin-sdk-server/src/*.spec.ts` to `postgresql://abinest:abinest@…/abinest`. Verify with `pnpm exec turbo run test --filter=@abinest/api --filter=@abinest/plugin-sdk-server`.

## 3. Panel strings and storage keys

- [x] 3.1 Change the panel `index.html` title and the `appName` in `locales/en.ts` and `locales/tr.ts` to `abinest`, and verify with `pnpm exec turbo run typecheck --filter=@abinest/panel`.
- [x] 3.2 Rename the storage keys and the channel from `abitrack.` to `abinest.`. This applies to `THEME_STORAGE_KEY`, `LOCALE_STORAGE_KEY`, the directory sidebar `STORAGE_KEY`, the outbox `FAILED_KEY_PREFIX` and `NOTIFICATION_SOUND_CHANNEL`. Remove `LEGACY_ACCESS_TOKEN_KEY`, `LEGACY_REFRESH_TOKEN_KEY` and `purgeLegacyTokenStorage` from `auth.store.ts`. Update any panel test that asserts these literals, and verify with `pnpm exec turbo run test --filter=@abinest/panel`.
- [x] 3.3 Update `apps/panel/DESIGN.md`, `apps/panel/PRODUCT.md` and `apps/panel/.impeccable/design.json` to say `abinest`. Also update `apps/panel/.impeccable/mocks/**`. Verify that `git grep -n -i abitrack -- apps/panel` returns nothing.

## 4. Infra, CI and tooling

- [x] 4.1 Update `infra/docker/api/Dockerfile` and `infra/docker/panel/Dockerfile` (`turbo prune`, `--filter`, `pnpm deploy`, header comments, example tags `abinest-api`/`abinest-panel`). Also update `.github/workflows/build.yml` filters, and `infra/docker/swarm/stack.yml` and `.env.example` (image defaults, stack name, network name, mail defaults, example DB URL). Verify with `docker build -f infra/docker/api/Dockerfile .` and the same for the panel, or, if Docker is unavailable, by `turbo prune @abinest/api --docker` and `turbo prune @abinest/panel --docker` succeeding.
- [x] 4.2 Update the cloud-agent scripts `.cursor/cloud-agent-{common,lib,install,start}.sh` and `.cursor/environment.json`. Postgres role and DB become `abinest`, tmux sessions and log files become `abinest-*`, and the messages say `abinest`. Verify with `bash -n` on each script and with `git grep -n -i abitrack -- .cursor` returning nothing.
- [x] 4.3 Update the Bruno collection (`bruno/bruno.json`, `collection.bru`, sample file paths, the login example email domain), and verify that `git grep -n -i abitrack -- bruno` returns nothing.

## 5. Documentation and agent rules

- [x] 5.1 Update `README.md`, `CLAUDE.md`, `AGENTS.md` (Cloud Agent section: role/db/tmux names) and `apps/api/prisma/README.md` to use the new names and the `packages/cli` path. Add an ARCHITECTURE.md decision log entry dated on the day the change lands. The entry records the rename, the scope `@abinest/*`, `@abinest/cli` with bin `abinest`, the storage reset, and the requirement to rebuild plugin `dist` built against `@app/plugin-sdk-server`. Verify that `git grep -n -E "@app/|abitrack" -- '*.md' ':!openspec/changes/archive'` returns only historical decision-log lines in ARCHITECTURE.md, if any.
- [x] 5.2 Update `.claude/rules/*.md` and the mirrored `.cursor/rules/*.mdc` together, including the project-overview rule. Verify that `git grep -n -E "@app/|abitrack" -- .claude .cursor` returns nothing and that each `.claude/rules` change has a matching `.cursor/rules` change.

## 6. Integration verification

- [x] 6.1 Rebuild everything from a clean state. Run `pnpm install`, then `pnpm exec turbo run build`, then rebuild `plugins/hello` (`pnpm --filter @abinest/plugin-hello build`). Verify that `plugins/hello/dist/index.js` imports `@abinest/plugin-sdk-server` and not `@app/plugin-sdk-server`.
- [ ] 6.2 Run `pnpm exec turbo run lint`, `pnpm typecheck` and `pnpm test`, and verify that all pass.
- [x] 6.3 Run the final sweep, `git grep -n -i abitrack -- ':!openspec/changes/rebrand-abinest' ':!pnpm-lock.yaml'`. Verify that it returns only the historical ARCHITECTURE decision-log line.
- [x] 6.4 Run `openspec validate rebrand-abinest`, and verify that it passes.

## Workflow follow-up

- Manual prerequisite: transfer the repo to the `abinest` org, rename it to `abinest/abinest`, and update `origin`.
- After merge, start `publish-packages-github`.
- Archive this change after review, which also renames the `plugins` requirement in the main spec.
