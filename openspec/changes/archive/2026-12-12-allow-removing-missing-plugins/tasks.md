# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/allow-removing-missing-plugins` from the latest `origin/main` and verify `git status` shows it checked out with a clean tree

## 2. Contracts

- [x] 2.1 Add required `present: z.boolean()` to `pluginInstallStateSchema` in `packages/contracts/src/plugins/plugin.schema.ts` and update the fixtures in `packages/contracts/test/plugins/plugin.schema.spec.ts`; verify with a test that an install state without `present` is rejected, then run the contracts tests and build

## 3. API

- [x] 3.1 Compute `present` in `PluginsService.installState` with `lstat` of `PLUGINS_DIR/<pluginId>` (a symbolic link counts as present) and pass it through every caller; verify with `apps/api/test/plugins/plugins.service.spec.ts` cases for a present folder, a missing folder (`present` false, `version` null) and a dangling symbolic link (`present` true)
- [x] 3.2 In `requireManaged`, run `lstat` before the `source` check and return the row without checking `source` when no entry exists and `folderRequired` is false; verify with service tests that a missing `LOCAL` plugin uninstalls (row deleted, persona kept), that `purgeData` drops its schema, that a present `LOCAL` plugin still gets `PLUGIN_NOT_MANAGED`, and that update of a missing `LOCAL` plugin still gets `PLUGIN_NOT_MANAGED`
- [x] 3.3 Cover the list and uninstall responses in `apps/api/test/plugins/plugins.http.spec.ts` (`install.present` in the list body, `204` for a missing `LOCAL` plugin) and verify the API test suite passes
- [x] 3.4 Update the `install` key assertion in `bruno/plugins/list.bru` to `enabled`, `running`, `version`, `source`, `present` and verify the file matches the list response shape

## 4. Panel

- [x] 4.1 Add the `missing` state and `missing` notice to `apps/panel/src/lib/plugin-state.ts`, checked before the `LOCAL` branch, with Uninstall, Install under the Available rule, and no toggle or Update; add Missing to the state tag, state key and notice key maps there, which both the list row and the detail page read; put Missing entries in the attention group; verify with `apps/panel/test/lib/plugin-state.spec.ts` cases for every Missing scenario in the `plugin-marketplace` delta spec
- [x] 4.2 Add `stateMissing` and `noticeMissing` to `apps/panel/src/locales/en.ts` and `tr.ts`; verify the locale parity test and the panel typecheck pass

## 5. Verification

- [x] 5.1 Run `pnpm exec turbo run lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` and verify all pass for contracts, API and panel

## 6. Changeset and docs

- [x] 6.1 Add a changeset in `.changeset/` for `@abinest/contracts`, `@abinest/api` and `@abinest/panel` describing the Missing state, `install.present`, and uninstall of a plugin whose folder is gone; verify `pnpm changeset status` lists it
- [x] 6.2 Update `self-hosting/features/plugins.md` in `abinest/docs` (states table gets Missing; the managed-plugin paragraph says uninstall also works when the folder is gone), or, when the docs repository is not available, list that page in the PR description

## 7. Pull request

- [x] 7.1 Commit the remaining work, push the branch, and open a pull request against `main`
