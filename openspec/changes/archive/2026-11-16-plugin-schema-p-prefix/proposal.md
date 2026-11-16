## Why

The host names each plugin's Postgres schema `plugin_<id>`. The user wants the shorter `p_<id>` form, which also leaves more room under Postgres' 63-byte identifier limit.

## What Changes

- The host derives the plugin Postgres schema as `p_` plus the plugin id with each `-` replaced by `_` (`hello` -> `p_hello`, `my-bot` -> `p_my_bot`).
- The host-side schema validation pattern, `CREATE SCHEMA`, and the `db.schema` / `db.url` values handed to plugins all use the new name.
- **BREAKING**: A deployment that already has `plugin_<id>` schemas will get a fresh, empty `p_<id>` schema on next start; old schemas and rows are left untouched and orphaned. No rename or data copy runs (assumption: no production plugin data exists yet; confirm before merge).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugins`: the "Plugin tables use a dedicated Postgres schema" and "Plugin schema is created then migrated before start" requirements change the schema name from `plugin_<id>` to `p_<id>`.

## Impact

- `apps/api/src/plugins/plugin-schema.ts` (+ spec), `plugin-host.ts` consumers, and test fixtures using `plugin_hello` (`plugin-host.test.ts`, `plugin-worker.protocol.spec.ts`, `packages/plugin-sdk-server/src/run-prisma-migration.spec.ts`).
- Plugins read `db.schema` / `db.url` from the host, so the hello plugin needs no code change.
- Changeset for any published package whose behavior changes, if applicable.
