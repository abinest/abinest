# Spec Delta

## MODIFIED Requirements

### Requirement: plugin.json manifest
A plugin root MUST contain `plugin.json` as a strict object with required `id` (1 to 64 characters matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`), required `version` matching `major.minor.patch` with no prerelease, required `engines`, optional `persona` as a strict object with required `name` (trimmed 1 to 120 characters), optional `storage` boolean, optional `ui` boolean, optional `name` (trimmed 1 to 80 characters), optional `description` (trimmed 1 to 200 characters), and optional `category` (at most 32 characters matching `^[a-z]+(-[a-z]+)*$`). Unknown fields MUST fail parse. The file MUST NOT require `entry`, permissions, or contributions.

#### Scenario: Valid hello manifest
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1", "engines": { "core": "^0.1.0", "sdk": "^0.1.0" } }`
- **THEN** the host accepts it

#### Scenario: Valid persona
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1", "engines": { "core": "^0.1.0", "sdk": "^0.1.0" }, "persona": { "name": "Hello" } }`
- **THEN** the host accepts it

#### Scenario: Valid storage
- **WHEN** `plugin.json` has a valid `id`, `version` and `engines`, and `storage` is `true` or `false`
- **THEN** the host accepts it

#### Scenario: Valid ui
- **WHEN** `plugin.json` has a valid `id`, `version` and `engines`, and `ui` is `true` or `false`
- **THEN** the host accepts it

#### Scenario: Extra field rejected
- **WHEN** `plugin.json` includes a field other than `id`, `version`, `engines`, `persona`, `storage`, `ui`, `name`, `description`, and `category`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid id rejected
- **WHEN** `id` is `Hello` or `hello_plugin`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid persona rejected
- **WHEN** `persona` is `true` or `{ "name": "Hello", "avatar": "x" }` or `{ "name": "" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid storage rejected
- **WHEN** `storage` is `"yes"` or `1`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid ui rejected
- **WHEN** `ui` is `"yes"` or `1`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Missing engines rejected
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Valid listing fields
- **WHEN** `plugin.json` has a valid `id`, `version` and `engines`, and declares `name` `Hello`, `description` `Says hello` and `category` `developer-tools`
- **THEN** the host accepts it

#### Scenario: Invalid listing field rejected
- **WHEN** `name` is `""`, `description` is longer than 200 characters, or `category` is `Developer Tools`
- **THEN** the host rejects the manifest and does not start that plugin

### Requirement: Admin lists plugin installs
An authenticated platform `ADMIN` MUST list plugins through `GET /api/v1/plugins`. The response MUST be `{ registry: { available }, data }` with one item per `pluginId` that has a `plugin_installs` row or is in the registry index, sorted by `pluginId`. Each item MUST be `{ pluginId, install, registry, listing }`, where `listing` follows the `plugin-listing` capability. `install` MUST be null without a row, otherwise `{ enabled, running, version, source }`. `registry` MUST be null when the id is not in the index or no index can be read, otherwise `{ repository, latestVersion, releases }`, where each release has `version`, `prerelease`, `publishedAt`, and `compatible`. `running` MUST be true only while that plugin's `start` has succeeded, its worker is alive, and `stop` has not since been called. `version` MUST be the on-disk manifest version when readable, otherwise null. `source` MUST be the stored `PluginInstall.source`. `available` MUST be false only when no registry index can be read, and the list MUST then still return every installed plugin. The list MUST NOT use cursor pagination. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`.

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

### Requirement: Admin enables and disables without restart
An authenticated platform `ADMIN` MUST PATCH `/api/v1/plugins/:pluginId` with a strict `{ enabled: boolean }`. The host MUST persist `enabled` with Prisma Client, `start` when turning true if not running, `stop` when turning false if running, and return that plugin's list item shape `{ pluginId, install, registry, listing }`. A registry that cannot be read MUST NOT fail the PATCH; `registry` is then null. The API process MUST stay up. The same `enabled` value MUST NOT `start` or `stop` again.

#### Scenario: Disable stops routes
- **WHEN** an admin PATCHes `hello` with `enabled` false while it is running
- **THEN** the row is `enabled` false, `install.running` is false, and a later session GET to `/api/v1/ext/hello/ping` is not handled by hello

#### Scenario: Enable starts without process restart
- **WHEN** an admin PATCHes `hello` with `enabled` true while the API process is already listening and dist exists
- **THEN** `start` runs and a session GET to `/api/v1/ext/hello/ping` is handled without restarting the API

#### Scenario: Registry down during patch
- **WHEN** no registry index can be read and an admin PATCHes `hello`
- **THEN** the PATCH succeeds and the returned item has `registry` null
