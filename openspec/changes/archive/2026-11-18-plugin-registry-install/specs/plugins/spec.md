# Spec Delta

## MODIFIED Requirements

### Requirement: Folder name matches manifest id
The plugin directory name under `PLUGINS_DIR` MUST equal `plugin.json` `id`. A mismatch MUST skip that plugin, MUST NOT upsert `plugin_installs` for it, and MUST NOT take down the API.

#### Scenario: Mismatch is skipped
- **WHEN** folder `hello` contains `plugin.json` with `id` `other`
- **THEN** no `plugin_installs` row for `other` or `hello` is written from that folder and the API stays up

### Requirement: Boot upserts installs from disk
On API process start the host MUST scan the immediate child directories of `PLUGINS_DIR`, parse valid manifests whose folder name equals `id`, and upsert `PluginInstall` by `pluginId` using Prisma Client. A missing row MUST be inserted with `enabled` true. An existing row MUST keep its stored `enabled` value. Invalid or mismatched folders MUST be skipped without failing boot.

#### Scenario: First boot inserts enabled
- **WHEN** `PLUGINS_DIR/hello` has a valid manifest and no `plugin_installs` row for `hello`
- **THEN** a row is created with `pluginId` `hello` and `enabled` true

#### Scenario: Disabled stays disabled
- **WHEN** a `hello` row already exists with `enabled` false and boot scans a valid hello plugin
- **THEN** the row remains `enabled` false and `start` is not called

### Requirement: Admin lists plugin installs
An authenticated platform `ADMIN` MUST list plugins through `GET /api/v1/plugins`. The response MUST be `{ registry: { available }, data }` with one item per `pluginId` that has a `plugin_installs` row or is in the registry index, sorted by `pluginId`. Each item MUST be `{ pluginId, install, registry }`. `install` MUST be null without a row, otherwise `{ enabled, running, version }`. `registry` MUST be null when the id is not in the index or no index can be read, otherwise `{ repository, latestVersion, releases }`, where each release has `version`, `prerelease`, `publishedAt`, and `compatible`. `running` MUST be true only while that plugin's `start` has succeeded, its worker is alive, and `stop` has not since been called. `version` MUST be the on-disk manifest version when readable, otherwise null. `available` MUST be false only when no registry index can be read, and the list MUST then still return every installed plugin. The list MUST NOT use cursor pagination. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`.

#### Scenario: Admin sees hello
- **WHEN** an admin lists plugins after a successful hello start
- **THEN** `data` includes `pluginId` `hello` with `install.enabled` true, `install.running` true, and `install.version` `0.0.1`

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
An authenticated platform `ADMIN` MUST PATCH `/api/v1/plugins/:pluginId` with a strict `{ enabled: boolean }`. The host MUST persist `enabled` with Prisma Client, `start` when turning true if not running, `stop` when turning false if running, and return that plugin's list item shape `{ pluginId, install, registry }`. A registry that cannot be read MUST NOT fail the PATCH; `registry` is then null. The API process MUST stay up. The same `enabled` value MUST NOT `start` or `stop` again.

#### Scenario: Disable stops routes
- **WHEN** an admin PATCHes `hello` with `enabled` false while it is running
- **THEN** the row is `enabled` false, `install.running` is false, and a later session GET to `/api/v1/ext/hello/ping` is not handled by hello

#### Scenario: Enable starts without process restart
- **WHEN** an admin PATCHes `hello` with `enabled` true while the API process is already listening and dist exists
- **THEN** `start` runs and a session GET to `/api/v1/ext/hello/ping` is handled without restarting the API

#### Scenario: Registry down during patch
- **WHEN** no registry index can be read and an admin PATCHes `hello`
- **THEN** the PATCH succeeds and the returned item has `registry` null

## ADDED Requirements

### Requirement: Plugins directory is host config
The API MUST read optional `PLUGINS_DIR` through its typed config. When it is set, the directory MUST be that path, resolved against the working directory. When it is unset, it MUST be `data/plugins` under the root directory of the `@abinest/api` package, which is the same whether the API runs from sources, a workspace build, or the container image. The default MUST NOT depend on the working directory.

#### Scenario: Default from the package root
- **WHEN** the API starts without `PLUGINS_DIR` from the container image, whose package root is `/app`
- **THEN** the plugins directory is `/app/data/plugins`

#### Scenario: Working directory does not matter
- **WHEN** the API starts in the workspace without `PLUGINS_DIR`, once from `apps/api` and once from the repository root
- **THEN** the plugins directory is `apps/api/data/plugins` both times

#### Scenario: Explicit directory
- **WHEN** `PLUGINS_DIR` is `/srv/plugins`
- **THEN** the plugins directory is `/srv/plugins`

### Requirement: Boot prepares a writable plugins directory
Before discovering plugins, the API MUST create the plugins directory with any missing parents. When it cannot be created or is not writable by the API process, boot MUST fail with an error that names the directory.

#### Scenario: Missing directory is created
- **WHEN** the API boots and the plugins directory does not exist
- **THEN** the directory exists after boot and discovery finds no plugins

#### Scenario: Read-only directory fails boot
- **WHEN** the plugins directory exists but is not writable by the API process
- **THEN** API boot fails and the error names that directory

### Requirement: Image persists the plugins directory
The API container image MUST create `/app/data/plugins` owned by its non-root runtime user and MUST declare `/app/data` a volume. The swarm stack MUST mount a named volume at `/app/data` for the API service, so installed plugins survive container replacement. The workspace MUST ignore `apps/api/data/` in git.

#### Scenario: Plugins survive a redeploy
- **WHEN** a plugin is installed on the swarm stack and the API service is redeployed with a new image
- **THEN** the plugin folder is still in the plugins directory and boot discovers it

#### Scenario: Runtime user can write
- **WHEN** the image starts as its non-root user without `PLUGINS_DIR`
- **THEN** boot passes the writability check
