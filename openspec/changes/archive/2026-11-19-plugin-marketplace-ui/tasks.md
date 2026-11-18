# Tasks

## 1. State logic

- [x] 1.1 Add `apps/panel/src/lib/plugin-state.ts` with a numeric `major.minor.patch` compare and `derivePluginState(item, registryAvailable)` returning the primary state, the offered actions (install, update with target version, enable/disable, uninstall) and an explanatory notice key, following the priority table in the `plugin-marketplace` spec. Verify with `apps/panel/test/plugin-state.spec.ts` under `pnpm --filter @abinest/panel test`, covering: available, incompatible, local, failed start, disabled, running, update available, equal version, installed newer, `0.9.0` vs `0.10.0`, registry unavailable (no install/update), and an item with `install` set and `registry` null.

## 2. API module and query keys

- [x] 2.1 Add `apps/panel/src/api/plugins.api.ts` with `list`, `install(pluginId)`, `update(pluginId)`, `setEnabled(pluginId, enabled)` and `uninstall(pluginId, { purgeData })`; responses with a body are parsed with the shared schemas, install sends no `version`, uninstall adds `purgeData=true` only when set. Add `plugins.list` to `api/query-keys.ts`. Verify `pnpm --filter @abinest/panel typecheck` passes; the update and uninstall calls need `@abinest/contracts` from `plugin-lifecycle` (build it first).

## 3. Locales

- [x] 3.1 Add the `plugins` strings (page title, filters, search, states, action labels, notices, reload hint, dialog text, success acknowledgements, empty and registry-down messages) and the `nav.plugins` label to `locales/en.ts` and `locales/tr.ts` with identical keys. Add `errors.PLUGIN_*` for every `PLUGIN_*` code in the shared `ErrorCode` list in both files. Verify with a test in `apps/panel/test/` that compares the key sets of the two locales and that every `PLUGIN_*` code in `ErrorCode` has an `errors.<code>` entry in both.

## 4. Page and components

- [x] 4.1 Add `components/plugins/PluginCard.vue`: id, installed and available version, state tag, notice text, actions from `derivePluginState`, per-entry busy state and error region. Verify `pnpm --filter @abinest/panel typecheck` and lint pass.
- [x] 4.2 Add `components/plugins/PluginUninstallDialog.vue`: consequences text, a statement that the bot user, messages and files are kept, an unchecked delete-database option, extra warning and id input shown only when checked, Confirm disabled until the typed text equals the plugin id, Cancel sends nothing, its own error region. Verify typecheck and lint pass and add a test for the confirm-enabled rule if it is extracted into a function.
- [x] 4.3 Add `views/plugins/PluginsView.vue`: list query with pending, error and empty text, refresh control, All/Installed/Available filter and id search done client-side, registry-down notice, one mutation per action with per-plugin busy and error state, list invalidation and success acknowledgement on success, and the reload hint after a successful install or update. Verify typecheck and lint pass and that filtering is covered by a pure helper test (filter plus search combination).

## 5. Routing and navigation

- [x] 5.1 Add the `plugins` route (`/plugins`, `requiresRole: "ADMIN"`) in `router/index.ts` and a Plugins destination in the admin group of `UserMenu.vue`, including its selected state and navigation handler. Verify typecheck passes and that the route meta matches the existing `users` route.

## 6. Checks and docs

- [ ] 6.1 Run `pnpm exec turbo run lint typecheck test build` for `@abinest/panel` (with `@abinest/contracts` built from `plugin-lifecycle`) and fix findings. Verify all pass.
- [x] 6.2 Name the `abinest/docs` page to update: the panel/admin guide section on managing plugins (the Plugins page, states, update to latest only, uninstall with and without dropping the plugin database, reload hint). Update it, or list it in the PR description if the docs repository is not available in the session. Verify the page is named in the PR description.
