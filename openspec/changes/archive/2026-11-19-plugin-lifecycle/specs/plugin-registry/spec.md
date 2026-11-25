# Spec Delta

## ADDED Requirements

### Requirement: Admin updates a registry plugin to the latest release
An authenticated `ADMIN` MUST update through `POST /api/v1/plugins/:pluginId/update` with no body. The host MUST target the plugin's registry `latestVersion` and MUST NOT accept a version. On success the response MUST be `200` with the plugin's list item. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`. A `pluginId` with no `plugin_installs` row MUST receive `404` and `PLUGIN_NOT_FOUND`. A plugin that is not managed MUST receive `409` and `PLUGIN_NOT_MANAGED`. The index MUST be read fresh once before the host decides that the plugin has no registry entry; a missing entry MUST respond `404` and `PLUGIN_NOT_IN_REGISTRY`, an unreadable registry `503` and `PLUGIN_REGISTRY_UNAVAILABLE`, and a null `latestVersion` `422` and `PLUGIN_INCOMPATIBLE`. When the on-disk manifest version equals `latestVersion`, or is higher, the host MUST respond `409` with `PLUGIN_UP_TO_DATE` and change nothing.

#### Scenario: Update to latest
- **WHEN** `hello-plugin` `0.1.0` is installed from the registry, `latestVersion` is `0.2.0`, and an admin POSTs `/api/v1/plugins/hello-plugin/update`
- **THEN** the response is `200` and the item's `install.version` is `0.2.0`

#### Scenario: Already current
- **WHEN** the installed version equals `latestVersion`
- **THEN** the response is `409` and `PLUGIN_UP_TO_DATE` and nothing is downloaded

#### Scenario: No downgrade
- **WHEN** the installed version is `0.3.0` and `latestVersion` is `0.2.0`
- **THEN** the response is `409` and `PLUGIN_UP_TO_DATE` and the folder is unchanged

#### Scenario: Not in registry
- **WHEN** a registry-sourced plugin's id is missing from a freshly read index
- **THEN** the response is `404` and `PLUGIN_NOT_IN_REGISTRY`

#### Scenario: Registry down
- **WHEN** no index can be read
- **THEN** the response is `503` and `PLUGIN_REGISTRY_UNAVAILABLE` and the running plugin is not stopped

#### Scenario: Body is rejected
- **WHEN** an admin POSTs the update with a body containing `version`
- **THEN** the response is `422` and `VALIDATION_FAILED` and nothing is downloaded

### Requirement: Update verifies before it replaces
The host MUST download, checksum-verify, validate and extract the target release into the staging area with the same rules as install, while the current version keeps running. A failure in any of those steps MUST respond with the install error code for that failure (`PLUGIN_DOWNLOAD_FAILED` or `PLUGIN_ARCHIVE_INVALID`), MUST remove the staging folder, and MUST NOT stop the plugin or touch `PLUGINS_DIR/<pluginId>`.

#### Scenario: Bad checksum leaves the plugin running
- **WHEN** the new archive's SHA-256 differs from its checksum file
- **THEN** the response is `502` and `PLUGIN_DOWNLOAD_FAILED`, the old version is still running and its folder is unchanged

#### Scenario: Manifest mismatch
- **WHEN** the new archive's `plugin.json` version differs from the release version
- **THEN** the response is `502` and `PLUGIN_ARCHIVE_INVALID` and the old version is still running

### Requirement: Update swaps the folder and relaunches
After verification the host MUST stop the plugin's worker if one is running, rename `PLUGINS_DIR/<pluginId>` to a backup folder inside the staging area, rename the verified folder to `PLUGINS_DIR/<pluginId>`, and, when the row is `enabled`, launch the plugin exactly as an enable does, including the engines check, persona, plugin schema and migrations. A disabled plugin MUST be swapped without being started. After a successful launch, or for a disabled plugin, the host MUST remove the backup folder and keep the row, `enabled`, `source` and `personaUserId` unchanged.

#### Scenario: Enabled plugin is relaunched with migrations
- **WHEN** an enabled `storage` plugin is updated and the new release ships a migration
- **THEN** the new worker's `start` receives `db.migrate` true and the migration is applied

#### Scenario: Disabled plugin stays stopped
- **WHEN** a disabled plugin is updated
- **THEN** its folder holds the new release, no worker is started, and `enabled` is still false

#### Scenario: Backup is cleaned
- **WHEN** an update succeeds
- **THEN** no backup folder remains in the staging area

### Requirement: Failed update restores the previous folder
When the swap or the launch fails (the engines check, persona creation, migration, `start` error or `PLUGIN_START_TIMEOUT_MS`), the host MUST remove the new folder, rename the backup back to `PLUGINS_DIR/<pluginId>`, leave the plugin not running, leave `enabled` unchanged, and respond `500` with `PLUGIN_UPDATE_FAILED`. The host MUST NOT start the restored version. Database migrations that already ran MUST NOT be reverted.

#### Scenario: New release fails to start
- **WHEN** the new release's `start` throws
- **THEN** the response is `500` and `PLUGIN_UPDATE_FAILED`, `PLUGINS_DIR/<id>` holds the previous version, `install.running` is false and `install.enabled` is still true

#### Scenario: Migration fails
- **WHEN** a migration of the new release fails
- **THEN** the previous folder is restored, the plugin is not running, and the failed migration is not rolled back by the host

#### Scenario: Restored plugin can be started by hand
- **WHEN** a failed update was followed by an admin PATCH with `enabled` false and then true
- **THEN** the previous version is launched like any enable

### Requirement: Boot recovers an interrupted update
On API start, before leftover staging folders are removed, the host MUST look in the staging area for update backup folders (`<pluginId>-old`). For each one whose `PLUGINS_DIR/<pluginId>` does not exist, the host MUST rename the backup back to `PLUGINS_DIR/<pluginId>`. A backup whose target exists MUST be removed with the rest of the staging area. This supersedes the plain cleanup of the staging area only for backups.

#### Scenario: Crash between the two renames
- **WHEN** the API stopped after the old folder was moved to `.staging/hello-plugin-old` and before the new one was renamed in, and the API starts again
- **THEN** `PLUGINS_DIR/hello-plugin` holds the old version again and boot discovery finds it

#### Scenario: Backup of a finished update
- **WHEN** a leftover `.staging/hello-plugin-old` exists and `PLUGINS_DIR/hello-plugin` exists
- **THEN** the backup is removed and the plugin folder is unchanged

## MODIFIED Requirements

### Requirement: Installed plugin is enabled and launched
After the rename, the install MUST upsert `PluginInstall` for `pluginId` with `enabled` true and `source` `REGISTRY`, through Prisma Client, keeping an existing `personaUserId`. It MUST then launch the plugin as an enable through PATCH does, including the engines check, persona, plugin schema, and migrations. A failed launch MUST still respond `201`, with `install.running` false, and MUST keep the folder and row.

#### Scenario: Install starts the plugin
- **WHEN** an admin installs `hello-plugin` and its `start` succeeds
- **THEN** the item has `install.enabled` true, `install.running` true and `install.source` `REGISTRY`, and its routes are served without an API restart

#### Scenario: Launch fails after install
- **WHEN** an installed plugin's `start` throws
- **THEN** the response is `201` with `install.running` false, and `PLUGINS_DIR/<id>` and its row remain

#### Scenario: Earlier disabled row
- **WHEN** a `plugin_installs` row for `hello-plugin` with `enabled` false and `source` `LOCAL` exists, its folder is missing, and an admin installs it
- **THEN** the row becomes `enabled` true and `source` `REGISTRY` and keeps its `personaUserId`
