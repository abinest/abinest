# Proposal

## Why

An admin can install a plugin from the registry and enable or disable it, but cannot move it to a newer release or remove it. `POST /api/v1/plugins` answers `409 PLUGIN_ALREADY_INSTALLED` for a plugin that is already on disk, and nothing deletes a plugin's folder or row, or its database. Admins therefore still need server access for the two most common maintenance tasks. The panel marketplace (a separate change) needs these operations in the API first.

## What Changes

- Add **update**: `POST /api/v1/plugins/:pluginId/update` moves an installed plugin to the registry's `latestVersion`. No version is chosen by the caller and downgrades are not supported. The new release is downloaded and verified into staging while the old version keeps running; only then is the old folder swapped out and the plugin relaunched with migrations. If the swap or the launch fails, the old folder is put back, the plugin stays not running, and the call returns an error.
- Add **uninstall**: `DELETE /api/v1/plugins/:pluginId` stops the worker, removes `PLUGINS_DIR/<id>` and deletes the `plugin_installs` row. The persona user, its messages and the files it uploaded are always kept, and by default so is the plugin's `p_<id>` Postgres schema, so a later reinstall finds its data again.
- Add **database removal**: `DELETE /api/v1/plugins/:pluginId?purgeData=true` additionally drops the plugin's `p_<id>` Postgres schema. This cannot be undone. It never deletes the persona user, its messages or its files, because deleting messages would also remove other users' replies under them.
- Record **where a plugin came from**: new `PluginInstallSource` enum (`REGISTRY`, `LOCAL`) and `plugin_installs.source`. Registry installs write `REGISTRY`; boot discovery of a folder without a row writes `LOCAL`; existing rows become `LOCAL`.
- Update and uninstall only act on `REGISTRY` plugins whose folder is not a symbolic link. `LOCAL` plugins and symlinked folders (development checkouts) are refused with a new error code.
- Share one per-plugin lock between install, update, uninstall and enable/disable (single replica assumed), and make the file watcher skip plugins that hold the lock.
- Return `install.source` in the admin plugin list.
- **BREAKING (contracts):** `PluginInstallState` gains a required `source` field.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugins`: `PluginInstall` gains `source` and the `PluginInstallSource` enum; boot discovery writes `LOCAL` for new rows; the admin list returns `install.source`; PATCH is refused while a lifecycle operation runs; the file watcher skips a locked plugin; new requirements for uninstall (with and without dropping the plugin database).
- `plugin-registry`: new requirements for update to the latest release, the managed-plugin rule (`REGISTRY` source, no symlink), and the shared per-plugin lock; install records `source` `REGISTRY`.

## Impact

- **Database:** one Prisma migration adding enum `PluginInstallSource` and column `plugin_installs.source` (default `LOCAL`, which also backfills existing rows). Purge drops the schema `p_<id>`; no further schema change.
- **API:** `apps/api/src/plugins/` (controller, service, installer, supervisor/host stop, file watcher), new DTOs.
- **Contracts:** `packages/contracts` (`PluginInstallState.source`, `PluginInstallSource`, uninstall query schema, new error codes `PLUGIN_NOT_MANAGED`, `PLUGIN_BUSY`, `PLUGIN_UP_TO_DATE`, `PLUGIN_UPDATE_FAILED`).
- **Bruno:** requests for update and uninstall.
- **Docs (`abinest/docs`):** pages for the plugin admin API and for plugin management need the new endpoints and the keep-or-drop-database behaviour; to be listed in the last task.
- **Not in scope:** rolling back database migrations after a failed update, choosing a version or downgrading, the panel UI (separate change `plugin-marketplace-ui`), deleting the persona user, its messages or its files, multi-replica coordination.
