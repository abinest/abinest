# Proposal

## Why

First-party plugins have no persistent data of their own; AppCtx gives only log, route, command and `messages.send`. Hello cannot record `/hello` calls. Adding a model to the host `schema.prisma` ties the plugin to the core migration history; a plugin table in the same `public` also leads to core `migrate dev` drift.

## What Changes

- `plugin.json` gets an optional `storage` boolean (absent = `false`). No plugin model is written into the host `schema.prisma`. The plugin Prisma project (`prisma/schema.prisma`, `prisma.config.ts`, `prisma/migrations`) is required when `storage: true`.
- Tables live in the Postgres schema `plugin_<id>` (`-` → `_`). It does not collide with the core `_prisma_migrations`; there is no plugin table in `public`.
- Just before an enabled plugin with `storage: true` is `start`ed, the host runs `CREATE SCHEMA IF NOT EXISTS` (Prisma Client cannot express this) and passes `db.migrate: true`. Inside `start` the plugin runs `prisma migrate deploy` with the SDK `runPrismaMigration`. `storage` absent/`false` → no schema, `migrate: false`. A helper or schema create failure → start throws / no start, the API stays up. Hot reload passes `migrate: false`. Disable does not drop the schema.
- AppCtx `db: { url, schema, migrate }` and `root`. The host provides the connection string with the schema. The plugin sets up its own generated `PrismaClient` and `PrismaPg`. `process.env.DATABASE_URL` is not a plugin API.
- `abinest build` / `watch` first run `prisma generate` (`provider = "prisma-client"`, no OS query-engine). Create-only: `abinest migrate --create-only`. SQL is not written by hand.
- Hello proof: `"storage": true`, the `HelloCall` table. `/hello` writes one row (string `roomId` / `messageId` / `userId`, no core FK). A session `GET /calls` returns the latest records. The existing `/ping` and persona send stay.
- **Database:** No core Prisma model, no backfill. Hello's `HelloCall` fields and the `plugin_hello` schema are counted in the delta spec. design.md shows the host migrate/start flow with Mermaid.

Out of scope: KV, embedding into the core schema, uninstall/DROP SCHEMA, core FK / `tables.external`, a `PluginInstall` error column, panel, process-split RPC, runtime `PrismaPg` sharing.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `plugins`: Manifest `storage`, a plugin-specific Postgres schema + Prisma migrate/generate, AppCtx `db`, hello's `HelloCall` record and `GET /calls`.

## Impact

- `@abinest/plugin-sdk-server`: AppCtx `db` + `root`, manifest `storage`, `runPrismaMigration`.
- `@abinest/cli`: generate + `migrate --create-only`; adapter/`pg` esbuild external.
- `apps/api`: schema create before start; url/schema/migrate + root into ctx. No core migration.
- `plugins/hello`: the Prisma project, `HelloCall`, command persist, `GET /calls`, `@prisma/adapter-pg`.
- Bruno `bruno/plugins` hello-calls. No panel.
