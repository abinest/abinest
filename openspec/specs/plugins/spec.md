# plugins Specification

## Purpose

Birinci parti sunucu eklentilerinin diskteki manifest ile tanımlanmasını, aynı API process’inde yüklenmesini, enable durumunun veritabanında kalmasını ve session’lı HTTP kapısından sunulmasını tanımlar.

## Requirements

### Requirement: PluginInstall row shape
The Prisma `PluginInstall` model MUST map to `plugin_installs` with required `id` string PK defaulting to cuid, required unique `pluginId` string of 1 to 64 characters stored as `VarChar(64)`, required `enabled` boolean defaulting to true, required `createdAt` datetime defaulting to now, and required `updatedAt` datetime. The table MUST NOT add other columns, enums, indexes, or relations. `User` MUST NOT gain a plugin relation. No backfill MUST run.

#### Scenario: Fresh schema
- **WHEN** the schema is applied to a database that had no plugin tables
- **THEN** `plugin_installs` has exactly those columns and uniqueness and contains no rows

#### Scenario: No catalog columns
- **WHEN** a `PluginInstall` row exists
- **THEN** it has no version, checksum, runtime status, last-error, contributions, permissions, or `installedBy` columns

### Requirement: Migration is create-only with no data SQL
The database change MUST be produced only by Prisma create-only migration for `PluginInstall`. The generated SQL MUST NOT be hand-edited. The migration MUST NOT insert, update, or delete rows.

#### Scenario: Empty table after migrate
- **WHEN** the migration is applied on an empty database
- **THEN** `plugin_installs` exists and has zero rows

### Requirement: plugin.json manifest
A plugin root MUST contain `plugin.json` as a strict object with required `id` (1 to 64 characters matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`) and required `version` matching `major.minor.patch` with no prerelease. Unknown fields MUST fail parse. The file MUST NOT require `entry`, `name`, permissions, or contributions.

#### Scenario: Valid hello manifest
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1" }`
- **THEN** the host accepts it

#### Scenario: Extra field rejected
- **WHEN** `plugin.json` includes a field other than `id` and `version`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid id rejected
- **WHEN** `id` is `Hello` or `hello_plugin`
- **THEN** the host rejects the manifest and does not start that plugin

### Requirement: Folder name matches manifest id
The plugin directory name under `/plugins` MUST equal `plugin.json` `id`. A mismatch MUST skip that plugin, MUST NOT upsert `plugin_installs` for it, and MUST NOT take down the API.

#### Scenario: Mismatch is skipped
- **WHEN** folder `hello` contains `plugin.json` with `id` `other`
- **THEN** no `plugin_installs` row for `other` or `hello` is written from that folder and the API stays up

### Requirement: Entry and definePlugin export
The loadable entry MUST be `dist/index.js` relative to the plugin root. Its default export MUST be a `definePlugin` object whose `start` function is required and whose `stop` function is optional. No other definePlugin keys MUST be accepted.

#### Scenario: Hello default export
- **WHEN** the host imports `/plugins/hello/dist/index.js`
- **THEN** the default export has `start` and may omit `stop`

### Requirement: Boot upserts installs from disk
On API process start the host MUST scan `/plugins` immediate child directories, parse valid manifests whose folder name equals `id`, and upsert `PluginInstall` by `pluginId` using Prisma Client. A missing row MUST be inserted with `enabled` true. An existing row MUST keep its stored `enabled` value. Invalid or mismatched folders MUST be skipped without failing boot.

#### Scenario: First boot inserts enabled
- **WHEN** `/plugins/hello` has a valid manifest and no `plugin_installs` row for `hello`
- **THEN** a row is created with `pluginId` `hello` and `enabled` true

#### Scenario: Disabled stays disabled
- **WHEN** a `hello` row already exists with `enabled` false and boot scans a valid hello plugin
- **THEN** the row remains `enabled` false and `start` is not called

### Requirement: Boot starts enabled plugins
After upsert, the host MUST call `start` for each install whose `enabled` is true and whose `dist/index.js` exists. A missing entry, invalid export, or thrown `start` MUST leave the API up, MUST leave `enabled` unchanged, and MUST NOT serve routes for that plugin.

#### Scenario: Enabled plugin starts
- **WHEN** boot finds `hello` enabled with a valid `dist/index.js`
- **THEN** that plugin's `start` runs once in this process

#### Scenario: Failed start does not crash the API
- **WHEN** `hello` is enabled and `start` throws
- **THEN** the API still listens and `GET /api/v1/ext/hello/ping` is not served by that plugin

### Requirement: Admin lists plugin installs
An authenticated platform `ADMIN` MUST list installs through `GET /api/v1/plugins`. The response MUST be `{ data }` where each item includes `pluginId`, `enabled`, `running`, and `version`. `running` MUST be true only while that plugin's `start` has succeeded and `stop` has not since. `version` MUST be the on-disk manifest version when readable, otherwise null. The list MUST NOT use cursor pagination. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`.

#### Scenario: Admin sees hello
- **WHEN** an admin lists plugins after a successful hello start
- **THEN** `data` includes `pluginId` `hello`, `enabled` true, `running` true, and version `0.0.1`

#### Scenario: User forbidden
- **WHEN** an authenticated `USER` requests `GET /api/v1/plugins`
- **THEN** the system responds with `403` and `AUTH_INSUFFICIENT_ROLE`

### Requirement: Admin enables and disables without restart
An authenticated platform `ADMIN` MUST PATCH `/api/v1/plugins/:pluginId` with a strict `{ enabled: boolean }`. The host MUST persist `enabled` with Prisma Client, `start` when turning true if not running, `stop` when turning false if running, and return the list item shape. The API process MUST stay up. The same `enabled` value MUST NOT `start` or `stop` again.

#### Scenario: Disable stops routes
- **WHEN** an admin PATCHes `hello` with `enabled` false while it is running
- **THEN** the row is `enabled` false, `running` is false, and a later session GET to `/api/v1/ext/hello/ping` is not handled by hello

#### Scenario: Enable starts without process restart
- **WHEN** an admin PATCHes `hello` with `enabled` true while the API process is already listening and dist exists
- **THEN** `start` runs and a session GET to `/api/v1/ext/hello/ping` is handled without restarting the API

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
A successful `handle` return value MUST be sent as `200` JSON. `null` or `undefined` MUST be sent as `{}`. An uncaught throw MUST become `500` `problem+json` without leaking the throw message in `detail`.

#### Scenario: Empty body
- **WHEN** `handle` returns `undefined`
- **THEN** the client receives `200` and a JSON object `{}`

### Requirement: Stop clears routes
When the host stops a plugin it MUST call optional `stop`, MUST remove that plugin's registered routes, and MUST ignore a thrown `stop` after logging so the API stays up.

#### Scenario: Stop then ping
- **WHEN** hello is stopped after registering `GET /ping`
- **THEN** `GET /api/v1/ext/hello/ping` is not handled by hello
