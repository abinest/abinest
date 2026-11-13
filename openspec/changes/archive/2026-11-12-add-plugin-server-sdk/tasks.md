# Tasks

## 1. Workspace cleanup

- [x] 1.1 Add `plugins/*` to `pnpm-workspace.yaml`. Remove leftover `packages/plugin-contracts` if present. Rewrite leftover `packages/plugin-sdk-server` and `packages/plugin-cli` in later tasks rather than keeping their RPC/UI APIs. Verify `pnpm-workspace.yaml` lists `plugins/*` and no workspace package is named `@abinest/plugin-contracts`.

## 2. Schema

- [x] 2.1 Add Prisma `PluginInstall` mapped to `plugin_installs` as required in `specs/plugins/spec.md` (`id` cuid, unique `pluginId` `VarChar(64)`, `enabled` default true, `createdAt`, `updatedAt`). Do not add version, checksum, runtime status, User FK, enums, or other indexes. Verify `schema.prisma` matches that spec and `User` has no plugin relation.
- [x] 2.2 Produce the database change only through `pnpm --filter @abinest/api db:create-migration -- --name add_plugin_installs` and regenerate the client. Do not hand-edit SQL, apply the migration, or backfill. Verify the new migration folder exists, SQL is generated-only with no data DML, and `pnpm --filter @abinest/api db:generate` exposes `pluginInstall`.

## 3. Contracts

- [x] 3.1 Add `PLUGIN_NOT_FOUND` to the shared error-code enum. Add `pluginInstallItemSchema` (`pluginId`, `enabled`, `running`, `version` nullable string), `{ data }` list envelope without cursor pagination, and `.strict()` `{ enabled: boolean }` patch schema. Export them from existing barrels. Verify Zod accepts a hello list item and a `{ enabled: false }` patch, and rejects extra patch fields and a missing `enabled`.
- [x] 3.2 Verify `pnpm --filter @abinest/contracts typecheck` passes.

## 4. SDK

- [x] 4.1 Create or replace `@abinest/plugin-sdk-server` as a `workspace:*` library (`tsc` like `@abinest/logger`) exporting `definePlugin`, strict `plugin.json` Zod (`id` + `version` only), and AppCtx / ReqCtx / register types from the spec. Verify `definePlugin` unit tests accept `{ start }`, accept optional `stop`, and reject extra keys; manifest tests accept `{ id: "hello", version: "0.0.1" }` and reject `Hello`, extra fields, and prerelease versions.
- [x] 4.2 Implement host helpers in the same package: route registry (static path rules, duplicate `method`+`path` fails), AppCtx `log`/`pluginId`/`version`/`routes.register`, load of `dist/index.js` default export. Verify unit tests for invalid paths (`..`, `/api`, `:id`, trailing slash), duplicate register, and `public` on POST rejected.

## 5. CLI

- [x] 5.1 Create or replace `@abinest/plugin-cli` with bin `plugin-cli` and `build`: parse `plugin.json`, require folder name equals `id`, esbuild-bundle `src/index.ts` to ESM `dist/index.js` with `@abinest/plugin-sdk-server` external. Add esbuild via the package manager. Verify a fixture plugin with valid manifest emits `dist/index.js` and a mismatched folder/`id` exits non-zero without writing a misleading bundle.

## 6. Hello plugin

- [x] 6.1 Add `plugins/hello` (`@abinest/plugin-hello`, private) with `plugin.json` `{ "id": "hello", "version": "0.0.1" }` and `start` registering session `GET /ping` returning `{ userId: req.auth.user.userId }`. Verify `plugin-cli build` from that directory produces `dist/index.js` whose default export has `start`.

## 7. API host

- [x] 7.1 Add optional `PLUGINS_DIR` to the env schema (default resolve `cwd/../../plugins`). Always import `PluginsModule` from `AppModule` (no feature flag). Wire `@abinest/plugin-sdk-server` on `@abinest/api`. Verify env tests still pass with the default and with an override path.
- [x] 7.2 Implement boot reconcile: scan immediate children of `PLUGINS_DIR`, skip invalid/mismatched manifests without crashing, `prisma.pluginInstall.upsert` by `pluginId` (insert `enabled` true; keep existing `enabled`), then `start` enabled plugins that have `dist/index.js`. Use Prisma Client only. Verify unit/integration tests: first boot inserts enabled hello, existing `enabled` false stays false and does not `start`, thrown `start` leaves the API up.
- [x] 7.3 Add `@Public()` `PluginGatewayController` under `/ext/:pluginId` catch-all. Dispatch from the in-memory map through prefix `/api/v1`, CSRF, and the global exception filter. Session routes call `SessionService.authenticate` and pass `AuthUser` on `ReqCtx`; missing session is `401` before `handle`. Public GET passes `user` null. Successful `handle` returns `200` JSON (`undefined`/`null` → `{}`); throws become `500` `problem+json` without leaking `detail`. Verify integration tests: signed-in GET `/api/v1/ext/hello/ping` returns `{ userId }`, anonymous ping is `401`, `/api/v1/ping` is not hello, and a public GET fixture runs unauthenticated.
- [x] 7.4 Add `@Roles("ADMIN")` `GET /plugins` and `PATCH /plugins/:pluginId`. List uses `findMany` plus in-memory `running` and on-disk version. PATCH `update`s `enabled`, `start`/`stop` without restarting the process, is idempotent on the same boolean, returns the list item shape, and uses `404` `PLUGIN_NOT_FOUND` when the row is missing. `stop` must clear that plugin's routes and ignore a thrown `stop`. Verify tests: admin list includes running hello, USER list/patch are `403` `AUTH_INSUFFICIENT_ROLE`, unauthenticated is `401`, unknown id is `404` `PLUGIN_NOT_FOUND`, disable then ping is not handled, re-enable serves ping again without a second start when already running.

## 8. Bruno

- [x] 8.1 Replace leftover `bruno/plugins/*` with folder plus requests for admin list, admin patch enable/disable, list/patch forbidden and unauthorized, unknown id, hello ping authenticated, and hello ping unauthorized. Verify each new or changed endpoint in this change has a matching `.bru` and install/catalog leftovers are gone.

## 9. Quality gates

- [x] 9.1 Confirm no `$queryRaw` / `$executeRaw` was added. Verify the diff uses only Prisma Client query APIs for plugin install reads/writes.
- [x] 9.2 Run `pnpm lint`, `pnpm typecheck`, and `pnpm test`; fix introduced failures and verify SDK, CLI, hello build, boot, gateway, and admin plugin tests pass.
- [x] 9.3 Run `pnpm build` and verify contracts, SDK, CLI, hello, Prisma generation, and Nest compilation succeed without applying the migration.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
