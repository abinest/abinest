# Spec Delta

## ADDED Requirements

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

### Requirement: Hot reload does not migrate
A development recycle that stops and starts a plugin because `dist/index.js` changed MUST pass `db.migrate` false and MUST NOT create a schema. The plugin MUST NOT apply migrations when `db.migrate` is false. Migrations MUST run only on boot start and on admin enable that starts a stopped plugin.

#### Scenario: Dist rebuild skips migrate
- **WHEN** hello is already running and its `dist/index.js` changes in development
- **THEN** hello is started again with `db.migrate` false and without applying plugin migrations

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

## MODIFIED Requirements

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

### Requirement: Hello proves command and send
The hello plugin MUST declare `persona.name` `Hello`, MUST set `storage` true, MUST call `runPrismaMigration` at the beginning of `start`, MUST keep session `GET /ping`, MUST register command `hello`, MUST persist a `HelloCall` for that invocation, MUST send a non-empty body to the command's room from that handle, and MUST expose session `GET /calls`.

#### Scenario: Hello command replies
- **WHEN** a project member posts `/hello` in a `CHAT` room while hello is running with a persona
- **THEN** the create response is that member's message and a later message in that room is authored by the hello persona

#### Scenario: Hello command is recorded
- **WHEN** a project member posts `/hello` in a `CHAT` room while hello is running
- **THEN** `GET /api/v1/ext/hello/calls` with that member's session includes a row for that message
