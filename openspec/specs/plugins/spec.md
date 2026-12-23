# plugins Specification

## Purpose

Defines how first-party server plugins are described by an on-disk manifest, loaded in the same API process, have their enable state persisted in the database, and are served through the session-guarded HTTP gate.

## Requirements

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

### Requirement: Migration is create-only with no data SQL
The database change MUST be produced only by Prisma create-only migration for `PluginInstall`. The generated SQL MUST NOT be hand-edited. The migration MUST NOT insert, update, or delete rows.

#### Scenario: Empty table after migrate
- **WHEN** the migration is applied on an empty database
- **THEN** `plugin_installs` exists and has zero rows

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

### Requirement: Manifest engines declare one abinest range
`plugin.json` `engines` MUST be a strict object in exactly one of two forms: `{ abinest }`, or the deprecated `{ core, sdk }`. Each value MUST be a valid semver range string. Any other combination of these keys, an unknown key, a missing `engines`, or a value that is not a string, is empty, or is not a valid semver range MUST fail parse. A parse failure MUST be handled like any other invalid manifest. Only the launch and bundler checks decide whether a valid range is accepted.

#### Scenario: New form accepted
- **WHEN** `engines` is `{ "abinest": ">=0.3.0" }`
- **THEN** the host accepts the manifest

#### Scenario: Deprecated form accepted
- **WHEN** `engines` is `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** the host accepts the manifest

#### Scenario: Caret and compound ranges accepted
- **WHEN** `engines` is `{ "abinest": "^0.3.0" }` or `{ "abinest": ">=0.2.0 <1.0.0" }`
- **THEN** the host accepts the manifest

#### Scenario: Wildcard range accepted
- **WHEN** `engines` is `{ "abinest": "*" }`
- **THEN** the host accepts the manifest

#### Scenario: Invalid range rejected
- **WHEN** `engines.abinest` or `engines.core` is `"not a range"` or `""` or `1`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Both forms rejected
- **WHEN** `engines` is `{ "abinest": ">=0.3.0", "core": ">=0.3.0", "sdk": ">=0.3.0" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Mixed keys rejected
- **WHEN** `engines` is `{ "abinest": ">=0.3.0", "sdk": ">=0.3.0" }` or `{ "abinest": ">=0.3.0", "core": ">=0.3.0" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Missing key rejected
- **WHEN** `engines` is `{ "core": "^0.2.0" }`, `{ "sdk": "^0.2.0" }` or `{}`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Unknown engines key rejected
- **WHEN** `engines` is `{ "abinest": ">=0.3.0", "node": ">=22" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Out-of-range declaration does not block start
- **WHEN** `engines.abinest` is `"^99.0.0"` and the rest of the manifest is valid
- **THEN** manifest parsing does not reject it: the plugin is discovered and its install row is upserted, and only the host launch check keeps it from starting

#### Scenario: Wildcard is discovered but not started
- **WHEN** the host's abinest version is `0.3.0` and `engines` is `{ "abinest": "*" }`
- **THEN** the plugin is discovered and its install row is upserted, and the host launch check rejects it as below the minimum supported version

### Requirement: Manifest engines range
The manifest's engines range MUST be `engines.abinest`, or `engines.core` in the deprecated form. In the deprecated form, `engines.sdk` MUST NOT take part in any version check by the host, the registry catalog or the bundler commands. The host's abinest version MUST be the version of its `@abinest/api` package. The host MUST NOT read the `@abinest/plugin-sdk-server` version.

#### Scenario: New form
- **WHEN** `engines` is `{ "abinest": ">=0.3.0" }`
- **THEN** the manifest's engines range is `>=0.3.0`, declared by `engines.abinest`

#### Scenario: Deprecated form
- **WHEN** `engines` is `{ "core": "^0.2.0", "sdk": ">=99.0.0" }`
- **THEN** the manifest's engines range is `^0.2.0`, declared by `engines.core`, and `>=99.0.0` is not compared with any version

### Requirement: Engines range lower bound and minimum supported version
The lower bound of an engines range MUST be the lowest version the range matches, compared by its `major.minor.patch` part. The minimum supported version MUST be `0.2.0`. A range MUST be accepted against a version exactly when its lower bound is at or above the minimum supported version and at or below that version's `major.minor.patch` part. The upper bound of a range MUST NOT affect acceptance. A range that matches no version MUST be rejected as below the minimum supported version.

#### Scenario: Caret range accepted on a later minor
- **WHEN** the range is `^0.2.0` and the version is `0.3.0`
- **THEN** the range is accepted

#### Scenario: Lower bound equal to the version
- **WHEN** the range is `>=0.3.0` and the version is `0.3.0`
- **THEN** the range is accepted

#### Scenario: Lower bound below the minimum supported version
- **WHEN** the range is `^0.1.0`, `*`, `<1.0.0` or `>=0.1.0`
- **THEN** the range is rejected as below the minimum supported version for every version

#### Scenario: Lower bound newer than the version
- **WHEN** the range is `>=0.4.0` and the version is `0.3.0`
- **THEN** the range is rejected as newer than the version

#### Scenario: Range that matches no version
- **WHEN** the range is `>1.0.0 <0.5.0`
- **THEN** the range is rejected as below the minimum supported version

#### Scenario: Alternatives use the lowest one
- **WHEN** the range is `^0.2.0 || ^1.0.0` and the version is `0.3.0`
- **THEN** the range is accepted, and `^0.1.0 || ^0.2.0` is rejected as below the minimum supported version

#### Scenario: Prerelease parts are ignored
- **WHEN** the range is `>=0.3.0-beta.1` and the version is `0.3.0-rc.2`
- **THEN** the range is accepted, because both are compared as `0.3.0`

### Requirement: Folder name matches manifest id
The plugin directory name under `PLUGINS_DIR` MUST equal `plugin.json` `id`. A mismatch MUST skip that plugin, MUST NOT upsert `plugin_installs` for it, and MUST NOT take down the API.

#### Scenario: Mismatch is skipped
- **WHEN** folder `hello` contains `plugin.json` with `id` `other`
- **THEN** no `plugin_installs` row for `other` or `hello` is written from that folder and the API stays up

### Requirement: Entry and definePlugin export
The loadable entry MUST be `dist/index.js` relative to the plugin root. Its default export MUST be a `definePlugin` object whose `start` function is required and whose `stop` function is optional. No other definePlugin keys MUST be accepted. The entry MUST be loaded inside the plugin's worker.

#### Scenario: Hello default export
- **WHEN** the plugin's worker loads `/plugins/hello/dist/index.js`
- **THEN** the default export has `start` and may omit `stop`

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

### Requirement: Boot starts enabled plugins
After upsert, the host MUST start a worker and call `start` for each install whose `enabled` is true, whose manifest `engines` are satisfied by the host, and whose `dist/index.js` exists. Unsatisfied engines, a missing entry, invalid export, thrown `start`, or `start` exceeding `PLUGIN_START_TIMEOUT_MS` MUST leave the API up, MUST leave `enabled` unchanged, MUST terminate that worker if one was started, and MUST NOT serve routes for that plugin.

#### Scenario: Enabled plugin starts
- **WHEN** boot finds `hello` enabled with satisfied engines and a valid `dist/index.js`
- **THEN** that plugin's `start` runs once in a new worker of this process

#### Scenario: Failed start does not crash the API
- **WHEN** `hello` is enabled and `start` throws
- **THEN** the API still listens and `GET /api/v1/ext/hello/ping` is not served by that plugin

#### Scenario: Start times out
- **WHEN** `hello` `start` does not settle within `PLUGIN_START_TIMEOUT_MS`
- **THEN** its worker is terminated, `running` is false, and the API stays up

#### Scenario: Incompatible plugin is not started at boot
- **WHEN** boot finds `hello` enabled with `engines.core` `"^99.0.0"` on a host whose core version is `0.1.0`
- **THEN** no worker is started for `hello`, its install row exists with `enabled` unchanged, the admin list shows `running` false, and the API stays up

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

### Requirement: Plugin patch rejects unknown and unauthorized callers
A PATCH to `/api/v1/plugins/:pluginId` with no matching `plugin_installs` row MUST return `404` and `PLUGIN_NOT_FOUND` and MUST NOT insert a row. An authenticated `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`.

#### Scenario: Unknown id
- **WHEN** an admin PATCHes a `pluginId` with no `plugin_installs` row
- **THEN** the system responds with `404` and `PLUGIN_NOT_FOUND` and does not insert a row

#### Scenario: User forbidden
- **WHEN** an authenticated `USER` PATCHes a plugin
- **THEN** the system responds with `403` and `AUTH_INSUFFICIENT_ROLE` and `enabled` does not change

### Requirement: HTTP gateway prefix
Plugin HTTP handlers MUST be reachable only under `/api/v1/ext/:pluginId` plus the registered path. The host MUST apply the global `/api` prefix, URI version `1`, CSRF rules, and the global exception filter. Plugins MUST NOT mount paths outside that prefix.

#### Scenario: Hello ping path
- **WHEN** hello registers `GET /ping` with session auth
- **THEN** the handler is invoked for `GET /api/v1/ext/hello/ping` and not for `GET /api/v1/ping`

### Requirement: Session route exposes AuthUser
A route registered with `auth` `session` (the default) MUST reject a missing session with `401` before `handle`. On success `ReqCtx.auth.user` MUST be the session `AuthUser` (`userId`, `email`, `role`) and MUST NOT be null.

#### Scenario: Caller identity
- **WHEN** a signed-in user GETs `/api/v1/ext/hello/ping`
- **THEN** the handler sees `req.auth.user.userId` equal to that user's id and the response is `200` with `{ "userId": "<that id>" }`

#### Scenario: Anonymous session route
- **WHEN** `GET /api/v1/ext/hello/ping` has no valid session
- **THEN** the system responds with `401` and hello `handle` does not run

### Requirement: Public routes are GET only
A route MAY set `auth` `public` only when `method` is `GET`. Public GET MUST run `handle` with `req.auth.user` null and MUST NOT require a session. Registering `public` on POST, PUT, PATCH, or DELETE MUST fail `start` for that plugin.

#### Scenario: Public GET allowed
- **WHEN** a plugin registers `GET /health` with `auth` `public`
- **THEN** an unauthenticated GET `/api/v1/ext/<id>/health` runs `handle` with `user` null

### Requirement: Static unique plugin paths
A registered `path` MUST start with `/`, MUST NOT be `/`, MUST NOT contain `..`, MUST NOT include `/api`, `/v1`, `/ext`, or the plugin id as a prefix segment, MUST NOT end with `/`, and MUST NOT contain `:param` segments. Duplicate `method`+`path` in one plugin MUST fail `start`. Two plugins MAY register the same relative path. Registering without a plugin id MUST fail. The HTTP gateway MUST NOT bind `/api/v1/ext/:pluginId` with no remaining path.

#### Scenario: Duplicate path fails start
- **WHEN** hello registers `GET /ping` twice during `start`
- **THEN** hello does not stay running and the second registration is not served

### Requirement: Handler JSON response
A successful `handle` return value MUST be sent as `200` JSON. `null` or `undefined` MUST be sent as `{}`. A plugin HTTP error MUST follow the plugin HTTP error rule. Any other uncaught throw, or a rejection from the worker, MUST become `500` `problem+json` without leaking the throw message in `detail`. A call that times out MUST follow the route-timeout rule instead.

#### Scenario: Empty body
- **WHEN** `handle` returns `undefined`
- **THEN** the client receives `200` and a JSON object `{}`

#### Scenario: Throw does not leak
- **WHEN** a route `handle` throws `Error("secret")`
- **THEN** the client receives `500` `problem+json` whose `detail` does not contain `secret`

### Requirement: Stop clears routes
When the host stops a plugin it MUST call optional `stop` in the worker, MUST remove that plugin's registered routes and commands, MUST ignore a thrown `stop` after logging so the API stays up, and MUST terminate the worker afterwards. A `stop` that does not settle within `PLUGIN_STOP_TIMEOUT_MS` MUST be logged and the worker terminated anyway.

#### Scenario: Stop then ping
- **WHEN** hello is stopped after registering `GET /ping`
- **THEN** `GET /api/v1/ext/hello/ping` is not handled by hello and its worker no longer exists

#### Scenario: Stop hangs
- **WHEN** a plugin `stop` never settles
- **THEN** after `PLUGIN_STOP_TIMEOUT_MS` the worker is terminated and the host reports the plugin not running

### Requirement: UserRole includes BOT
The Prisma `UserRole` enum MUST include `USER`, `ADMIN`, and `BOT`. `User.role` MUST keep default `USER`. Existing rows MUST NOT be updated to `BOT`. Shared HTTP contracts MUST keep caller and admin-updatable roles as `USER` and `ADMIN` only.

#### Scenario: Enum values
- **WHEN** the schema is applied
- **THEN** `UserRole` accepts `USER`, `ADMIN`, and `BOT` and existing users remain `USER` or `ADMIN`

### Requirement: Persona schema migration is create-only with no data SQL
The database change for `UserRole.BOT` and `PluginInstall.personaUserId` MUST be produced only by the API Prisma create-only migration script. The generated SQL MUST NOT be hand-edited. The migration MUST NOT insert, update, or delete rows.

#### Scenario: Empty persona column after migrate
- **WHEN** the migration is applied on a database that already has `plugin_installs` rows
- **THEN** those rows have null `personaUserId` and no user row is inserted by the migration

### Requirement: Install initializes a persona user when the manifest asks
When a valid manifest with `persona` is upserted, that install's `personaUserId` is null, and the plugin is about to be started because its install is enabled and its engines are satisfied, the host MUST create one `User` with role `BOT` in the same Prisma transaction as setting `personaUserId`. The user MUST use manifest `name`, lowercase email `{pluginId}@bot.example.com`, `emailVerified` true, and an unusable password hash that MUST NOT be logged.

#### Scenario: First hello persona
- **WHEN** boot upserts hello with `persona.name` `Hello` and the install has null `personaUserId`
- **THEN** one `BOT` user exists with email `hello@bot.example.com` and name `Hello`, and the install's `personaUserId` is that user

#### Scenario: Manifest without persona
- **WHEN** a valid plugin has no `persona` field
- **THEN** no user is created for that plugin and `personaUserId` stays null

#### Scenario: Incompatible plugin gets no persona
- **WHEN** boot upserts hello with `persona.name` `Hello`, a null `personaUserId`, and `engines.core` that the host version does not satisfy
- **THEN** no user is created for hello and `personaUserId` stays null

### Requirement: Persona user is reused and kept
A later upsert of a plugin that already has `personaUserId` MUST reuse that user. When the plugin is about to be started, the host MUST update only that user's `name` from the current manifest. An incompatible plugin MUST NOT change the persona user. Disable MUST NOT delete the user. A failed persona create MUST skip `start` for that plugin and MUST leave the API up.

#### Scenario: Reconcile reuses persona
- **WHEN** hello already has a persona user and boot upserts hello again with `persona.name` `Hello Bot`
- **THEN** no second user is created, `personaUserId` is unchanged, and that user's name is `Hello Bot`

#### Scenario: Disable keeps persona
- **WHEN** an admin disables hello whose persona user has authored messages
- **THEN** that user row still exists and those messages keep that `authorId`

#### Scenario: Failed persona create skips start
- **WHEN** hello has `persona` and creating the BOT user throws
- **THEN** hello is not running and the API stays up

#### Scenario: Incompatible plugin keeps the persona name
- **WHEN** hello has a persona user named `Hello`, its manifest now has `persona.name` `Hello Bot`, and its engines are not satisfied
- **THEN** the persona user's name stays `Hello` and hello is not running

### Requirement: Plugin registers slash commands at start
A running plugin MUST register slash commands only during `start` through AppCtx. Each command MUST have a `name` matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` of 1 to 64 characters and a `handle` function. A command MAY have a `description`. When present, it MUST be a string of 1 to 200 characters after trimming, and any other value MUST fail that `start`. Duplicate `name` across running plugins MUST fail that `start`, MUST leave that plugin not running, and MUST NOT keep that plugin's routes or commands. `stop` MUST drop that plugin's commands. A command is invoked only through a leading `<command:name>` token under the `message-commands` capability.

#### Scenario: Hello registers hello
- **WHEN** hello `start` registers command name `hello`
- **THEN** a later body starting with `<command:hello>` in a chat room is owned by hello

#### Scenario: Description reaches candidates
- **WHEN** hello `start` registers command `hello` with description `Say hello`
- **THEN** command candidates for a chat room list `hello` with description `Say hello`

#### Scenario: Blank description fails start
- **WHEN** a plugin registers a command with description `"  "`
- **THEN** that plugin is not running and none of its commands are registered

#### Scenario: Duplicate command fails start
- **WHEN** a second enabled plugin registers command name `hello` while hello is running
- **THEN** that second plugin is not running and hello still owns `hello`

#### Scenario: Stop clears commands
- **WHEN** hello is disabled after registering `hello`
- **THEN** a body starting with `<command:hello>` is not dispatched to hello

### Requirement: Plugin can send a chat body as its persona
A running plugin whose install has a persona user MUST send through AppCtx a `roomId` and a trimmed `body` of 1 to 4000 characters with no `title` or `fileIds`. The host MUST persist that message as the persona author in a non-archived `CHAT` or `GROUP` room without membership, using the same post-commit realtime path as a member post.

#### Scenario: Hello sends in chat
- **WHEN** running hello with a persona sends body `selam` to a non-archived `CHAT` room
- **THEN** one message exists in that room whose author is the hello persona and subscribers receive `message.created`

### Requirement: Plugin send rejects disallowed rooms and missing persona
A plugin send MUST NOT persist when `personaUserId` is null, when the room is archived, or when the room kind is not `CHAT` or `GROUP`.

#### Scenario: Send without persona fails
- **WHEN** a running plugin with null `personaUserId` sends a body
- **THEN** no message is persisted

#### Scenario: Private room is rejected
- **WHEN** a plugin sends a body to a `PRIVATE` room
- **THEN** no message is persisted

### Requirement: Plugin tables use a dedicated Postgres schema
A plugin that persists data MUST store tables only in Postgres schema `p_` plus its `pluginId` with each `-` replaced by `_` (hello → `p_hello`). That schema MUST NOT be `public`. The host API Prisma schema MUST NOT declare those models. No backfill and no rename of previously used `plugin_<id>` schemas MUST run.

#### Scenario: Hello schema name
- **WHEN** hello persists a call
- **THEN** the row lives in Postgres schema `p_hello` and not in `public`

#### Scenario: Hyphenated id
- **WHEN** a plugin with id `my-bot` persists data
- **THEN** its tables live in Postgres schema `p_my_bot`

#### Scenario: Host schema unchanged
- **WHEN** hello's tables exist in the database
- **THEN** the API Prisma schema still has no `HelloCall` model and `plugin_installs` columns are unchanged

### Requirement: Plugin schema is created then migrated before start
Before calling `start` for an enabled plugin whose manifest `storage` is true, the host MUST create Postgres schema `p_<id>` if missing. On boot and on enable it MUST pass `db.migrate` true; on a reload it MUST pass `db.migrate` false. The plugin MUST apply its pending Prisma migrations in `start` (SDK `runPrismaMigration`) before serving routes whenever `db.migrate` is true. The plugin's `_prisma_migrations` table MUST live in that schema. The host MUST NOT spawn `migrate deploy`. When `storage` is omitted or false the host MUST NOT create a schema, MUST pass `db.migrate` false, and MUST still `start`.

#### Scenario: First hello start creates schema and table
- **WHEN** hello is enabled with `storage` true and `p_hello` does not exist
- **THEN** `p_hello` exists, hello `start` runs with `db.migrate` true, and `hello_calls` exists before hello serves routes

#### Scenario: Storage false skips schema
- **WHEN** an enabled plugin has `dist/index.js` and `storage` false or omitted
- **THEN** the host does not create a plugin schema for it and `start` still runs

#### Scenario: Reload keeps the schema and skips migrations
- **WHEN** hello (`storage` true) is reloaded
- **THEN** `p_hello` still exists and `start` runs with `db.migrate` false

#### Scenario: Legacy schema is ignored
- **WHEN** hello is enabled and a legacy `plugin_hello` schema exists with rows
- **THEN** the host creates `p_hello` and migrates it from scratch, and leaves `plugin_hello` unchanged

### Requirement: Failed plugin migrate skips start
If creating the plugin schema throws, the host MUST NOT call `start`. If applying migrations throws from plugin `start`, the host MUST treat that as a failed `start`. In both cases the host MUST leave `enabled` unchanged, MUST leave the API up, and MUST NOT serve that plugin's routes.

#### Scenario: Bad migration leaves API up
- **WHEN** hello is enabled and applying `p_hello` migrations throws
- **THEN** the API still listens and `GET /api/v1/ext/hello/ping` is not served by hello

### Requirement: Host does not recycle plugins on dist change
With watching off, the host MUST NOT watch plugin files and MUST NOT stop then start a plugin because `dist/index.js` changed; a replaced dist MUST take effect only after the API process starts again. With watching on, a changed `dist/index.js` or `plugin.json` MUST reload that plugin as specified by "Changed plugin build reloads that plugin".

#### Scenario: Same process keeps old handles
- **WHEN** watching is off, hello is running, and its `dist/index.js` is replaced without restarting the API process
- **THEN** a session GET to `/api/v1/ext/hello/ping` still uses the handle from the previous `start`

#### Scenario: Watching on replaces handles
- **WHEN** watching is on, hello is running, and its `dist/index.js` is replaced
- **THEN** after the reload a session GET to `/api/v1/ext/hello/ping` uses the handle from the new `start`

### Requirement: API scripts do not watch plugin files
The API `dev`, `start:debug`, `start`, and `start:prod` scripts MUST NOT restart the API process for changes in `PLUGINS_DIR` or first-party plugin source. The root `pnpm dev` MUST run only the API and the panel and MUST NOT run plugin bundler watchers; a developer who wants source changes rebuilt runs the plugin's own `dev` script. Production and test starts MUST NOT watch plugin files by default.

#### Scenario: Development start does not watch hello source
- **WHEN** the API `dev` script is running and hello `src` changes
- **THEN** the API process keeps running without restarting for that change

#### Scenario: Root dev does not build plugins
- **WHEN** the root `pnpm dev` is running and hello `src` changes
- **THEN** `plugins/hello/dist/index.js` is not rewritten unless hello's own `dev` script is running

#### Scenario: Production does not watch plugin source
- **WHEN** the API is in production with `PLUGINS_WATCH` unset and hello `dist/index.js` changes
- **THEN** the API process keeps running and hello keeps its previous handles

### Requirement: Abinest watch only rebuilds dist
The plugin bundler command `abinest watch` MUST bundle `src/index.ts` to ESM `dist/index.js` using the same rules as `build` and MUST rebuild that file when the plugin source changes. When the manifest sets `ui` true it MUST also rebuild the panel entry under the panel entry build rules when panel source changes. It MUST NOT signal the API host or write files outside that plugin root.

#### Scenario: Source save emits dist
- **WHEN** `abinest watch` is running in a valid plugin root and `src/index.ts` changes
- **THEN** `dist/index.js` is rewritten and the process stays in watch mode

#### Scenario: Panel source save emits ui
- **WHEN** `abinest watch` is running in a plugin root whose manifest sets `ui` true and a `.vue` file imported by `src/ui.ts` changes
- **THEN** `dist/ui.js` is rewritten and the process stays in watch mode

#### Scenario: Watch does not notify the host
- **WHEN** `abinest watch` rebuilds `dist/index.js` or `dist/ui.js`
- **THEN** it does not write files outside that plugin root

### Requirement: Disable keeps plugin schema and rows
Disabling a plugin MUST NOT drop its Postgres schema or tables and MUST NOT delete its rows.

#### Scenario: Disable keeps hello_calls
- **WHEN** an admin disables hello after at least one `HelloCall` row exists
- **THEN** schema `p_hello` and those rows still exist

### Requirement: Start context exposes scoped db url and schema
The object passed to plugin `start` MUST include `db.schema` equal to that plugin's Postgres schema name, `db.url` as a PostgreSQL connection string whose schema is that name, `db.migrate` as a boolean, and `root` as that plugin's directory. The host MUST NOT document `process.env.DATABASE_URL` as the plugin database API.

#### Scenario: Hello start sees p_hello
- **WHEN** hello `start` runs after a successful migrate
- **THEN** `db.schema` is `p_hello`, `db.url` targets schema `p_hello`, and `db.migrate` is true on that cold start

### Requirement: HelloCall row shape
The hello plugin Prisma model `HelloCall` MUST map to `p_hello.hello_calls` with required `id` string PK defaulting to cuid, required `roomId` string, required `messageId` string, required `userId` string, required `args` string defaulting to empty, and required `createdAt` datetime defaulting to now. It MUST index `roomId` and `createdAt`. It MUST NOT declare Prisma relations or foreign keys to host models. No `updatedAt`. No backfill.

#### Scenario: Fresh hello schema
- **WHEN** hello migrations are applied to a database that had no `p_hello`
- **THEN** `p_hello.hello_calls` has exactly those columns and indexes and contains no rows

#### Scenario: No host foreign keys
- **WHEN** a `HelloCall` row exists
- **THEN** it has no FK to `users`, `rooms`, or `messages`

### Requirement: Hello plugin migration is create-only with no data SQL
Hello's database change MUST be produced only by that plugin's Prisma create-only migration. The generated SQL MUST NOT be hand-edited. The migration MUST NOT insert, update, or delete rows.

#### Scenario: Empty hello_calls after migrate
- **WHEN** hello migrations are applied on an empty `p_hello`
- **THEN** `hello_calls` exists and has zero rows

### Requirement: Hello command persists a call
When command `hello` handles a slash invocation, hello MUST insert one `HelloCall` with that command's `roomId`, `messageId`, `userId`, and `args` (empty string when the remainder is empty) before sending the persona body. A persist failure MUST NOT persist the persona message.

#### Scenario: Slash hello writes a row
- **WHEN** a project member posts `<command:hello>` in a `CHAT` room while hello is running
- **THEN** one `hello_calls` row exists with that room id, that member message id, that member user id, and empty `args`

#### Scenario: Args are stored
- **WHEN** a project member posts `<command:hello> there` in a `CHAT` room while hello is running
- **THEN** the new `HelloCall.args` is `there`

### Requirement: Hello lists persisted calls
Hello MUST register session `GET /calls`. A signed-in caller MUST receive `200` JSON `{ data }` where `data` is at most 50 `HelloCall` objects newest `createdAt` first, each with `id`, `roomId`, `messageId`, `userId`, `args`, and `createdAt`. When the query has a `roomId` string of 1 to 64 characters, `data` MUST include only calls with that `roomId`. Any other `roomId` value MUST be treated as an uncaught handler throw. A missing session MUST receive `401` and the handler MUST NOT run.

#### Scenario: Caller reads calls
- **WHEN** a signed-in user GETs `/api/v1/ext/hello/calls` after one hello command
- **THEN** `data` has one object whose `messageId` is that command message id

#### Scenario: Caller filters by room
- **WHEN** hello was invoked once in room A and once in room B, and a signed-in user GETs `/api/v1/ext/hello/calls?roomId=<A>`
- **THEN** `data` has exactly the room A call

#### Scenario: Invalid room filter fails
- **WHEN** a signed-in user GETs `/api/v1/ext/hello/calls?roomId=` or `/api/v1/ext/hello/calls?roomId=a&roomId=b`
- **THEN** the system responds with `500` `problem+json` and does not leak the throw message

#### Scenario: Anonymous calls rejected
- **WHEN** `GET /api/v1/ext/hello/calls` has no valid session
- **THEN** the system responds with `401` and hello does not read `hello_calls`

### Requirement: Hello proves command and send
The hello plugin MUST declare `persona.name` `Hello`, MUST set `storage` true, MUST set `ui` true, MUST call `runPrismaMigration` at the beginning of `start`, MUST keep session `GET /ping`, MUST register command `hello`, MUST persist a `HelloCall` for that invocation, MUST send a non-empty body to the command's room from that handle, MUST expose session `GET /calls`, and MUST register one `room.header.actions` component from its panel entry.

#### Scenario: Hello command replies
- **WHEN** a project member posts `<command:hello>` in a `CHAT` room while hello is running with a persona
- **THEN** the create response is that member's message and a later message in that room is authored by the hello persona

#### Scenario: Hello command is recorded
- **WHEN** a project member posts `<command:hello>` in a `CHAT` room while hello is running
- **THEN** `GET /api/v1/ext/hello/calls` with that member's session includes a row for that message

#### Scenario: Hello is listed as a panel entry
- **WHEN** hello is built and running
- **THEN** `GET /api/v1/plugins/ui` lists hello

### Requirement: Each running plugin has its own worker thread
The host MUST load and run each plugin in its own `worker_threads` worker. The plugin's `start`, `stop`, route `handle`, and command `handle` MUST execute in that worker and MUST NOT execute on the API main thread. The host MUST NOT `import()` a plugin entry on the main thread. A plugin MUST NOT share a worker with another plugin.

#### Scenario: Handler runs off the main thread
- **WHEN** hello is running and a session GET reaches `/api/v1/ext/hello/ping`
- **THEN** the hello `handle` runs in hello's worker and the API main thread only awaits its result

#### Scenario: Two plugins, two workers
- **WHEN** two enabled plugins are running
- **THEN** each has a separate worker and terminating one leaves the other running

### Requirement: Worker plugin context keeps the author-facing shape
The context passed to `start` in a worker MUST expose `pluginId`, `version`, `root`, `db`, `log`, `routes.register`, `commands.register`, `messages.send`, `embeds.create`, `realtime.registerChannel`, `realtime.publish`, `realtime.kick` and `realtime.close`. It MUST NOT expose `embeds.publish`. `log` calls MUST reach the host log with the `[plugin:<id>]` prefix. `messages.send`, `embeds.create`, `realtime.publish`, `realtime.kick` and `realtime.close` MUST resolve with the host's result or reject with the host's error. `routes.register`, `commands.register` and `realtime.registerChannel` MUST remain synchronous from the plugin's point of view.

#### Scenario: Log reaches the host
- **WHEN** a plugin calls `app.log.info("hi")` in its worker
- **THEN** the host logs `[plugin:<id>] hi` at info level

#### Scenario: Send resolves through the host
- **WHEN** a plugin awaits `app.messages.send` for an allowed room
- **THEN** the message is persisted as the persona author and the awaited value is the host's result

#### Scenario: Embed create resolves through the host
- **WHEN** a plugin awaits `app.embeds.create` for a visible non-archived `CHAT` room
- **THEN** the awaited value holds the new embed `id`

#### Scenario: Publish rejects through the host
- **WHEN** a plugin awaits `app.realtime.publish` for a channel it never registered
- **THEN** the awaited call rejects and no event is delivered

#### Scenario: No embed publish
- **WHEN** a plugin reads `app.embeds.publish`
- **THEN** it is `undefined`

### Requirement: Host warns once about a call to a deprecated context function
When a plugin calls a deprecated function of its server context, the API MUST log one warning that names the plugin and the function and carries the deprecation guidance. The warning MUST be logged at most once per plugin and function for the life of the API process. Only a call triggers it. The call MUST behave as it would without the warning. A call to a function that is not deprecated MUST NOT produce a warning.

#### Scenario: First call is logged
- **WHEN** `users.search` is deprecated with the guidance ``0.4.0 Use `users.find`.`` and plugin `hello` calls it
- **THEN** the API logs one warning that names `hello` and `users.search` and contains the guidance, and the call returns its normal result

#### Scenario: Repeated calls are logged once
- **WHEN** `hello` calls the deprecated `users.search` 100 times
- **THEN** the API log has one warning for `hello` and `users.search`

#### Scenario: Reload does not repeat the warning
- **WHEN** `hello` has been warned about `users.search`, is reloaded and calls it again
- **THEN** the API logs no further warning for `hello` and `users.search`

#### Scenario: Each plugin and function is logged separately
- **WHEN** `hello` calls two deprecated functions and `other` calls one of them
- **THEN** the API logs three warnings, one for each pair of plugin and function

#### Scenario: Registration function
- **WHEN** `commands.register` is deprecated and `hello` calls it during `start`
- **THEN** the API logs one warning and the command is registered

#### Scenario: Reading a function does not warn
- **WHEN** a plugin checks whether a deprecated function exists without calling it
- **THEN** no warning is logged

#### Scenario: Supported function does not warn
- **WHEN** a plugin calls only functions that are not deprecated
- **THEN** no deprecation warning names that plugin

### Requirement: Registrations are committed atomically after start
Routes, commands, room types and realtime channels registered during `start` MUST be collected in the worker and sent to the host only after `start` returns. The host MUST validate every collected registration with the existing path, auth, duplicate, command-name, room-type and channel rules and MUST commit them all or none. If any is invalid or conflicts, `start` MUST fail, no route, command, room type or channel of that plugin MUST be registered, and the worker MUST be terminated. A registration made outside `start` MUST fail.

#### Scenario: One bad route rejects all
- **WHEN** a plugin registers `GET /ok` and then `POST /x` with `auth` `public` during `start`
- **THEN** the plugin is not running and neither `/ok` nor `/x` is served

#### Scenario: Valid set is committed together
- **WHEN** hello `start` registers `GET /ping`, `GET /calls`, and command `hello` and returns
- **THEN** all three are served only after the plugin is running

#### Scenario: Bad room type rejects routes too
- **WHEN** a plugin registers `GET /ok` and room type `Board` during `start`
- **THEN** the plugin is not running, `/ok` is not served, and it has no room type

#### Scenario: Bad channel rejects routes too
- **WHEN** a plugin registers `GET /ok` and an unscoped channel `session` without `authorize` during `start`
- **THEN** the plugin is not running, `/ok` is not served, and it has no channel

#### Scenario: Late registration fails
- **WHEN** a handler calls `app.routes.register` after `start` has returned
- **THEN** the call throws in the worker and no route is added

#### Scenario: Late channel registration fails
- **WHEN** a handler calls `app.realtime.registerChannel` after `start` has returned
- **THEN** the call throws in the worker and no channel is added

### Requirement: Plugin failure is isolated to its worker
A worker error, out-of-memory exit, `process.exit` call, or unhandled rejection MUST NOT stop the API process. The host MUST then mark that plugin not running, remove its routes and commands, reject its pending calls, and leave `enabled` unchanged. The host MUST NOT restart the worker automatically. A later enable via PATCH, or an API process start, MAY start it again.

#### Scenario: Plugin calls process.exit
- **WHEN** a running plugin handler calls `process.exit(1)`
- **THEN** the API stays up, the plugin shows `running` false, `enabled` is unchanged, and its routes are no longer served

#### Scenario: No automatic restart
- **WHEN** a plugin worker has died
- **THEN** the host does not start a new worker until an admin PATCHes `enabled` true after false or the API process starts

### Requirement: Worker memory is limited
The host MUST start each worker with a maximum old-generation heap of `PLUGIN_WORKER_MAX_OLD_GEN_MB` megabytes (default 256). A worker that exceeds it MUST be treated as a failed worker under the plugin-failure rule.

#### Scenario: Heap limit exceeded
- **WHEN** a plugin handler allocates beyond the configured limit
- **THEN** only that plugin's worker exits and the API stays up

### Requirement: Route calls time out without killing the worker
A route `handle` that does not settle within `PLUGIN_INVOKE_TIMEOUT_MS` (default 10000) MUST make the gateway respond `504` `problem+json` with code `PLUGIN_TIMEOUT` and a safe `detail`. The host MUST NOT terminate the worker for that timeout alone. A late result MUST be discarded. `ErrorCode` in `@abinest/contracts` MUST include `PLUGIN_TIMEOUT` mapped to HTTP `504`.

#### Scenario: Slow handler
- **WHEN** a session GET runs a handler that never settles
- **THEN** the client receives `504` with code `PLUGIN_TIMEOUT` after the timeout and the plugin stays running

#### Scenario: Late result discarded
- **WHEN** a handler settles after its call timed out
- **THEN** no second response is sent and the plugin keeps serving

### Requirement: Liveness ping terminates a blocked worker
While a plugin is running, the host MUST ping its worker every `PLUGIN_PING_INTERVAL_MS` (default 5000). After `PLUGIN_PING_MAX_MISSES` (default 3) consecutive unanswered pings the host MUST terminate the worker and apply the plugin-failure rule. A worker that answers pings while a handler awaits I/O MUST NOT be terminated.

#### Scenario: Synchronous infinite loop
- **WHEN** a handler spins in a synchronous loop and pings go unanswered for the allowed misses
- **THEN** the worker is terminated, the plugin is not running, and the API stays responsive

#### Scenario: Slow I/O is not a hang
- **WHEN** a handler awaits a slow database call and the worker still answers pings
- **THEN** the worker is not terminated

### Requirement: Command handler failure is contained
A slash-command `handle` that throws, rejects, exceeds `PLUGIN_INVOKE_TIMEOUT_MS`, or runs after its worker died MUST be logged by the host and MUST NOT fail the message that triggered it, MUST NOT stop the API, and MUST NOT affect other commands.

#### Scenario: Throwing command
- **WHEN** a user sends `<command:hello>` and the handler throws
- **THEN** the user's message remains persisted, the error is logged, and the API stays up

### Requirement: Worker results must be cloneable
A route or command `handle` result MUST cross the worker boundary by structured clone. A result that cannot be cloned MUST be treated as an uncaught throw: route responses become `500` `problem+json` without leaking the message. Values such as `Date` MUST arrive as `Date` objects before JSON serialization.

#### Scenario: Function in result
- **WHEN** a route `handle` returns an object containing a function
- **THEN** the client receives `500` `problem+json` and the plugin stays running

#### Scenario: Date survives the boundary
- **WHEN** hello `GET /calls` returns rows with `createdAt` as `Date`
- **THEN** the JSON response contains each `createdAt` as an ISO-8601 string

### Requirement: Plugin worker settings are host config
The API environment MUST accept optional positive-integer `PLUGIN_START_TIMEOUT_MS` (default 30000), `PLUGIN_STOP_TIMEOUT_MS` (5000), `PLUGIN_INVOKE_TIMEOUT_MS` (10000), `PLUGIN_PING_INTERVAL_MS` (5000), `PLUGIN_PING_MAX_MISSES` (3), and `PLUGIN_WORKER_MAX_OLD_GEN_MB` (256). An invalid value MUST fail boot validation. These values MUST NOT be read from `plugin.json`.

#### Scenario: Defaults apply
- **WHEN** none of the `PLUGIN_*` variables are set
- **THEN** the host uses the default values above

#### Scenario: Invalid value rejected
- **WHEN** `PLUGIN_INVOKE_TIMEOUT_MS` is `0` or not a number
- **THEN** API boot fails env validation

### Requirement: Plugin watching is a host config
The API MUST read boolean `PLUGINS_WATCH` through its typed config. When it is unset, it MUST default to true if `NODE_ENV` is `development` and to false if `NODE_ENV` is `production` or `test`. An explicit value MUST win in every environment. When it is false, the host MUST NOT watch plugin files.

#### Scenario: Development defaults to watching
- **WHEN** the API starts with `NODE_ENV` `development` and `PLUGINS_WATCH` unset
- **THEN** the host watches plugin files

#### Scenario: Production and test default to not watching
- **WHEN** the API starts with `NODE_ENV` `production` or `test` and `PLUGINS_WATCH` unset
- **THEN** the host does not watch plugin files

#### Scenario: Explicit value wins
- **WHEN** the API starts with `NODE_ENV` `development` and `PLUGINS_WATCH` set to false
- **THEN** the host does not watch plugin files

### Requirement: Changed plugin build reloads that plugin
While watching is on, the host MUST watch each discovered plugin's `dist/index.js` and `plugin.json`. After a change, once the files have been quiet for a short debounce, the host MUST reload that plugin only: stop its worker, re-read its manifest from disk, and start a new worker from the current files. Other plugins MUST NOT be stopped or restarted.

#### Scenario: Rebuilt dist takes effect without API restart
- **WHEN** hello is running, `dist/index.js` is rewritten and the API process is not restarted
- **THEN** after the reload a session GET to a route registered by the new build is served by the new code

#### Scenario: Burst of writes causes one reload
- **WHEN** `dist/index.js` is rewritten several times within the debounce window
- **THEN** the plugin is reloaded once, from the last written files

#### Scenario: Other plugins keep running
- **WHEN** two plugins are running and only one plugin's `dist/index.js` changes
- **THEN** the other plugin's worker stays running and keeps serving its routes

#### Scenario: Manifest change is applied
- **WHEN** a running plugin's `plugin.json` `persona.name` changes
- **THEN** after the reload the persona user has the new name and `version` in the admin list is the new manifest version

### Requirement: Reloads of one plugin are serialized
At most one reload of a given plugin MUST run at a time. Changes that arrive while a reload is running MUST result in exactly one further reload after it finishes.

#### Scenario: Change during reload
- **WHEN** a reload of hello is in progress and `dist/index.js` changes again
- **THEN** the current reload completes and then one more reload runs from the latest files

### Requirement: Reload does not run plugin migrations
A reload MUST create the plugin's schema when its manifest `storage` is true and MUST pass `db.migrate` false to the new worker. A start from boot or from enabling the plugin via PATCH MUST keep passing `db.migrate` true as before.

#### Scenario: Reload passes migrate false
- **WHEN** hello (`storage` true) is reloaded
- **THEN** the new `start` receives `db.migrate` false and no migration is applied

#### Scenario: Enable still migrates
- **WHEN** hello is disabled and then enabled via PATCH
- **THEN** the new `start` receives `db.migrate` true and pending migrations are applied

### Requirement: Reload respects enabled and failure state
Reload MUST NOT start a plugin whose install row is disabled. A reload whose new worker fails to start MUST leave the plugin not running, MUST leave `enabled` unchanged, MUST keep the API up, and MUST log the failure. The next file change MUST attempt a reload again, including when the previous worker had already died.

#### Scenario: Disabled plugin is not started by a file change
- **WHEN** hello is disabled and its `dist/index.js` changes
- **THEN** hello is not started and its routes are not served

#### Scenario: Broken build then fixed build
- **WHEN** a rebuilt `dist/index.js` makes `start` throw, and a later rebuild is valid
- **THEN** after the first reload hello is not running with `enabled` still true, and after the second reload hello is running again

### Requirement: Abinest build bundles the panel entry
When the manifest sets `ui` true, `abinest build` MUST bundle `src/ui.ts` with Vue single-file component support to ESM `dist/ui.js` for the browser. It MUST emit `dist/ui.css` when the entry has styles and MUST NOT leave a stale `dist/ui.css` when it has none. A missing `src/ui.ts` MUST fail the build. When `ui` is omitted or false the build MUST NOT write `dist/ui.js` or `dist/ui.css`.

#### Scenario: UI plugin build emits the panel entry
- **WHEN** `abinest build` runs in hello with `ui` true and `src/ui.ts` imports a `.vue` file with a `<style scoped>` block
- **THEN** `dist/index.js`, `dist/ui.js` and `dist/ui.css` exist

#### Scenario: Missing ui source fails
- **WHEN** `abinest build` runs with `ui` true and no `src/ui.ts`
- **THEN** the command exits non-zero and names the missing file

#### Scenario: Server-only plugin has no panel entry
- **WHEN** `abinest build` runs in a plugin whose manifest omits `ui`
- **THEN** no `dist/ui.js` is written

### Requirement: Panel entry uses the host's Vue and Naive UI
The panel entry build MUST NOT include its own copy of `vue` or `naive-ui`. Imports of `vue` and `naive-ui` MUST read the host's shared instances at runtime. Imports of other `vue/*` or `@vue/*` modules MUST fail the build. Other dependencies MUST be bundled into `dist/ui.js`.

#### Scenario: Vue is not bundled
- **WHEN** hello's panel entry is built
- **THEN** `dist/ui.js` does not contain the Vue runtime and its `vue` imports read the host's shared instance

#### Scenario: Private Vue package import fails
- **WHEN** `src/ui.ts` imports `@vue/reactivity`
- **THEN** `abinest build` exits non-zero

### Requirement: Hello room header shows that room's calls
Hello's `room.header.actions` component MUST render an icon button with an accessible label. Opening it MUST show the shown room's `/hello` calls from `GET /calls?roomId=<roomId>`, newest first, with each call's args and time. It MUST show an empty state when there are none and an error message when the request fails.

#### Scenario: Room calls are shown
- **WHEN** `<command:hello> world` was posted in the shown room and the user opens hello's header button
- **THEN** the popover lists a call with args `world`

#### Scenario: Empty room
- **WHEN** the shown room has no hello calls and the user opens the button
- **THEN** the popover shows an empty state

#### Scenario: Request failure
- **WHEN** `GET /api/v1/ext/hello/calls` fails while the popover is open
- **THEN** the popover shows an error message and the room view keeps working

### Requirement: Abinest build bundles the server entry with its dependencies
`abinest build` MUST bundle `src/index.ts` and every package it imports, including `@abinest/plugin-sdk-server`, into ESM `dist/index.js`. Only Node.js built-in modules MUST stay external. CommonJS code inside the bundle MUST be able to call `require`, `__filename`, and `__dirname`. The build MUST emit an external source map `dist/index.js.map` and MUST NOT minify.

#### Scenario: Only built-ins stay external
- **WHEN** `abinest build` runs in hello
- **THEN** every static and dynamic import specifier left in `dist/index.js` is a Node.js built-in module

#### Scenario: Bundle loads without node_modules
- **WHEN** hello's `dist/index.js` is copied alone into an empty directory with no `node_modules` above it and imported
- **THEN** the import succeeds and its default export has a `start` function

#### Scenario: Bundled Prisma client reaches the database driver
- **WHEN** the copied hello bundle creates its Prisma client with a database URL and runs a query
- **THEN** the query reaches the database connection step and does not fail with a module resolution or dynamic `require` error

#### Scenario: Source map is emitted
- **WHEN** `abinest build` runs in hello
- **THEN** `dist/index.js.map` exists and `dist/index.js` ends with a `sourceMappingURL` comment that points to it

#### Scenario: Watch uses the same bundle rules
- **WHEN** `abinest watch` writes `dist/index.js` in hello
- **THEN** the only external imports in it are Node.js built-in modules

### Requirement: Abinest bundler commands are independent of Prisma
`abinest build`, `abinest watch` and `abinest pack` MUST NOT invoke the Prisma CLI, whether or not `prisma/schema.prisma` exists. Generating the Prisma client is the plugin author's responsibility and MUST happen before these commands run. `abinest watch` MUST NOT rebuild, warn or otherwise react to changes under `prisma/`. `abinest migrate --create-only` is not a bundler command and keeps using the Prisma CLI.

#### Scenario: Build with a Prisma schema present
- **WHEN** `abinest build` runs in a plugin root that contains `prisma/schema.prisma`
- **THEN** no Prisma CLI process is started and `dist/index.js` is written from the sources as they are

#### Scenario: Build without a generated client
- **WHEN** `abinest build` runs and `src/index.ts` imports generated Prisma client code that has not been generated
- **THEN** the build fails with the bundler's module resolution error and does not run `prisma generate`

#### Scenario: Watch ignores schema edits
- **WHEN** `abinest watch` is running and `prisma/schema.prisma` changes
- **THEN** no Prisma CLI process is started and no rebuild or warning is produced

#### Scenario: Pack does not generate
- **WHEN** `abinest pack` runs in a plugin root that contains `prisma/schema.prisma`
- **THEN** no Prisma CLI process is started and the archive is written from the freshly bundled `dist/`

### Requirement: Host checks engines lower bounds at launch
Before starting a plugin on boot, on enable through PATCH, or on reload, the host MUST check the manifest's engines range against its abinest version by the engines range lower-bound rule. If the range is rejected, the host MUST NOT start the plugin and MUST log one error naming the plugin, the field the manifest declares, the range, and the minimum supported version or the host's abinest version that caused it.

#### Scenario: Caret range starts on a later minor
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines` `{ "abinest": "^0.2.0" }`
- **THEN** hello is started

#### Scenario: Deprecated form uses the core range
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines` `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** hello is started

#### Scenario: SDK range newer than the host
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines` `{ "core": ">=0.2.0", "sdk": ">=0.4.0" }`
- **THEN** hello is started, because `engines.sdk` is not checked

#### Scenario: Range below the minimum supported version
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines.abinest` `"^0.1.0"`
- **THEN** hello is not started and an error names `hello`, `engines.abinest`, `^0.1.0` and the minimum supported version `0.2.0`

#### Scenario: Core range below the minimum supported version
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines` `{ "core": "^0.1.0", "sdk": "^0.2.0" }`
- **THEN** hello is not started and an error names `hello`, `engines.core`, `^0.1.0` and the minimum supported version `0.2.0`

#### Scenario: Range newer than the host
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines.abinest` `">=0.4.0"`
- **THEN** hello is not started and an error names `hello`, `engines.abinest`, `>=0.4.0` and the host version `0.3.0`

#### Scenario: Core range newer than the host
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines` `{ "core": ">=0.4.0", "sdk": "^0.2.0" }`
- **THEN** hello is not started and an error names `hello`, `engines.core`, `>=0.4.0` and the host version `0.3.0`

#### Scenario: Prerelease host is compared by its release part
- **WHEN** the host's abinest version is `0.3.0-rc.1` and hello declares `engines` `{ "abinest": ">=0.3.0" }`
- **THEN** hello is started, because the host version is compared as `0.3.0`

#### Scenario: Host reporting 0.0.0 is checked
- **WHEN** the host's abinest version is `0.0.0` and hello declares `engines.abinest` `"^0.2.0"`
- **THEN** hello is not started and no warning says the engines check is disabled

#### Scenario: Enable of an incompatible plugin
- **WHEN** an admin PATCHes hello with `enabled` true and hello's engines range is rejected
- **THEN** the row is `enabled` true, the response shows `running` false, and the API stays up

#### Scenario: Reload of an incompatible plugin
- **WHEN** a running hello is reloaded after its `plugin.json` changes `engines.abinest` to a range the host rejects
- **THEN** the old worker is stopped, no new worker is started, and `enabled` stays true

#### Scenario: Fixed manifest starts on the next reload
- **WHEN** hello was skipped as incompatible and its `plugin.json` is changed to an accepted range while watching is on
- **THEN** after the reload hello is running

### Requirement: Host warns once about deprecated engines keys
When the host launches a plugin whose manifest uses `engines.core` and `engines.sdk`, it MUST log one warning that names the plugin and says to replace them with `engines.abinest`. The warning MUST be logged at most once per plugin for the life of the API process, whether or not the launch check accepts the range. The host MUST NOT log it for a plugin it does not launch, for a manifest with `engines.abinest`, or for a registry release.

#### Scenario: Boot launches a plugin with the old keys
- **WHEN** boot finds `hello` enabled with `engines` `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** one warning names `hello` and `engines.abinest`, and hello is started

#### Scenario: Reload does not repeat the warning
- **WHEN** watching is on and `hello`, whose manifest uses the old keys, is reloaded twice after boot
- **THEN** the API process has logged the deprecation warning for `hello` once

#### Scenario: Rejected plugin still warns
- **WHEN** boot finds `hello` enabled with `engines` `{ "core": "^0.1.0", "sdk": "^0.2.0" }`
- **THEN** one deprecation warning names `hello`, one error names `engines.core` and `0.2.0`, and hello is not started

#### Scenario: Disabled plugin is not warned about
- **WHEN** boot finds `hello` with `enabled` false and the old keys
- **THEN** no deprecation warning names `hello`

#### Scenario: New form is not warned about
- **WHEN** boot finds `hello` enabled with `engines` `{ "abinest": ">=0.3.0" }`
- **THEN** no deprecation warning names `hello`

#### Scenario: Registry release is not warned about
- **WHEN** an admin lists plugins and the registry index has a release whose manifest uses the old keys
- **THEN** no deprecation warning is logged for that release

### Requirement: Incompatible plugin leaves no side effects
When the host launch check rejects a plugin, the host MUST NOT create the plugin's Postgres schema, MUST NOT start a worker, and MUST NOT register routes or slash commands for it. The install row MUST be kept and its `enabled` value MUST NOT change.

#### Scenario: No schema for an incompatible storage plugin
- **WHEN** hello has `storage` true, `p_hello` does not exist, and hello's engines are not satisfied
- **THEN** `p_hello` still does not exist after boot

#### Scenario: No routes for an incompatible plugin
- **WHEN** hello's engines are not satisfied at boot
- **THEN** a session GET to `/api/v1/ext/hello/ping` is not handled by hello

### Requirement: Abinest bundler commands check the engines range against the SDK
`abinest build`, `abinest watch` and `abinest pack` MUST resolve `@abinest/plugin-sdk-server` from the plugin root, read its version, and fail when its `major.minor.patch` part is older than the lower bound of the manifest's engines range. The failure MUST exit non-zero before bundling, with a message that names the field the manifest declares, the range and the resolved version. An upper bound MUST NOT fail the check. `engines.sdk` MUST NOT be compared with any version.

#### Scenario: Build with a matching SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.3.0` and `engines.abinest` is `"^0.2.0"`
- **THEN** the command exits 0 and `dist/index.js` is written

#### Scenario: Build with a mismatched SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.2.0` and `engines.abinest` is `">=0.3.0"`
- **THEN** the command exits non-zero, the message names `engines.abinest`, `>=0.3.0` and `0.2.0`, and `dist/index.js` is not written by that run

#### Scenario: Deprecated form checks the core range
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.2.0` and `engines` is `{ "core": ">=0.3.0", "sdk": "^0.2.0" }`
- **THEN** the command exits non-zero and the message names `engines.core`, `>=0.3.0` and `0.2.0`

#### Scenario: Deprecated SDK range is not checked
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.3.0` and `engines` is `{ "core": "^0.2.0", "sdk": ">=99.0.0" }`
- **THEN** the command exits 0

#### Scenario: Watch with a mismatched SDK
- **WHEN** `abinest watch` starts in a plugin root whose resolved SDK version is older than the lower bound of the manifest's engines range
- **THEN** the command exits non-zero and does not enter watch mode

### Requirement: Bundler SDK check is skipped when the SDK is unknown
When `@abinest/plugin-sdk-server` cannot be resolved from the plugin root, `abinest build`, `abinest watch` and `abinest pack` MUST print a warning that says the SDK could not be resolved, MUST skip the SDK lower-bound check, and MUST continue as if the check had passed. A resolved SDK MUST be checked whatever its version, including `0.0.0`.

#### Scenario: SDK not installed
- **WHEN** `abinest build` runs in a plugin root where `@abinest/plugin-sdk-server` cannot be resolved and `src/index.ts` does not import it
- **THEN** a warning says the SDK could not be resolved, the check is skipped, and the build exits 0

#### Scenario: Workspace-linked SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.0.0` and `engines.abinest` is `"^0.2.0"`
- **THEN** the command exits non-zero and the message names `engines.abinest`, `^0.2.0` and `0.0.0`

### Requirement: Bundler warns about a lower bound below the minimum supported version
`abinest build` and `abinest watch` MUST print a warning when the lower bound of the manifest's engines range is below the minimum supported version, naming the field, the range and the minimum supported version. The warning MUST NOT fail the command. `abinest pack` rejects such a range before it builds. `engines.sdk` MUST NOT be warned about.

#### Scenario: Build with an old range
- **WHEN** `abinest build` runs with `engines.abinest` `"^0.1.0"` and a resolved SDK version of `0.3.0`
- **THEN** a warning names `engines.abinest`, `^0.1.0` and `0.2.0`, and the command exits 0

#### Scenario: Build with a wildcard range
- **WHEN** `abinest build` runs with `engines.abinest` `"*"` and the resolved SDK version is `0.3.0`
- **THEN** a warning names `engines.abinest`, `*` and `0.2.0`, and the command exits 0

#### Scenario: Build with an old core range
- **WHEN** `abinest build` runs with `engines` `{ "core": "^0.1.0", "sdk": "^0.2.0" }` and the resolved SDK version is `0.3.0`
- **THEN** a warning names `engines.core`, `^0.1.0` and `0.2.0`, and the command exits 0

#### Scenario: Build with a wildcard SDK range
- **WHEN** `abinest build` runs with `engines` `{ "core": ">=0.2.0", "sdk": "*" }` and the resolved SDK version is `0.3.0`
- **THEN** no minimum-version warning is printed and the command exits 0

### Requirement: Bundler warns about deprecated engines keys
`abinest build`, `abinest watch`, and `abinest pack` once the plugin passes its listing checks, MUST print one warning when `plugin.json` uses `engines.core` and `engines.sdk`. The warning MUST say to replace them with `engines.abinest` and that hosts older than `0.3.0` cannot read `engines.abinest`. The warning MUST NOT fail the command.

#### Scenario: Build with the old keys
- **WHEN** `abinest build` runs in a valid plugin root whose `engines` is `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** one warning names `engines.abinest` and `0.3.0`, the command exits 0 and `dist/index.js` is written

#### Scenario: Build with the new key
- **WHEN** `abinest build` runs in a valid plugin root whose `engines` is `{ "abinest": ">=0.3.0" }`
- **THEN** no deprecation warning is printed

### Requirement: Bundler reports manifest errors as text
When `plugin.json` does not satisfy the manifest rules, `abinest build`, `abinest watch` and `abinest pack` MUST exit non-zero with a message that lists each problem as text with the path of the field it concerns, not as a JSON dump. When the combination of `abinest`, `core` and `sdk` in `engines` is neither accepted form, the message MUST name both forms: `engines.abinest`, or `engines.core` with `engines.sdk`.

#### Scenario: Both engines forms
- **WHEN** `abinest build` runs with `engines` `{ "abinest": ">=0.3.0", "core": ">=0.3.0", "sdk": ">=0.3.0" }`
- **THEN** the command exits non-zero, the message names `engines.abinest` and `engines.core` with `engines.sdk`, and `dist/index.js` is not written by that run

#### Scenario: Invalid id
- **WHEN** `abinest build` runs with `id` `Hello`
- **THEN** the command exits non-zero and the message names `id` and is not JSON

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

### Requirement: Uninstall clears a plugin whose folder is missing
When `lstat` finds no entry `PLUGINS_DIR/<pluginId>`, uninstall MUST accept the plugin whatever its `source`. It MUST stop any worker, delete the `plugin_installs` row, and drop the plugin's schema only with `purgeData=true`, as for a managed plugin. The persona user, its messages and its files MUST be kept.

#### Scenario: Local plugin with a missing folder is removed
- **WHEN** a row for `hello` has `source` `LOCAL`, `PLUGINS_DIR` has no `hello` entry, and an admin DELETEs `/api/v1/plugins/hello`
- **THEN** the response is `204`, the `plugin_installs` row is gone, and the persona user and its messages still exist

#### Scenario: Missing local plugin with purge
- **WHEN** a row for `hello` has `source` `LOCAL`, `PLUGINS_DIR` has no `hello` entry, and an admin DELETEs `/api/v1/plugins/hello?purgeData=true`
- **THEN** the response is `204`, the row is gone, and the schema `p_hello` no longer exists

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

### Requirement: Routes may declare a scope
A route MAY set `scope` to `room` or `embed`, and MAY then set `roomKinds` to a non-empty list of distinct room kinds. A scoped route MUST use `auth` `session`. `roomKinds` without `scope`, an unknown scope, an empty or invalid `roomKinds`, or a scoped `public` route MUST fail `start` under the atomic registration rule.

#### Scenario: Scoped public route fails start
- **WHEN** a plugin registers `GET /x` with `auth` `public` and `scope` `room`
- **THEN** the plugin is not running and `/x` is not served

#### Scenario: Room kinds without scope fails start
- **WHEN** a plugin registers `POST /x` with `roomKinds` `["CHAT"]` and no `scope`
- **THEN** the plugin is not running

### Requirement: Scoped routes read the target id from the request
A scoped route MUST read its target id (`roomId` for `room`, `embedId` for `embed`) from the query string for `GET` and `DELETE` and from the JSON body otherwise. A missing, non-string or empty target id MUST be rejected with `422` and `VALIDATION_FAILED` before `handle` runs. The session check MUST run before the target id is read.

#### Scenario: Missing room id
- **WHEN** a signed-in user posts `{}` to a route with `scope` `room`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and `handle` does not run

#### Scenario: Anonymous scoped call
- **WHEN** a request without a session calls a scoped route
- **THEN** the system responds with `401` and `handle` does not run

### Requirement: Room scope authorizes the target room
For a `room` route, a caller who cannot see the room under the room-read visibility rules MUST receive `404` and `ROOM_NOT_FOUND`. A former group participant MUST count as unable to see the room, even though they may read its retained history. A `PLUGIN` room hidden under the `plugin-rooms` visibility rule MUST count as unable to see the room. A room kind outside `roomKinds` MUST be rejected with `409` and `ROOM_KIND_INVALID`; `roomKinds` MAY include `PLUGIN`. The host MUST NOT limit a route to `PLUGIN` rooms of the calling plugin. For any method other than `GET`, an archived room MUST be rejected with `409` and `ROOM_ARCHIVED`. Otherwise `handle` MUST receive `req.room` with the room `id`, `kind`, `archived`, `projectId`, and `plugin`. `projectId` is the id of the project the room's workspace belongs to, or `null` for a room that belongs to no project. `plugin` is `{ id, type }` for a `PLUGIN` room and `null` for every other kind.

#### Scenario: Visible chat room
- **WHEN** a participant posts `{ "roomId": "r1" }` to a `room` route with `roomKinds` `["CHAT", "GROUP"]` and `r1` is a non-archived `CHAT` room in a workspace of project `p1`
- **THEN** `handle` runs with `req.room` `{ id: "r1", kind: "CHAT", archived: false, projectId: "p1", plugin: null }`

#### Scenario: Group room has no project
- **WHEN** a participant posts `{ "roomId": "g1" }` to a `room` route with `roomKinds` `["CHAT", "GROUP"]` and `g1` is a non-archived `GROUP` room
- **THEN** `handle` runs with `req.room.projectId` `null`

#### Scenario: Own plugin room
- **WHEN** a project member posts `{ "roomId": "r5" }` to a `board-plugin` route with `roomKinds` `["PLUGIN"]` and `r5` is a visible `board` room of `board-plugin` in a workspace of project `p1`
- **THEN** `handle` runs with `req.room` `{ id: "r5", kind: "PLUGIN", archived: false, projectId: "p1", plugin: { id: "board-plugin", type: "board" } }`

#### Scenario: Another plugin's room is passed through
- **WHEN** a project member calls a `hello` route with `roomKinds` `["PLUGIN"]` for visible room `r5` of `board-plugin`
- **THEN** `handle` runs with `req.room.plugin` `{ id: "board-plugin", type: "board" }`

#### Scenario: Hidden plugin room
- **WHEN** a project member calls a `room` route for a room of a disabled plugin
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and `handle` does not run

#### Scenario: Hidden room
- **WHEN** a signed-in user who cannot see room `r2` posts `{ "roomId": "r2" }` to a `room` route
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and `handle` does not run

#### Scenario: Disallowed kind
- **WHEN** a participant of `PRIVATE` room `r3` posts to a `room` route with `roomKinds` `["CHAT"]`
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID`

#### Scenario: Archived room write
- **WHEN** a member posts to a `room` route for an archived room they can see
- **THEN** the system responds with `409` and `ROOM_ARCHIVED`

#### Scenario: Former participant on a room route
- **WHEN** a former group participant calls a `room` route for that group with `GET`
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and `handle` does not run

### Requirement: Embed scope authorizes the target embed
For an `embed` route, an unknown embed id, or an embed whose `pluginId` is not the route's plugin, MUST produce `404` and `EMBED_NOT_FOUND`. A caller who cannot see the embed's room MUST receive `404` and `ROOM_NOT_FOUND`. A former group participant of that room MUST be authorized only as the `group-membership-history` retained plugin card rules allow. Room kind and archived checks MUST follow the room scope rule. Otherwise `handle` MUST receive `req.room` and `req.embed` with `id`, `kind` and `ref`. The host MUST NOT call the plugin to make this decision.

#### Scenario: Own embed
- **WHEN** a participant of room `r1` posts `{ "embedId": "cm3x" }` to plugin `poll-plugin`'s `embed` route and `cm3x` is `poll-plugin`'s embed with kind `poll`, ref `p_81` in `r1`
- **THEN** `handle` runs with `req.embed.ref` `p_81` and `req.room.id` `r1`

#### Scenario: Other plugin's embed
- **WHEN** a caller targets an embed of plugin `vote-plugin` on plugin `poll-plugin`'s `embed` route
- **THEN** the system responds with `404` and `EMBED_NOT_FOUND` and `handle` does not run

#### Scenario: Embed in a hidden room
- **WHEN** a signed-in user targets a `poll-plugin` embed in a room they cannot see
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and `handle` does not run

#### Scenario: Archived room write
- **WHEN** a participant posts to an `embed` route for an embed whose room is archived
- **THEN** the system responds with `409` and `ROOM_ARCHIVED`

#### Scenario: Former participant reads a retained card
- **WHEN** a former group participant calls a `GET` `embed` route for a card in their retained history
- **THEN** `handle` runs with that `req.embed` and the group as `req.room`

#### Scenario: Former participant writes to a retained card
- **WHEN** that former participant posts to an `embed` route for the same card
- **THEN** the system responds with `409` and `ROOM_LEFT` and `handle` does not run

### Requirement: Unscoped routes get no room or embed
A route without `scope` MUST behave as before this change, and its `handle` MUST receive `req.room` and `req.embed` as null. A `room` route MUST receive `req.embed` as null.

#### Scenario: Hello ping is unscoped
- **WHEN** a signed-in user calls hello's `GET /ping`
- **THEN** `handle` runs with `req.room` and `req.embed` null

### Requirement: Plugin handlers reject with a plugin HTTP error
The server SDK MUST export `PluginHttpError` built from a `status` in `400`, `403`, `404`, `409` or `422` and a `code` matching `^[A-Z][A-Z0-9_]{0,63}$`; other values MUST throw on construction. When a route `handle` throws one, the gateway MUST respond with that status and `problem+json` whose `code` is `PLUGIN_REJECTED` and whose `pluginCode` is the plugin's code, with a `detail` that does not contain plugin text.

#### Scenario: Poll closed
- **WHEN** a route `handle` throws `new PluginHttpError(409, "POLL_CLOSED")`
- **THEN** the client receives `409` `problem+json` with `code` `PLUGIN_REJECTED` and `pluginCode` `POLL_CLOSED`

#### Scenario: Invalid status
- **WHEN** a handler constructs `new PluginHttpError(500, "X")`
- **THEN** the construction throws and the client receives `500` `problem+json` without `pluginCode`

#### Scenario: Command throw is only logged
- **WHEN** a slash-command `handle` throws a `PluginHttpError`
- **THEN** the host logs it under the command-failure rule and the triggering message remains

### Requirement: ErrorCode includes PLUGIN_REJECTED
`ErrorCode` in `@abinest/contracts` MUST include `PLUGIN_REJECTED` with a default HTTP status of `400`. The problem detail schema MUST accept an optional `pluginCode` string member.

#### Scenario: Contract parses a plugin rejection
- **WHEN** a client parses `{ status: 409, code: "PLUGIN_REJECTED", pluginCode: "POLL_CLOSED", ... }` with the problem detail schema
- **THEN** parsing succeeds and `pluginCode` is `POLL_CLOSED`

### Requirement: Server SDK escapes plain text for a message body
The server SDK MUST export a function that turns plain text into a message body that renders as that exact text under the message renderer. The result MUST hold no inline token, markdown construct or HTML, and a plugin send of it MUST create no `MessageMention` row and invoke no command.

#### Scenario: Token-shaped text stays text
- **WHEN** a plugin sends the escaped form of `<mention:everyone> **hi**`
- **THEN** the stream shows the text `<mention:everyone> **hi**`, no mention row is stored and no one is notified
