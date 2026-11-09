# Tasks

## 1. Host schema

- [ ] 1.1 Add Prisma `PluginInstall` (`plugin_installs`), `ProjectPluginDisable` (`project_plugin_disables`), and `PluginMigration` (`plugin_migrations`) plus optional `Message.pluginId` and `Message.pluginRef` (both null or both set, index on `pluginId`) exactly as `specs/plugins/spec.md`. Do not add poll models, a plugin enum, or an enabled-true table. Verify `schema.prisma` matches that spec.
- [ ] 1.2 Produce the host database change only through `pnpm --filter @app/api db:create-migration -- --name add_plugin_registry` and regenerate the client. Do not hand-edit SQL and do not backfill. Verify the new migration folder exists, SQL is generated-only, and `pnpm --filter @app/api db:generate` exposes the three models and the two message fields.

## 2. Contracts and packages

- [ ] 2.1 Add `PLUGIN_NOT_FOUND`, `PLUGIN_ALREADY_INSTALLED`, `PLUGIN_NOT_INSTALLED`, `PLUGIN_INACTIVE`, `POLL_NOT_FOUND`, and `POLL_OPTION_NOT_FOUND` to `ErrorCode` with statuses 404/409/409/409/404/404. Verify the enum and status map compile.
- [ ] 2.2 Add catalog/install/disable Zod schemas, `pluginId`/`pluginRef` (nullable pair) on `messageSchema`, `activePluginIds` on `roomSchema`, and `poll.updated` on `realtimeEventSchema`. Verify a markdown message with null pointers parses, a poll message requires both fields, and a room GET with `activePluginIds: ["poll"]` parses.
- [ ] 2.3 Create `@app/plugin-sdk` with the closed slot names `composer-actions` and `message-type` and the `register` types. Verify `pnpm --filter @app/plugin-sdk typecheck` passes.
- [ ] 2.4 Add workspace glob `packages/plugins/*`. Create `@app/plugin-poll` with `plugin.json` id `poll`, `prisma/schema.prisma` (`@@schema("plugin_poll")`), and `prisma/sql/001_init.sql` creating schema `plugin_poll` and the three tables in `specs/poll-plugin/spec.md` (FKs to `public.messages`, `public.rooms`, `public.users`). Hardcode the schema name in SQL; do not interpolate request input. Verify `pnpm --filter @app/plugin-poll typecheck` and that host `schema.prisma` still has no Poll model.

## 3. Plugins API

- [ ] 3.1 Add `PluginsService` using Prisma Client `findUnique` / `upsert` / `delete` for install and disable. Active = install row exists AND no disable row. Verify unit tests for default-on, disable, enable (delete disable), and that a new project has no disable row.
- [ ] 3.2 Add the SQL runner that applies not-yet-recorded first-party SQL files in filename order, writes `PluginMigration` via Prisma Client, and uses `$executeRaw` only for the committed constant `001_init.sql` as `design.md` states. Verify a first install records the filename checksum, a second install of the same id throws `PLUGIN_ALREADY_INSTALLED` without re-running SQL, and unknown ids throw `PLUGIN_NOT_FOUND`.
- [ ] 3.3 Add `GET /plugins`, `POST /plugins/:pluginId/install`, `DELETE /plugins/:pluginId/install` for platform `ADMIN`, and `GET|PATCH /projects/:slug/plugins` for membership admin. Verify tests for `403 AUTH_INSUFFICIENT_ROLE`, `403 PROJECT_INSUFFICIENT_ROLE`, `409 PLUGIN_NOT_INSTALLED`, uninstall `204` leaving schema rows, and `USER` forbidden on catalog.
- [ ] 3.4 Map `activePluginIds` on workspace room GET (`["poll"]` when active, `[]` when disabled or uninstalled) and `[]` on `PRIVATE`/`GROUP`. Verify mapper tests for those three cases.
- [ ] 3.5 Thread `pluginId`/`pluginRef` through message mappers and `message.created`. Verify a markdown message has nulls and a plugin message keeps both fields.
- [ ] 3.6 Add Bruno requests for catalog, install, uninstall, project list/patch, and unauthorized cases. Verify the collection documents `200`, `204`, `403`, `404`, and `409`.

## 4. Poll API

- [ ] 4.1 Register the poll Nest module only from `apps/api/src/plugins/first-party.ts` (not `AppModule` naming poll views). Add poll Prisma client usage for DML. Verify `AppModule` does not import `@app/plugin-poll` except via the plugins host module.
- [ ] 4.2 Add `MessagesService.createPluginChat` and `POST /rooms/:roomId/polls` that checks active, creates the message then poll rows, and deletes the message if the poll write fails. Verify tests for two-option create, `PLUGIN_INACTIVE`, `ROOM_KIND_INVALID` on private, `ROOM_ARCHIVED`, `422` on one option, and that a poll-write failure leaves no message.
- [ ] 4.3 Add `POST /polls/:id/votes` upserting `(poll_id, user_id)` via Prisma Client, `GET /polls/:id`, and `poll.updated` after commit. Verify first vote, vote change, `PLUGIN_INACTIVE` freeze, `POLL_NOT_FOUND` for a hidden room, and that a rejected vote emits no event.
- [ ] 4.4 Add Bruno poll create/get/vote examples. Verify the collection documents success and `PLUGIN_INACTIVE`.

## 5. Panel

- [ ] 5.1 Add `apps/panel/src/plugins/registry.ts` that imports `@app/plugin-poll/webapp` once and `PluginSlot`. Verify `RoomView.vue`, `MessageComposer.vue`, and `MessageStream.vue` do not import `@app/plugin-poll`.
- [ ] 5.2 Run the Impeccable workflow once this session against `UserMenu.vue`, read `apps/panel/PRODUCT.md` and `apps/panel/DESIGN.md`, then add the admin Plugins catalog at `/plugins` (`requiresRole: ADMIN`) with Install/Uninstall. Verify locale keys exist in `en.ts` and `tr.ts` and a `USER` route guard still redirects that path.
- [ ] 5.3 Run Impeccable context against `ProjectDetailView.vue` and add membership-admin `NSwitch` list for installed plugins (PATCH `{ enabled }`, busy until settle, in-flow `errors.*`, success toast). Verify the switches are omitted from the member view branch and `themeOverrides` is not added.
- [ ] 5.4 Register poll `composer-actions` and `message-type`. Wire Anket on the chat format row from `activePluginIds` and the poll card from `pluginId` in the stream. Verify unit tests that Anket is listed only when `poll` is in `activePluginIds` and that a message with null `pluginId` does not request a poll card.
- [ ] 5.5 Apply `poll.updated` to the poll query cache and include `pluginId`/`pluginRef` when upserting `message.created`. Verify a cache test that counts update in place for the matching poll id.

## 6. Quality gates

- [ ] 6.1 Confirm `$executeRaw` appears only in the plugin SQL runner for committed `001_init.sql`, and that install/disable/poll DML uses Prisma Client query APIs. Verify the diff matches `design.md`.
- [ ] 6.2 Run `pnpm lint`, `pnpm typecheck`, and `pnpm test`; fix introduced failures and verify plugin, poll, room mapper, and existing message tests still pass.
- [ ] 6.3 Run `pnpm build` and verify contracts, plugin-sdk, plugin-poll, Prisma generation, Nest compilation, and the panel bundle succeed without applying plugin SQL (host generate only).
