## MODIFIED Requirements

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
