## MODIFIED Requirements

### Requirement: Admin lists plugin installs
An authenticated platform `ADMIN` MUST list plugins through `GET /api/v1/plugins`. The response MUST be `{ registry: { available }, data }` with one item per `pluginId` that has a `plugin_installs` row or is in the registry index, sorted by `pluginId`. Each item MUST be `{ pluginId, install, registry, listing }`, where `listing` follows the `plugin-listing` capability. `install` MUST be null without a row, otherwise `{ enabled, running, version, source, present }`. `registry` MUST be null when the id is not in the index or no index can be read, otherwise `{ repository, latestVersion, releases }`, where each release has `version`, `prerelease`, `publishedAt`, and `compatible`. `running` MUST be true only while that plugin's `start` has succeeded, its worker is alive, and `stop` has not since been called. `version` MUST be the on-disk manifest version when readable, otherwise null. `source` MUST be the stored `PluginInstall.source`. `present` MUST be true when an entry named `<pluginId>` exists in `PLUGINS_DIR`, checked with `lstat` so a symbolic link counts as present, and false otherwise. `available` MUST be false only when no registry index can be read, and the list MUST then still return every installed plugin. The list MUST NOT use cursor pagination. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`.

#### Scenario: Admin sees hello
- **WHEN** an admin lists plugins after a successful hello start
- **THEN** `data` includes `pluginId` `hello` with `install.enabled` true, `install.running` true, `install.version` `0.0.1`, `install.source` `LOCAL` and `install.present` true

#### Scenario: Registry-installed plugin shows its source
- **WHEN** an admin lists plugins after installing `hello-plugin` from the registry
- **THEN** its item has `install.source` `REGISTRY`

#### Scenario: Dead worker is not running
- **WHEN** hello's worker has exited unexpectedly
- **THEN** the listing shows `install.enabled` true and `install.running` false

#### Scenario: Folder missing after a plugins directory change
- **WHEN** a `plugin_installs` row for `hello` with `source` `LOCAL` exists and `PLUGINS_DIR` has no `hello` entry
- **THEN** its item has `install.present` false, `install.running` false and `install.version` null

#### Scenario: Symbolic link counts as present
- **WHEN** `PLUGINS_DIR/hello` is a symbolic link, including one whose target no longer exists
- **THEN** its item has `install.present` true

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

### Requirement: Only managed plugins are changed
Uninstall and update MUST act only on a plugin whose `PluginInstall.source` is `REGISTRY` and whose `PLUGINS_DIR/<pluginId>` is not a symbolic link, checked with `lstat`. The one exception is the uninstall of a plugin whose folder is missing. Any other plugin MUST be refused with `409` and `PLUGIN_NOT_MANAGED` before anything is stopped, downloaded or deleted.

#### Scenario: Local plugin is refused
- **WHEN** an admin DELETEs a plugin whose row has `source` `LOCAL` and whose folder exists
- **THEN** the response is `409` and `PLUGIN_NOT_MANAGED` and the worker, folder and row are unchanged

#### Scenario: Symlinked checkout is refused
- **WHEN** a plugin row has `source` `REGISTRY` and `PLUGINS_DIR/<id>` is a symbolic link
- **THEN** uninstall and update both respond `409` and `PLUGIN_NOT_MANAGED` and the link target is untouched

#### Scenario: Missing folder does not unlock update
- **WHEN** a row for `hello` has `source` `LOCAL`, `PLUGINS_DIR` has no `hello` entry, and an admin POSTs `/api/v1/plugins/hello/update`
- **THEN** the response is `409` and `PLUGIN_NOT_MANAGED`

## ADDED Requirements

### Requirement: Uninstall clears a plugin whose folder is missing
When `lstat` finds no entry `PLUGINS_DIR/<pluginId>`, uninstall MUST accept the plugin whatever its `source`. It MUST stop any worker, delete the `plugin_installs` row, and drop the plugin's schema only with `purgeData=true`, as for a managed plugin. The persona user, its messages and its files MUST be kept.

#### Scenario: Local plugin with a missing folder is removed
- **WHEN** a row for `hello` has `source` `LOCAL`, `PLUGINS_DIR` has no `hello` entry, and an admin DELETEs `/api/v1/plugins/hello`
- **THEN** the response is `204`, the `plugin_installs` row is gone, and the persona user and its messages still exist

#### Scenario: Missing local plugin with purge
- **WHEN** a row for `hello` has `source` `LOCAL`, `PLUGINS_DIR` has no `hello` entry, and an admin DELETEs `/api/v1/plugins/hello?purgeData=true`
- **THEN** the response is `204`, the row is gone, and the schema `p_hello` no longer exists
