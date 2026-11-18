# Tasks

## 1. Contracts and database

- [x] 1.1 Add `pluginInstallSourceSchema` (`REGISTRY` | `LOCAL`) and a required `source` on `pluginInstallStateSchema`; add `uninstallPluginQuerySchema` (strict, `purgeData` accepting only `"true"`/`"false"`, default false). Verify `pnpm --filter @abinest/contracts build` and its tests pass, with cases for valid, unknown-key and `purgeData=maybe` queries.
- [x] 1.2 Add error codes `PLUGIN_NOT_MANAGED` (409), `PLUGIN_BUSY` (409), `PLUGIN_UP_TO_DATE` (409), `PLUGIN_UPDATE_FAILED` (500) to the error code list and status map. Verify the contracts error-code test still passes and covers the new entries.
- [ ] 1.3 Add enum `PluginInstallSource` and `PluginInstall.source` (default `LOCAL`) to `schema.prisma` and generate the migration with `prisma migrate dev --create-only`, without hand-editing the SQL. Verify the SQL only creates the enum and adds the column with its default, then run `pnpm --filter @abinest/api db:deploy` against a database that has an existing `plugin_installs` row and confirm that row reads `LOCAL`.

## 2. Install source, persona reuse, lock

- [x] 2.1 Make boot discovery insert new rows with `source` `LOCAL` and leave `enabled`/`source` of existing rows untouched; make `PluginsService.install` upsert `source` `REGISTRY` (including over an earlier `LOCAL` row). Verify with API tests for first boot, existing `REGISTRY` row surviving boot, and install over a disabled `LOCAL` row.
- [x] 2.2 Return `install.source` from `installState` in list, install, setEnabled and update responses. Verify list tests assert `source` for a local and a registry plugin.
- [x] 2.3 Extend `ensurePersona` to look up a `BOT` user by the plugin bot email before creating one, relink it and refresh its name. Verify tests: kept persona is relinked without creating a user, fresh install creates one, row with an existing `personaUserId` behaves as before.
- [x] 2.4 Replace the `installing` set by a shared per-plugin lock helper; install keeps `PLUGIN_ALREADY_INSTALLED` when busy, `setEnabled` uses `PLUGIN_BUSY`; make `PluginsService.reload` return early while the lock is held. Verify tests: concurrent install still yields one `409 PLUGIN_ALREADY_INSTALLED`, PATCH during a held lock yields `PLUGIN_BUSY`, lock released after a throwing operation, reload skipped while locked.

## 3. Installer and staging

- [x] 3.1 Split `PluginInstaller.install` into `stage` (download, checksum, entry safety, unpack, manifest check; returns the staging path) and the final rename; keep `install` behaviour identical. Verify the existing installer tests pass unchanged and a new test shows `stage` leaves `PLUGINS_DIR/<id>` untouched.
- [x] 3.2 Add `restoreInterruptedUpdates(pluginsDir)` to the plugins-directory preparation, run before the staging cleanup: rename `<id>-old` backups back when `PLUGINS_DIR/<id>` is missing, drop them otherwise. Verify tests for crash between renames and for a finished update's leftover backup.

## 4. Update

- [x] 4.1 Add `PluginsService.update(pluginId)` implementing the managed check (`source` `REGISTRY`, `lstat` not a symlink), fresh index read, `PLUGIN_UP_TO_DATE` for equal or higher installed versions, `stage`, stop, two-rename swap, launch with migrations when enabled, backup cleanup, and the restore-and-`PLUGIN_UPDATE_FAILED` path that leaves the plugin stopped. Verify API tests for: success on an enabled plugin, success on a disabled plugin (not started), up-to-date, installed higher than latest, not in registry, registry down, `LOCAL` and symlink refusal, bad checksum leaving the old plugin running, start failure restoring the old folder with `running` false.
- [x] 4.2 Add `POST /plugins/:pluginId/update` (ADMIN only, empty strict body) to `PluginsController`. Verify e2e tests for `200`, `401`, `403` and `422` on a body with `version`.

## 5. Uninstall

- [x] 5.1 Add `PluginsService.uninstall(pluginId, { purgeData })` for the data-keeping path: managed check, lock, stop, rename folder into staging, delete the row, remove the staged folder, restore the folder when the row delete fails. Verify tests that folder and row are gone, persona user/messages/schema remain, disabled plugin is removed without starting, `LOCAL`/symlink refused, unknown id `404`.
- [x] 5.2 Implement the purge path: delete the install row, then `DROP SCHEMA IF EXISTS` through the validated `pluginPostgresSchema` identifier with `$executeRawUnsafe` and a code comment stating Prisma cannot express DDL; never delete the persona, its messages or its files. Verify unit tests: the schema is dropped only after the row is deleted, a failed row delete drops nothing and restores the folder, persona/message/file deletes are never called.
- [x] 5.3 Confirm from `schema.prisma` that deleting the install row and dropping the schema cannot be blocked by a `Restrict` relation. Verified by reading every relation to `User`, `Message` and `File`: only the persona side (`PluginInstall.personaUserId`) points at them, and the purge deletes only the row.
- [x] 5.4 Add `DELETE /plugins/:pluginId` (ADMIN only, strict `purgeData` query, `204`) to `PluginsController`. Verify e2e tests for `204` both modes, `422` on `purgeData=maybe`, `401`, `403`.

## 6. Reinstall and API collection

- [ ] 6.1 Run a data-keeping uninstall followed by a reinstall against a real database and confirm the kept persona is relinked and its history is intact. Verify by running the existing API integration test setup against a throwaway database.
- [x] 6.2 Add Bruno requests under `bruno/plugins/` for update, uninstall and uninstall with `purgeData=true`. Verify the files follow the sibling requests' structure and the collection loads.

## 7. Final checks and docs

- [ ] 7.1 Run `pnpm exec turbo run lint typecheck test build` for `@abinest/contracts` and `@abinest/api` and fix findings. Verify all pass.
- [x] 7.2 Update the `abinest/docs` pages listed here (or list them in the PR description if the docs repository is not available in the session): the plugin admin API reference (new `POST /plugins/:pluginId/update`, `DELETE /plugins/:pluginId?purgeData`, `install.source`, new error codes), the plugin installation/management page (update to latest only, keep-vs-purge behaviour, local and symlinked plugins are not removable, older registry installs show as local and must be reinstalled once), and the plugin-directory/self-hosting page (`.staging` backup recovery on boot). Verify each page is named in the PR description.
