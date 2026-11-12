# plugins Specification

## Purpose

Birinci parti sunucu eklentilerinin diskteki manifest ile tanımlanmasını, aynı API process’inde yüklenmesini, enable durumunun veritabanında kalmasını ve session’lı HTTP kapısından sunulmasını tanımlar.

## Requirements

### Requirement: PluginInstall row shape
The Prisma `PluginInstall` model MUST map to `plugin_installs` with required `id` string PK defaulting to cuid, required unique `pluginId` string of 1 to 64 characters stored as `VarChar(64)`, required `enabled` boolean defaulting to true, optional unique `personaUserId` string FK to `User.id` with `onDelete: Restrict`, required `createdAt` datetime defaulting to now, and required `updatedAt` datetime. `User` MUST have an optional one-to-one reverse relation for that FK. The table MUST NOT add version, checksum, runtime status, last-error, contributions, permissions, or `installedBy`. No backfill MUST run.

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
A plugin root MUST contain `plugin.json` as a strict object with required `id` (1 to 64 characters matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`), required `version` matching `major.minor.patch` with no prerelease, optional `persona` as a strict object with required `name` (trimmed 1 to 120 characters), and optional `storage` boolean. Unknown fields MUST fail parse. The file MUST NOT require `entry`, permissions, or contributions.

#### Scenario: Valid hello manifest
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1" }`
- **THEN** the host accepts it

#### Scenario: Valid persona
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1", "persona": { "name": "Hello" } }`
- **THEN** the host accepts it

#### Scenario: Valid storage
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1", "storage": true }` or `{ "id": "hello", "version": "0.0.1", "storage": false }`
- **THEN** the host accepts it

#### Scenario: Extra field rejected
- **WHEN** `plugin.json` includes a field other than `id`, `version`, `persona`, and `storage`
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
When a valid manifest with `persona` is upserted and that install's `personaUserId` is null, the host MUST create one `User` with role `BOT` in the same Prisma transaction as setting `personaUserId`. The user MUST use manifest `name`, lowercase email `{pluginId}@bot.example.com`, `emailVerified` true, and an unusable password hash that MUST NOT be logged.

#### Scenario: First hello persona
- **WHEN** boot upserts hello with `persona.name` `Hello` and the install has null `personaUserId`
- **THEN** one `BOT` user exists with email `hello@bot.example.com` and name `Hello`, and the install's `personaUserId` is that user

#### Scenario: Manifest without persona
- **WHEN** a valid plugin has no `persona` field
- **THEN** no user is created for that plugin and `personaUserId` stays null

### Requirement: Persona user is reused and kept
A later upsert of a plugin that already has `personaUserId` MUST reuse that user and MUST update only `name` from the current manifest. Disable MUST NOT delete the user. A failed persona create MUST skip `start` for that plugin and MUST leave the API up.

#### Scenario: Reconcile reuses persona
- **WHEN** hello already has a persona user and boot upserts hello again with `persona.name` `Hello Bot`
- **THEN** no second user is created, `personaUserId` is unchanged, and that user's name is `Hello Bot`

#### Scenario: Disable keeps persona
- **WHEN** an admin disables hello whose persona user has authored messages
- **THEN** that user row still exists and those messages keep that `authorId`

#### Scenario: Failed persona create skips start
- **WHEN** hello has `persona` and creating the BOT user throws
- **THEN** hello is not running and the API stays up

### Requirement: Plugin registers slash commands at start
A running plugin MUST register slash commands only during `start` through AppCtx. Each command MUST have a `name` matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` of 1 to 64 characters and a `handle` function. Duplicate `name` across running plugins MUST fail that `start`, MUST leave that plugin not running, and MUST NOT keep that plugin's routes or commands. `stop` MUST drop that plugin's commands.

#### Scenario: Hello registers hello
- **WHEN** hello `start` registers command name `hello`
- **THEN** later `/hello` in a chat room is owned by hello

#### Scenario: Duplicate command fails start
- **WHEN** a second enabled plugin registers command name `hello` while hello is running
- **THEN** that second plugin is not running and hello still owns `hello`

#### Scenario: Stop clears commands
- **WHEN** hello is disabled after registering `hello`
- **THEN** `/hello` is not dispatched to hello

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
A plugin that persists data MUST store tables only in Postgres schema `plugin_` plus its `pluginId` with each `-` replaced by `_` (hello → `plugin_hello`). That schema MUST NOT be `public`. The host API Prisma schema MUST NOT declare those models. No backfill MUST run.

#### Scenario: Hello schema name
- **WHEN** hello persists a call
- **THEN** the row lives in Postgres schema `plugin_hello` and not in `public`

#### Scenario: Host schema unchanged
- **WHEN** hello's tables exist in the database
- **THEN** the API Prisma schema still has no `HelloCall` model and `plugin_installs` columns are unchanged

### Requirement: Plugin schema is created then migrated before start
Before calling `start` for an enabled plugin whose manifest `storage` is true, the host MUST create Postgres schema `plugin_<id>` if missing and MUST pass `db.migrate` true. The plugin MUST apply its pending Prisma migrations in `start` (SDK `runPrismaMigration`) before serving routes. The plugin's `_prisma_migrations` table MUST live in that schema. The host MUST NOT spawn `migrate deploy`. When `storage` is omitted or false the host MUST NOT create a schema, MUST pass `db.migrate` false, and MUST still `start`.

#### Scenario: First hello start creates schema and table
- **WHEN** hello is enabled with `storage` true and `plugin_hello` does not exist
- **THEN** `plugin_hello` exists, hello `start` runs with `db.migrate` true, and `hello_calls` exists before hello serves routes

#### Scenario: Storage false skips schema
- **WHEN** an enabled plugin has `dist/index.js` and `storage` false or omitted
- **THEN** the host does not create a plugin schema for it and `start` still runs

### Requirement: Failed plugin migrate skips start
If creating the plugin schema throws, the host MUST NOT call `start`. If applying migrations throws from plugin `start`, the host MUST treat that as a failed `start`. In both cases the host MUST leave `enabled` unchanged, MUST leave the API up, and MUST NOT serve that plugin's routes.

#### Scenario: Bad migration leaves API up
- **WHEN** hello is enabled and applying `plugin_hello` migrations throws
- **THEN** the API still listens and `GET /api/v1/ext/hello/ping` is not served by hello

### Requirement: Host does not recycle plugins on dist change
The host MUST NOT watch plugin files and MUST NOT stop then start a plugin because `dist/index.js` changed. A replaced dist MUST take effect only after the API process starts again.

#### Scenario: Same process keeps old handles
- **WHEN** hello is running and its `dist/index.js` is replaced without restarting the API process
- **THEN** a session GET to `/api/v1/ext/hello/ping` still uses the handle from the previous `start`

### Requirement: API scripts do not watch plugin files
The API `dev`, `start:debug`, `start`, and `start:prod` scripts MUST NOT watch `PLUGINS_DIR` or first-party plugin source. Production and test starts MUST NOT watch plugin source.

#### Scenario: Development start does not watch hello source
- **WHEN** the API `dev` script is running and hello `src` changes
- **THEN** the API process keeps running without restarting for that change

#### Scenario: Production does not watch plugin source
- **WHEN** the API is in production and hello `src` changes
- **THEN** the API process keeps running without restarting for that change

### Requirement: Abitrack watch only rebuilds dist
The plugin bundler command `abitrack watch` MUST bundle `src/index.ts` to ESM `dist/index.js` using the same rules as `build` and MUST rebuild that file when the plugin source changes. It MUST NOT signal the API host or write files outside that plugin root.

#### Scenario: Source save emits dist
- **WHEN** `abitrack watch` is running in a valid plugin root and `src/index.ts` changes
- **THEN** `dist/index.js` is rewritten and the process stays in watch mode

#### Scenario: Watch does not notify the host
- **WHEN** `abitrack watch` rebuilds `dist/index.js`
- **THEN** it does not write files outside that plugin root

### Requirement: Disable keeps plugin schema and rows
Disabling a plugin MUST NOT drop its Postgres schema or tables and MUST NOT delete its rows.

#### Scenario: Disable keeps hello_calls
- **WHEN** an admin disables hello after at least one `HelloCall` row exists
- **THEN** schema `plugin_hello` and those rows still exist

### Requirement: Start context exposes scoped db url and schema
The object passed to plugin `start` MUST include `db.schema` equal to that plugin's Postgres schema name, `db.url` as a PostgreSQL connection string whose schema is that name, `db.migrate` as a boolean, and `root` as that plugin's directory. The host MUST NOT document `process.env.DATABASE_URL` as the plugin database API.

#### Scenario: Hello start sees plugin_hello
- **WHEN** hello `start` runs after a successful migrate
- **THEN** `db.schema` is `plugin_hello`, `db.url` targets schema `plugin_hello`, and `db.migrate` is true on that cold start

### Requirement: HelloCall row shape
The hello plugin Prisma model `HelloCall` MUST map to `plugin_hello.hello_calls` with required `id` string PK defaulting to cuid, required `roomId` string, required `messageId` string, required `userId` string, required `args` string defaulting to empty, and required `createdAt` datetime defaulting to now. It MUST index `roomId` and `createdAt`. It MUST NOT declare Prisma relations or foreign keys to host models. No `updatedAt`. No backfill.

#### Scenario: Fresh hello schema
- **WHEN** hello migrations are applied to a database that had no `plugin_hello`
- **THEN** `plugin_hello.hello_calls` has exactly those columns and indexes and contains no rows

#### Scenario: No host foreign keys
- **WHEN** a `HelloCall` row exists
- **THEN** it has no FK to `users`, `rooms`, or `messages`

### Requirement: Hello plugin migration is create-only with no data SQL
Hello's database change MUST be produced only by that plugin's Prisma create-only migration. The generated SQL MUST NOT be hand-edited. The migration MUST NOT insert, update, or delete rows.

#### Scenario: Empty hello_calls after migrate
- **WHEN** hello migrations are applied on an empty `plugin_hello`
- **THEN** `hello_calls` exists and has zero rows

### Requirement: Hello command persists a call
When command `hello` handles a slash invocation, hello MUST insert one `HelloCall` with that command's `roomId`, `messageId`, `userId`, and `args` (empty string when the remainder is empty) before sending the persona body. A persist failure MUST NOT persist the persona message.

#### Scenario: Slash hello writes a row
- **WHEN** a project member posts `/hello` in a `CHAT` room while hello is running
- **THEN** one `hello_calls` row exists with that room id, that member message id, that member user id, and empty `args`

#### Scenario: Args are stored
- **WHEN** a project member posts `/hello there` in a `CHAT` room while hello is running
- **THEN** the new `HelloCall.args` is `there`

### Requirement: Hello lists persisted calls
Hello MUST register session `GET /calls`. A signed-in caller MUST receive `200` JSON `{ data }` where `data` is at most 50 `HelloCall` objects newest `createdAt` first, each with `id`, `roomId`, `messageId`, `userId`, `args`, and `createdAt`. A missing session MUST receive `401` and the handler MUST NOT run.

#### Scenario: Caller reads calls
- **WHEN** a signed-in user GETs `/api/v1/ext/hello/calls` after one hello command
- **THEN** `data` has one object whose `messageId` is that command message id

#### Scenario: Anonymous calls rejected
- **WHEN** `GET /api/v1/ext/hello/calls` has no valid session
- **THEN** the system responds with `401` and hello does not read `hello_calls`

### Requirement: Hello proves command and send
The hello plugin MUST declare `persona.name` `Hello`, MUST set `storage` true, MUST call `runPrismaMigration` at the beginning of `start`, MUST keep session `GET /ping`, MUST register command `hello`, MUST persist a `HelloCall` for that invocation, MUST send a non-empty body to the command's room from that handle, and MUST expose session `GET /calls`.

#### Scenario: Hello command replies
- **WHEN** a project member posts `/hello` in a `CHAT` room while hello is running with a persona
- **THEN** the create response is that member's message and a later message in that room is authored by the hello persona

#### Scenario: Hello command is recorded
- **WHEN** a project member posts `/hello` in a `CHAT` room while hello is running
- **THEN** `GET /api/v1/ext/hello/calls` with that member's session includes a row for that message
