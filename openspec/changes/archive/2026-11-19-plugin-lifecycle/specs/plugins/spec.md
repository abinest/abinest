# Spec Delta

## ADDED Requirements

### Requirement: PluginInstall source column and migration
The Prisma schema MUST define enum `PluginInstallSource` with values `REGISTRY` and `LOCAL`. `PluginInstall` MUST gain a required `source` of that enum, defaulting to `LOCAL`, mapped to a non-null column on `plugin_installs`. The migration MUST be produced by Prisma create-only, MUST NOT be hand-edited, and MUST NOT contain data SQL; existing rows MUST receive `LOCAL` through the column default. No index, uniqueness or relation MUST be added.

#### Scenario: Existing rows become local
- **WHEN** the migration is applied to a database whose `plugin_installs` already holds a `hello` row
- **THEN** that row has `source` `LOCAL` and its other columns are unchanged

#### Scenario: New column is never null
- **WHEN** a `PluginInstall` row is created without naming `source`
- **THEN** the stored `source` is `LOCAL`

### Requirement: Admin uninstalls a plugin
An authenticated platform `ADMIN` MUST uninstall a plugin through `DELETE /api/v1/plugins/:pluginId` with an optional query `purgeData` that is `true` or `false` (default `false`) and no other query keys. The host MUST stop the plugin's worker if one is running, remove the folder `PLUGINS_DIR/<pluginId>`, and delete the `plugin_installs` row with Prisma Client. On success the response MUST be `204` with no body. The folder MUST be moved into the staging area with one rename before it is removed, so a failure never leaves a half-deleted plugin folder under its id. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`.

#### Scenario: Uninstall keeps data by default
- **WHEN** an admin DELETEs a running registry-installed `hello-plugin` without `purgeData`
- **THEN** the response is `204`, its routes are no longer served, `PLUGINS_DIR/hello-plugin` does not exist, its `plugin_installs` row is gone, and its persona user, the persona's messages and its `p_hello_plugin` schema still exist

#### Scenario: Disabled plugin is uninstalled
- **WHEN** an admin DELETEs a registry-installed plugin whose row has `enabled` false
- **THEN** the response is `204` and the folder and row are removed without starting a worker

#### Scenario: Invalid query
- **WHEN** an admin DELETEs with `purgeData=maybe` or an unknown query key
- **THEN** the response is `422` and `VALIDATION_FAILED` and nothing is stopped or removed

#### Scenario: Unknown plugin
- **WHEN** an admin DELETEs a `pluginId` with no `plugin_installs` row
- **THEN** the response is `404` and `PLUGIN_NOT_FOUND`

#### Scenario: User forbidden
- **WHEN** an authenticated `USER` sends `DELETE /api/v1/plugins/hello-plugin`
- **THEN** the response is `403` and `AUTH_INSUFFICIENT_ROLE` and the plugin is unchanged

#### Scenario: Reinstall after a data-keeping uninstall
- **WHEN** a plugin with a persona is uninstalled without `purgeData` and later installed again
- **THEN** the install creates a new `plugin_installs` row, reuses the plugin's schema, and links the kept persona user to the new row

### Requirement: Persona is reused after a data-keeping uninstall
When a plugin with a manifest `persona` needs a persona user and its row has no `personaUserId`, the host MUST first look for a `BOT` user whose email equals the plugin's bot email (`<pluginId>@bot.example.com`, lowercase). When one exists, the host MUST link it to the row and update its name from the manifest instead of creating a user. Only when none exists MUST it create one. This MUST NOT change the behaviour for a plugin whose row already has a `personaUserId`.

#### Scenario: Kept persona is relinked
- **WHEN** `hello-plugin` was uninstalled without `purgeData` and is installed again
- **THEN** no new user is created, the row's `personaUserId` is the earlier persona's id, and the earlier messages still belong to the plugin's persona

#### Scenario: First install creates the persona
- **WHEN** no user with the plugin's bot email exists
- **THEN** a `BOT` user is created and linked as before

#### Scenario: Persona is relinked after a purge too
- **WHEN** a plugin was uninstalled with `purgeData=true` and is installed again
- **THEN** the kept `BOT` user is linked to the new row and no second user is created

### Requirement: Uninstall may drop the plugin's database
With `purgeData=true`, after the plugin is stopped and its folder moved aside, the host MUST delete the `plugin_installs` row with Prisma Client and then drop the Postgres schema named by `pluginPostgresSchema(pluginId)` with `DROP SCHEMA IF EXISTS ... CASCADE`. The persona user, the messages it authored and the files it uploaded MUST NOT be deleted in either mode. A plugin without a schema MUST NOT fail the purge. If deleting the row fails, nothing MUST be dropped, the plugin folder MUST be restored, and the response MUST be the error. If dropping the schema fails after the row was deleted, the response MUST be an error and the folder MUST stay removed.

#### Scenario: Purge drops the plugin schema
- **WHEN** an admin DELETEs a plugin with `storage` true and `purgeData=true`
- **THEN** the response is `204` and the schema `p_<id>` no longer exists in the database

#### Scenario: Persona and messages survive a purge
- **WHEN** an admin DELETEs a plugin whose persona authored messages with `purgeData=true`
- **THEN** the persona user, its messages, the replies under them, and the files it uploaded still exist

#### Scenario: Purge without a schema
- **WHEN** an admin DELETEs a plugin that never created a schema with `purgeData=true`
- **THEN** the response is `204` and the folder and row are removed

#### Scenario: Row delete failure leaves everything in place
- **WHEN** deleting the `plugin_installs` row fails
- **THEN** the schema still exists, the folder is back at `PLUGINS_DIR/<id>`, and the response is an error

### Requirement: Only managed plugins are changed
Uninstall and update MUST act only on a plugin whose `PluginInstall.source` is `REGISTRY` and whose `PLUGINS_DIR/<pluginId>` is not a symbolic link, checked with `lstat`. Any other plugin MUST be refused with `409` and `PLUGIN_NOT_MANAGED` before anything is stopped, downloaded or deleted.

#### Scenario: Local plugin is refused
- **WHEN** an admin DELETEs a plugin whose row has `source` `LOCAL`
- **THEN** the response is `409` and `PLUGIN_NOT_MANAGED` and the worker, folder and row are unchanged

#### Scenario: Symlinked checkout is refused
- **WHEN** a plugin row has `source` `REGISTRY` and `PLUGINS_DIR/<id>` is a symbolic link
- **THEN** uninstall and update both respond `409` and `PLUGIN_NOT_MANAGED` and the link target is untouched

### Requirement: Lifecycle operations share one per-plugin lock
Install, update, uninstall, and the enable/disable PATCH of one `pluginId` MUST NOT run at the same time in this process. The lock MUST be the same set the registry install already uses. An update, uninstall or PATCH that finds the lock held MUST respond `409` with `PLUGIN_BUSY` and MUST NOT change any file, row or worker. An install that finds the lock held MUST keep responding `409` with `PLUGIN_ALREADY_INSTALLED`. The lock MUST be released when the operation ends, whether it succeeded or failed. Coordination across API replicas is not provided.

#### Scenario: Update during uninstall
- **WHEN** an uninstall of `hello-plugin` is running and an update of `hello-plugin` arrives
- **THEN** the update responds `409` and `PLUGIN_BUSY`

#### Scenario: Patch during update
- **WHEN** an update of `hello-plugin` is running and an admin PATCHes `enabled` false
- **THEN** the PATCH responds `409` and `PLUGIN_BUSY` and `enabled` does not change

#### Scenario: Lock is released after failure
- **WHEN** an uninstall fails with an error
- **THEN** a following update or uninstall of the same plugin is not answered with `PLUGIN_BUSY`

### Requirement: File watcher skips a locked plugin
While a lifecycle operation holds a plugin's lock, the plugin file watcher MUST NOT reload that plugin. A file change for that plugin that arrives during the operation MUST be dropped, because the operation starts the plugin itself from the final files.

#### Scenario: Update swap does not trigger a reload
- **WHEN** watching is on and an update replaces the plugin folder
- **THEN** the plugin is launched once by the update and no extra reload runs

## MODIFIED Requirements

### Requirement: PluginInstall row shape
The Prisma `PluginInstall` model MUST map to `plugin_installs` with required `id` string PK defaulting to cuid, required unique `pluginId` string of 1 to 64 characters stored as `VarChar(64)`, required `enabled` boolean defaulting to true, required `source` of enum `PluginInstallSource` defaulting to `LOCAL`, optional unique `personaUserId` string FK to `User.id` with `onDelete: Restrict`, required `createdAt` datetime defaulting to now, and required `updatedAt` datetime. `User` MUST have an optional one-to-one reverse relation for that FK. The table MUST NOT add version, checksum, runtime status, last-error, contributions, permissions, or `installedBy`.

#### Scenario: Fresh schema
- **WHEN** the schema is applied to a database that had no plugin tables
- **THEN** `plugin_installs` has exactly those columns and uniqueness and contains no rows

#### Scenario: No catalog columns
- **WHEN** a `PluginInstall` row exists
- **THEN** it has no version, checksum, runtime status, last-error, contributions, permissions, or `installedBy` columns

#### Scenario: Persona foreign key
- **WHEN** a `PluginInstall` row has a `personaUserId`
- **THEN** that value is a unique FK to `users.id` and deleting that user is restricted while the install row points at it

### Requirement: Boot upserts installs from disk
On API process start the host MUST scan the immediate child directories of `PLUGINS_DIR`, parse valid manifests whose folder name equals `id`, and upsert `PluginInstall` by `pluginId` using Prisma Client. A missing row MUST be inserted with `enabled` true and `source` `LOCAL`. An existing row MUST keep its stored `enabled` and `source` values. Invalid or mismatched folders MUST be skipped without failing boot.

#### Scenario: First boot inserts enabled
- **WHEN** `PLUGINS_DIR/hello` has a valid manifest and no `plugin_installs` row for `hello`
- **THEN** a row is created with `pluginId` `hello`, `enabled` true and `source` `LOCAL`

#### Scenario: Disabled stays disabled
- **WHEN** a `hello` row already exists with `enabled` false and boot scans a valid hello plugin
- **THEN** the row remains `enabled` false and `start` is not called

#### Scenario: Registry source survives boot
- **WHEN** a `hello-plugin` row exists with `source` `REGISTRY` and boot scans its folder
- **THEN** the row keeps `source` `REGISTRY`

### Requirement: Admin lists plugin installs
An authenticated platform `ADMIN` MUST list plugins through `GET /api/v1/plugins`. The response MUST be `{ registry: { available }, data }` with one item per `pluginId` that has a `plugin_installs` row or is in the registry index, sorted by `pluginId`. Each item MUST be `{ pluginId, install, registry }`. `install` MUST be null without a row, otherwise `{ enabled, running, version, source }`. `registry` MUST be null when the id is not in the index or no index can be read, otherwise `{ repository, latestVersion, releases }`, where each release has `version`, `prerelease`, `publishedAt`, and `compatible`. `running` MUST be true only while that plugin's `start` has succeeded, its worker is alive, and `stop` has not since been called. `version` MUST be the on-disk manifest version when readable, otherwise null. `source` MUST be the stored `PluginInstall.source`. `available` MUST be false only when no registry index can be read, and the list MUST then still return every installed plugin. The list MUST NOT use cursor pagination. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`.

#### Scenario: Admin sees hello
- **WHEN** an admin lists plugins after a successful hello start
- **THEN** `data` includes `pluginId` `hello` with `install.enabled` true, `install.running` true, `install.version` `0.0.1` and `install.source` `LOCAL`

#### Scenario: Registry-installed plugin shows its source
- **WHEN** an admin lists plugins after installing `hello-plugin` from the registry
- **THEN** its item has `install.source` `REGISTRY`

#### Scenario: Dead worker is not running
- **WHEN** hello's worker has exited unexpectedly
- **THEN** the listing shows `install.enabled` true and `install.running` false

#### Scenario: Registry plugin not installed
- **WHEN** the index has `hello-plugin` and there is no `plugin_installs` row for it
- **THEN** its item has `install` null and `registry.repository` `abinest/hello-plugin`

#### Scenario: Installed plugin missing from the index
- **WHEN** a `plugin_installs` row exists for `local-tool` and the index has no `local-tool`
- **THEN** its item has `registry` null and a non-null `install`

#### Scenario: Registry unreachable
- **WHEN** no index can be read and a `hello` row exists
- **THEN** the response is `200`, `registry.available` is false, and `data` includes `hello` with `registry` null

#### Scenario: User forbidden
- **WHEN** an authenticated `USER` requests `GET /api/v1/plugins`
- **THEN** the system responds with `403` and `AUTH_INSUFFICIENT_ROLE`
