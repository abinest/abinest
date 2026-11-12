# Design: add-plugin-owned-tables

## Context

See proposal.md for motivation. Requirement text lives in `specs/plugins/spec.md`.

`PluginAppCtx` has `log`, `routes`, `commands`, `messages.send` — no database. Host Prisma is `apps/api/prisma` with `PluginInstall` only. Plugins are in-process first-party packages; `definePlugin` stays Nest/Prisma-host-free. Hello `/hello` sends a persona body and does not persist. `PluginsService.startIfPossible` checks `dist/index.js` then `PluginHost.start`. Development recycle calls `PluginHost.start` directly (no migrate). API image already ships `prisma` CLI (`docker-entrypoint.sh` runs core `migrate deploy`). Prisma 7 client is `provider = "prisma-client"` + `PrismaPg` (no OS query-engine in generate output). Schema engine remains in the host CLI.

Core `schema.prisma` is unchanged. HelloCall field list is in the delta spec, not here.

## Goals / Non-Goals

**Goals:**

- Host creates `plugin_<id>` and passes `{ url, schema, migrate }`. Plugin `start` applies migrations via SDK `runPrismaMigration` when `migrate` is true.
- Plugin authors construct `PrismaPg` + generated `PrismaClient`.
- Hello persists `/hello` and lists rows on session `GET /calls`.

**Non-Goals:**

- Host constructing `PrismaClient` or `PrismaPg`.
- Sharing one `pg.Pool` across plugins.
- Host spawning `migrate deploy` (plugin helper does it).
- Core `db:deploy` applying plugin SQL.

## Decisions

### Implementation overview

```mermaid
flowchart TD
  Boot[PluginsService.startIfPossible] --> Dist{"dist/index.js?"}
  Dist -->|no| Skip[log and return]
  Dist -->|yes| Store{"manifest.storage true?"}
  Store -->|no| Start
  Store -->|yes| Schema["CREATE SCHEMA IF NOT EXISTS plugin_hello"]
  Schema --> Start["PluginHost.start db.migrate true"]
  Start --> Deploy["hello runPrismaMigration"]
  Deploy -->|throw| Fail
  Deploy -->|ok| Client["hello new PrismaPg + PrismaClient"]
```

```mermaid
sequenceDiagram
  participant Member
  participant Api as MessagesService
  participant Host as PluginsService
  participant Hello
  participant Pgdb as plugin_hello

  Member->>Api: POST /hello
  Api->>Hello: command.handle
  Hello->>Pgdb: HelloCall.create
  Hello->>Api: messages.send
  Api-->>Member: 201 member message plus later persona
  Member->>Hello: GET /api/v1/ext/hello/calls
  Hello->>Pgdb: findMany take 50
  Hello-->>Member: 200 data
```

### Postgres schema per plugin, not public tables

Schema name: `plugin_` + `pluginId` with `-` → `_`, then assert `^plugin_[a-z][a-z0-9_]*$`. Hello is `plugin_hello`.

Prisma 7 cannot rename `_prisma_migrations`. Two Prisma projects on `public` collide and extra `public` tables make core `migrate dev --create-only` report drift or emit `DROP TABLE`. Isolated schema keeps core migrate blind to plugin tables.

Rejected: merge into `apps/api/prisma/schema.prisma`; prefix tables in `public`.

### Schema in `startIfPossible`; plugin migrates when `db.migrate` is true

`PluginsService.startIfPossible` (boot and PATCH enable) creates the schema then `host.start` with `db.migrate: true`. `PluginHost.reloadWatched` stop+starts with `db.migrate: false`. SDK `runPrismaMigration(app)` no-ops unless `app.db.migrate` is true, then spawns the API's `prisma` binary (`migrate deploy --config prisma.config.ts`, `cwd` = `app.root`, `env.DATABASE_URL` = scoped URL). That is where `_prisma_migrations` is created. Do not use `@prisma/migrate` internals.

Gate is `plugin.json` `storage === true`, not a `prisma/migrations` directory check. Omitted `storage` is false.

If `storage` is not true, skip DDL and pass `migrate: false`. If true:

1. `CREATE SCHEMA IF NOT EXISTS "<schema>"` — Prisma Client has no create-schema API (not find/create/update). Identifier comes only from the validated pluginId mapping, never from request bodies. Comment that constraint next to the tagged/unsafe execute.
2. Pass `{ url, schema, migrate: true }` and `root`. Hello calls `runPrismaMigration` first in `start`. A thrown helper is a thrown `start`.

Fail: catch, log, return (same as thrown `start`). Do not spawn from `docker-entrypoint.sh` (misses PATCH enable).

Rejected: inferring storage from a migrations folder (accidental SQL would create a schema). Rejected: host spawning deploy (plugin would still need a flag to skip recycle).

### AppCtx `db: { url, schema, migrate }`; plugin constructs the client

`PluginHost.start` takes the scoped triple and `root` and puts them on `PluginAppCtx`. Always pass db (even when `storage` is false) so the ctx shape is stable. Hello:

```ts
new PrismaClient({
  adapter: new PrismaPg({ connectionString: app.db.url, schema: app.db.schema }),
});
```

`$disconnect` in `stop`. Module-level client so routes/commands share one instance.

Rejected: host `import` of generated `PrismaClient` (path coupling, lost types). Rejected: plugin reads `process.env.DATABASE_URL` (hits `public`).

### Generate at `abitrack build`; create-only via `abitrack migrate`

Hello `prisma/schema.prisma`: `provider = "prisma-client"`, `moduleFormat = "esm"`, `output = "../src/generated/prisma"`, `schemas = ["plugin_hello"]`, `@@schema("plugin_hello")`. No `binaryTargets`. Generated JS is portable; gitignore `generated/`.

`abitrack build` / `watch`: if `prisma/schema.prisma` exists, run `prisma generate --config prisma.config.ts` then esbuild. `abitrack migrate --create-only --name <name>` wraps `prisma migrate dev --create-only` with the same scoped URL (local DATABASE_URL). SQL is not hand-written. Hello `prisma` CLI is a devDependency; runtime `migrate deploy` uses the API's CLI via `runPrismaMigration`.

esbuild `external` adds `@prisma/adapter-pg` and `pg` (same reason as `@app/plugin-sdk-server`). Hello runtime-depends on `@prisma/adapter-pg`. Generated client is bundled into `dist/index.js` so production does not need `src/generated`.

### Hello persist then send; GET /calls

Handle: `helloCall.create({ roomId, messageId, userId, args })` then `messages.send`. Create throw skips send. Send throw may leave the row (accepted). `GET /calls`: session, `findMany({ orderBy: { createdAt: "desc" }, take: 50 })` → `{ data }`. Bruno `hello-calls` + unauthorized twin. Ping unchanged.

## Risks / Trade-offs

- **[Risk]** Each plugin opens its own `pg.Pool`. → Mitigation: first-party, few plugins; accepted vs host-owned adapter.
- **[Risk]** `stop` omits `$disconnect`; hot reload leaks clients. → Mitigation: hello `stop` disconnects; first-party.
- **[Risk]** Two API replicas migrate the same plugin together. → Mitigation: Prisma `migrate deploy` advisory lock per schema.
- **[Risk]** `CREATE SCHEMA` / spawn CLI needs DDL rights the DML role might lack. → Mitigation: same role already runs core migrate-on-boot.
- **[Trade-off]** String `userId`/`roomId`/`messageId` without FK. Orphans on user delete. Required to keep plugin migrate off `public`.
- **[Trade-off]** `plugin_*` schemas survive core-only migrate; `migrate reset` of the API project may not drop them. Local hello tests must create/drop `plugin_hello` or reset the database.

## Migration Plan

1. No API create-only migration. Hello create-only SQL is committed under `plugins/hello/prisma/migrations`. Do not apply it in this change.
2. Deploy API + hello (`dist`, `prisma.config.ts`, `prisma/schema.prisma`, `prisma/migrations`). Next enable/boot creates `plugin_hello` and applies hello SQL, then `start`.
3. Rollback: revert the release. `plugin_hello` may remain unused. No backfill to reverse.

## Open Questions

None that change specs or tasks.

## Manual verification

Panel is unchanged. After API start with hello dist and migrations on disk: post `/hello` in a chat room, then session `GET /api/v1/ext/hello/calls` shows that message id. Disable hello; `plugin_hello.hello_calls` still has the row. Browser sign-off is not implementation work.
