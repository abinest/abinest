# Tasks

## 1. AppCtx db

- [x] 1.1 Add optional boolean `storage` to `pluginManifestSchema` (omit = false) and `PluginAppCtx.db` as `{ url: string; schema: string }` on `@abinest/plugin-sdk-server`. Keep `definePlugin` `.strict()` with only `start` / `stop`. Verify manifest tests accept `{ id, version }`, `{ storage: true }`, `{ storage: false }`, reject `storage: "yes"` and extra fields, and `definePlugin` still rejects extra keys.
- [x] 1.2 Pass `db` through `PluginHost.createAppCtx`. Verify a plugin-host unit test that `start` receives `db.schema` and `db.url` from the values given to `start`.

## 2. Bundler generate and create-only

- [x] 2.1 When `prisma/schema.prisma` exists, run `prisma generate --config prisma.config.ts` before esbuild in `abinest build` and `watch`. Skip generate when the file is absent. Externalize `@prisma/adapter-pg` and `pg`. Verify bundler tests: generate is invoked for a fixture with a schema, skipped without one, and the esbuild externals include those two packages.
- [x] 2.2 Add `abinest migrate --create-only --name <name>` that runs `prisma migrate dev --create-only` in the plugin cwd (scoped `DATABASE_URL` is the author's env; do not apply). Verify CLI usage text includes the command and a unit test rejects missing `--name` / unknown commands.

## 3. Hello Prisma project

- [x] 3.1 Set hello `plugin.json` `"storage": true` (keep persona). Add hello `prisma/schema.prisma` and `prisma.config.ts` for Postgres schema `plugin_hello`, generator `prisma-client` ESM output `src/generated/prisma`, model `HelloCall` exactly as `specs/plugins/spec.md` (cuid `id`, `roomId`, `messageId`, `userId`, `args` default `""`, `createdAt`, indexes, `@@map("hello_calls")`, `@@schema("plugin_hello")`, no FKs, no `updatedAt`). Add `@prisma/adapter-pg` as a hello dependency and `prisma` as a hello devDependency. Gitignore hello `src/generated`. Verify the schema file matches that spec, hello `plugin.json` has `storage` true, and hello `package.json` declares those deps.
- [x] 3.2 Produce hello SQL only through `abinest migrate --create-only --name add_hello_calls` from `plugins/hello`. Do not hand-edit SQL, apply it, or backfill. Verify the new `prisma/migrations` folder exists, SQL is generated-only with no data DML, and it targets `plugin_hello.hello_calls`.

## 4. Host migrate before start

- [x] 4.1 Add plugin schema name helper `plugin_` + pluginId with `-` → `_` and scoped URL (set `schema=` on `DATABASE_URL`). In `startIfPossible`, when manifest `storage` is true, `CREATE SCHEMA IF NOT EXISTS` then spawn the API `prisma migrate deploy --config <root>/prisma.config.ts` with that URL. Prisma Client cannot create a Postgres schema; keep a short comment on the execute. Verify unit tests: hello id maps to `plugin_hello`; a hyphenated id maps underscores; URL query `schema` is the plugin schema.
- [x] 4.2 Skip schema create when `storage` is omitted or false; when schema create throws, do not `start`, leave `enabled`, leave the API up. Pass `db.migrate` true on cold start and false on dist recycle. Always pass scoped `db` into `start`. Verify tests: `storage` false still starts with no schema; schema create throw skips start; a mocked watcher recycle passes `migrate` false; disable after a recorded row does not drop `plugin_hello` (no DROP SCHEMA in disable/stop).

## 5. Hello persist and list

- [x] 5.1 In hello `start`, construct `PrismaClient` with `PrismaPg({ connectionString: app.db.url, schema: app.db.schema })`. Keep `GET /ping`. On command `hello`, `helloCall.create` then `messages.send`; create throw must not send. `stop` `$disconnect`s. Verify hello unit tests (mocked client): create is called with roomId/messageId/userId/args before send; empty args; create reject skips send.
- [x] 5.2 Register session `GET /calls` returning `{ data }` of at most 50 calls newest `createdAt` first with `id`, `roomId`, `messageId`, `userId`, `args`, `createdAt`. Verify a session GET test returns that shape and an unauthenticated GET is `401` without reading the table (gateway/hello HTTP spec).
- [x] 5.3 Add Bruno `bruno/plugins/hello-calls.bru` and an unauthorized twin. Verify the files call `GET /api/v1/ext/hello/calls` with and without session.

## 6. Touched-package checks

- [x] 6.1 Confirm the only `$executeRaw` / `$executeRawUnsafe` added is plugin `CREATE SCHEMA IF NOT EXISTS` as designed. HelloCall reads/writes use that plugin's Prisma Client query API. Verify grep of the diff.
- [x] 6.2 Run lint, typecheck, tests, and builds for `@abinest/plugin-sdk-server`, `@abinest/cli`, `@abinest/plugin-hello`, and `@abinest/api`. Verify they pass for this change.

## Workflow follow-up

- Archive this change after the project's review requirements are satisfied.
- Verify the archived result.
