# Spec Delta

## Purpose

Platform admininin önceden tanımlı first-party katalogdan eklenti kurmasını, proje admininin kurulu eklentiyi kapatmasını, host’un eklenti SQL’ini aynı veritabanında ayrı schema’da koşmasını ve sohbet slot’larının yalnızca aktifken yanmasını tanımlar.

## ADDED Requirements

### Requirement: Host persists install, disable, and plugin migration rows
The Prisma schema MUST include a `PluginInstall` model mapped to `plugin_installs` with: required `id` string primary key defaulting to cuid; required unique `pluginId` string of 1 to 64 characters; optional `installedById` string foreign key to `User.id` with `onDelete: SetNull`; required `installedAt` datetime defaulting to now; required `createdAt` datetime defaulting to now; required `updatedAt` datetime. The schema MUST index `plugin_installs` on `installedById`. The schema MUST include a `ProjectPluginDisable` model mapped to `project_plugin_disables` with: required `id` string primary key defaulting to cuid; required `projectId` string foreign key to `Project.id` with `onDelete: Cascade`; required `pluginId` string of 1 to 64 characters; optional `disabledById` string foreign key to `User.id` with `onDelete: SetNull`; required `createdAt` datetime defaulting to now; required `updatedAt` datetime. The schema MUST enforce uniqueness of `(projectId, pluginId)` and MUST index `project_plugin_disables` on `projectId` and on `pluginId`. The schema MUST include a `PluginMigration` model mapped to `plugin_migrations` with: required `id` string primary key defaulting to cuid; required `pluginId` string of 1 to 64 characters; required `filename` string of 1 to 120 characters; required `checksum` string of 1 to 128 characters; required `appliedAt` datetime defaulting to now. The schema MUST enforce uniqueness of `(pluginId, filename)` and MUST index `plugin_migrations` on `pluginId`. `PluginMigration` MUST NOT foreign-key to `PluginInstall`. The schema MUST NOT add a Prisma plugin enum, an enabled-true table, a plugin binary column, or plugin-owned domain tables. These models MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT backfill any of those tables; existing databases MUST have zero install, disable, and plugin-migration rows after the host migration. Local and development environments MUST apply the host schema by hard-resetting the database.

#### Scenario: Empty catalog state after host migration
- **WHEN** the host create-only migration is applied to a database that had no plugin tables
- **THEN** `plugin_installs`, `project_plugin_disables`, and `plugin_migrations` exist and contain no rows

#### Scenario: Disable uniqueness
- **WHEN** a project already has a disable row for plugin id `poll`
- **THEN** a second disable row for that pair is rejected by the unique constraint

#### Scenario: Project delete cascades disables
- **WHEN** a project is deleted
- **THEN** its `project_plugin_disables` rows are removed and `plugin_installs` is unchanged

### Requirement: Message rows carry an optional plugin pointer
The Prisma `Message` model MUST gain optional `pluginId` string (at most 64 characters) and optional `pluginRef` string (at most 64 characters). Both MUST be null together or both MUST be non-null together. A null pair MUST mean the message is a host markdown message. A non-null pair MUST identify the contributing plugin and that plugin's record id. The schema MUST index `messages` on `pluginId`. Existing `Message` fields, uniqueness, indexes, and cascades MUST remain. The columns MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT backfill `pluginId` or `pluginRef`; existing messages MUST remain null on both. The host Prisma schema MUST NOT declare models for tables inside `plugin_*` PostgreSQL schemas.

#### Scenario: Ordinary message stays null
- **WHEN** a member posts a chat body with no plugin
- **THEN** that message's `pluginId` and `pluginRef` are null

#### Scenario: Existing rows are not backfilled
- **WHEN** the host migration runs against messages that already exist
- **THEN** those rows keep null `pluginId` and null `pluginRef`

### Requirement: Catalog is the first-party plugin manifests
The system MUST expose `GET /plugins` only to an authenticated caller whose platform role is `ADMIN`. The response MUST list every first-party plugin manifest shipped with the application (this change: plugin id `poll`). Each item MUST include `pluginId`, `name`, `version`, `installed` boolean, and `installedAt` as an ISO datetime or null. `installed` MUST be true only when a `PluginInstall` row exists for that id. A manifest that has no install row MUST show `installed` false and `installedAt` null. An id that is installed in the database but absent from the shipped manifests MUST be omitted. A caller whose role is `USER` MUST be rejected with `403` and `AUTH_INSUFFICIENT_ROLE`. A request without a valid session MUST be rejected with `401`. The catalog MUST NOT download a package, zip, or remote index.

#### Scenario: Admin sees poll uninstalled
- **WHEN** an admin lists plugins and no `PluginInstall` row exists
- **THEN** the list includes `poll` with `installed` false and `installedAt` null

#### Scenario: Regular user is forbidden
- **WHEN** an authenticated `USER` requests `GET /plugins`
- **THEN** the system responds with `403` and `AUTH_INSUFFICIENT_ROLE`

### Requirement: Platform admin installs a catalog plugin
An authenticated platform `ADMIN` MUST be able to install a catalog id through `POST /plugins/:pluginId/install` with an empty body. The id MUST match a shipped manifest. A successful install MUST upsert a `PluginInstall` row for that id, MUST set `installedById` to the caller when the user still exists, MUST apply every not-yet-applied SQL file shipped by that plugin in filename order, MUST record each applied file in `plugin_migrations` with its checksum, MUST create the PostgreSQL schema `plugin_<pluginId>` if it does not exist, MUST NOT drop or alter `public` host tables except the install and migration rows, and MUST return the catalog item with `installed` true. Applying SQL MUST run in one database transaction per file; a failed file MUST leave later files unapplied, MUST NOT leave a `PluginMigration` row for that file, and MUST respond with `500` and `INTERNAL_ERROR`. A second install of an already installed id MUST be rejected with `409` and `PLUGIN_ALREADY_INSTALLED` and MUST NOT re-run SQL. An id absent from the catalog MUST produce `404` and `PLUGIN_NOT_FOUND`. A `USER` MUST be rejected with `403` and `AUTH_INSUFFICIENT_ROLE`. A request without a valid session MUST be rejected with `401`. `PLUGIN_NOT_FOUND`, `PLUGIN_ALREADY_INSTALLED`, `PLUGIN_NOT_INSTALLED`, and `PLUGIN_INACTIVE` MUST be stable error codes (`404`, `409`, `409`, `409`).

#### Scenario: First install of poll
- **WHEN** an admin installs `poll` and no install row exists
- **THEN** `plugin_installs` has `poll`, schema `plugin_poll` exists, and `plugin_migrations` has each poll SQL filename

#### Scenario: Install is idempotent-fail
- **WHEN** an admin installs `poll` and it is already installed
- **THEN** the system responds with `409` and `PLUGIN_ALREADY_INSTALLED` and SQL is not applied again

#### Scenario: Unknown id
- **WHEN** an admin installs `github`
- **THEN** the system responds with `404` and `PLUGIN_NOT_FOUND` and no schema is created

### Requirement: Platform admin uninstalls without dropping plugin data
An authenticated platform `ADMIN` MUST be able to uninstall through `DELETE /plugins/:pluginId/install`. A successful uninstall MUST delete the `PluginInstall` row, MUST respond with `204`, MUST NOT drop the PostgreSQL schema `plugin_<pluginId>`, MUST NOT delete `plugin_migrations` rows, and MUST NOT delete `project_plugin_disables` rows for that id. Slots for that plugin MUST stop for every project. A missing install MUST produce `409` and `PLUGIN_NOT_INSTALLED`. An id absent from the catalog MUST produce `404` and `PLUGIN_NOT_FOUND`. A `USER` MUST be rejected with `403` and `AUTH_INSUFFICIENT_ROLE`.

#### Scenario: Uninstall keeps schema
- **WHEN** an admin uninstalls `poll` after a successful install
- **THEN** the response is `204`, no `PluginInstall` row remains, and schema `plugin_poll` still exists

#### Scenario: Uninstall when not installed
- **WHEN** an admin uninstalls `poll` with no install row
- **THEN** the system responds with `409` and `PLUGIN_NOT_INSTALLED`

### Requirement: Installed plugins are on by default per project
A plugin MUST be active for a project when a `PluginInstall` row exists for that id AND no `ProjectPluginDisable` row exists for that `(projectId, pluginId)`. Absence of a disable row MUST mean enabled. Creating a project MUST NOT insert disable or install rows. Members of a project whose plugin is active MUST see that plugin's slots in rooms of that project. Members of a project whose plugin is disabled MUST NOT see those slots.

#### Scenario: New project is on
- **WHEN** `poll` is installed and a user creates a new project
- **THEN** poll slots are active on that project and `project_plugin_disables` has no row for it

#### Scenario: Disable hides slots
- **WHEN** a project admin disables `poll` on project A and leaves project B untouched
- **THEN** poll slots are absent in A's chat rooms and present in B's chat rooms

### Requirement: Project admin enables or disables an installed plugin
A caller whose membership role is `ADMIN` MUST be able to read `GET /projects/:slug/plugins` and write `PATCH /projects/:slug/plugins/:pluginId` with body `{ enabled }` where `enabled` is a boolean. The list MUST include every installed catalog plugin with `pluginId` and `enabled`. `enabled` false MUST mean a disable row exists. `enabled` true MUST delete the disable row when present and MUST NOT insert an enabled-true row. `enabled` false MUST upsert the disable row with `disabledById` the caller. A plugin that is not installed MUST produce `409` and `PLUGIN_NOT_INSTALLED` on write and MUST be omitted from the list. An id absent from the catalog MUST produce `404` and `PLUGIN_NOT_FOUND` on write. A membership `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`. A body that omits `enabled` or includes another field MUST be rejected with `422` and `VALIDATION_FAILED`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Admin disables poll
- **WHEN** a membership admin sends `{ "enabled": false }` for `poll` on a project where it is installed
- **THEN** a disable row exists and a later list item has `enabled` false

#### Scenario: Admin enables poll
- **WHEN** that admin later sends `{ "enabled": true }`
- **THEN** the disable row is gone and the list item has `enabled` true

#### Scenario: Member cannot toggle
- **WHEN** a membership `MEMBER` patches a project plugin
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE`

### Requirement: Host slots ignore plugin identity in views
The panel MUST render plugin `composer-actions` and `message-type` contributions through a host slot that keys on the slot name and the active plugin id list. Room, composer, and stream views MUST NOT import a plugin package by name. A plugin MUST register only slot names from the closed set `composer-actions` and `message-type` in this change. The host MUST NOT invoke slash commands, mention providers, webhooks, directory nodes, extra routes, or bots. Plugin HTTP MUST live under `/plugins/:pluginId/` except the poll room routes defined by `poll-plugin`.

#### Scenario: Room view has no plugin import
- **WHEN** the panel room screen is built
- **THEN** it does not import a poll or other plugin module by package name

### Requirement: Platform admin opens the plugins catalog screen
The panel MUST show a plugins navigation entry and a plugins list screen only when the signed-in role is `ADMIN`. That entry MUST sit in the account menu admin group beside Users. The screen MUST list catalog items with an Install control when not installed and an Uninstall control when installed. A signed-in `USER` MUST NOT see that entry and MUST NOT be left on `/plugins`. Success MUST use the existing write-success toast pattern; failures MUST show the translated error code in the page flow.

#### Scenario: Admin reaches plugins
- **WHEN** a signed-in admin opens the account menu
- **THEN** the admin group includes a control that navigates to the plugins catalog

#### Scenario: User does not see plugins
- **WHEN** a signed-in `USER` opens the account menu
- **THEN** the plugins entry is absent
