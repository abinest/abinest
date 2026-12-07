# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-plugin-rooms` from the latest `origin/main` and verify `git status` shows it checked out with a clean tree apart from this change's files

## 2. Database schema and migration

- [x] 2.1 In `apps/api/prisma/schema.prisma` add `PLUGIN` after `GROUP` in `RoomKind`, and add `pluginId String? @db.VarChar(64)`, `pluginRoomType String? @db.VarChar(32)` and `@@index([pluginId])` to `Room`, with no relation to `PluginInstall`; verify `pnpm --filter @abinest/api db:generate` succeeds
- [x] 2.2 Generate the migration with `pnpm --filter @abinest/api db:create-migration` (do not hand-edit it) and verify the SQL only adds the enum value, the two nullable columns and the index, with no data SQL, and that `db:deploy` applies it to a database that already has rooms

## 3. Contracts

- [x] 3.1 Add `PLUGIN` to `roomKindSchema` and `workspaceRoomKindSchema` in `packages/contracts/src/rooms/room.schema.ts`, and add a shared `plugin: { id, type } | null` field to the room read item, directory workspace room item and search room item schemas; verify `packages/contracts/test/rooms/room.schema.spec.ts` covers a `PLUGIN` item with `plugin` set and a `CHAT` item with `plugin` null
- [x] 3.2 Turn `createWorkspaceRoomSchema` into a discriminated union on `kind` whose `PLUGIN` branch requires `pluginId` and `pluginRoomType` (type grammar `^[a-z][a-z0-9-]{0,31}$`) and whose `ANNOUNCEMENT`/`CHAT` branches stay strict without them; verify contract tests reject `CHAT` with a `pluginId`, `PLUGIN` without `pluginRoomType`, and `PRIVATE`
- [x] 3.3 Add `pluginRoomTypeSchema` `{ pluginId, type }` and its list response schema under `packages/contracts/src/plugins`; verify `packages/contracts/test/plugins/plugin.schema.spec.ts` parses a valid list
- [x] 3.4 Add `PLUGIN_ROOM_TYPE_UNAVAILABLE` with HTTP status `409` to `packages/contracts/src/errors/error-code.ts`; verify `packages/contracts/test/errors/error-code.spec.ts` asserts the code and status, and `pnpm --filter @abinest/contracts build` succeeds

## 4. Server SDK, worker protocol and room type registry

- [x] 4.1 In `@abinest/plugin-sdk-server` add `app.rooms.registerType({ type })`, add `PLUGIN` to the room kind type, and add `plugin: { id, type } | null` to `PluginReqRoom`; verify `packages/plugin-sdk-server/test/define-plugin.spec.ts` covers a registration during `start` and a late call that throws
- [x] 4.2 In the worker (`apps/api/src/plugins/worker/plugin-worker.entry.ts`) collect room types during `start`, reject an invalid or duplicate type so `start` fails, and send them with routes and commands; extend `pluginRegistrationsSchema` with `roomTypes`, add `PLUGIN` to the wire `roomKinds` enum, and add an `Assert<Equal<...>>` for room types; verify `apps/api/test/plugins/worker/plugin-worker.protocol.spec.ts` covers valid, invalid (`Board`, `board_1`) and duplicate types
- [x] 4.3 Add `PluginRoomTypeRegistry` (`register`, `has`, `list` ordered by `pluginId` then `type`, `clear(pluginId)`) in a small module importable by both `plugins/` and `workspaces/`, without `plugins/` importing `workspaces/`; verify a unit spec in `apps/api/test/plugins/` covers ordering, the same type in two plugins, and `clear`
- [x] 4.4 Commit room types in `PluginSupervisor.commit` atomically with routes and commands, and clear them in `clearRegistrations`; verify `apps/api/test/plugins/plugin-host.test.ts` (`pnpm --filter @abinest/api test:plugin-host`) shows that a bad room type leaves no route registered and that stop drops the types
- [x] 4.5 Serve `GET /api/v1/plugins/room-types` from `plugin-ui.controller.ts` for signed-in `USER` and `ADMIN`; verify `apps/api/test/plugins/plugin-ui.http.spec.ts` covers a listed type, an absent type after stop, and `401` without a session

## 5. Plugin room visibility and room reads

- [x] 5.1 In `apps/api/src/rooms/room-access.ts` add `PLUGIN` to `WORKSPACE_ROOM_KINDS`, add `isPluginRoomVisible(db, room)` and `enabledPluginIds(db)` using the Prisma Client, and make `loadReadableRoom` and `loadVisibleRoom` return `ROOM_NOT_FOUND` for a plugin room whose install is missing or disabled; verify `apps/api/test/rooms/rooms.service.spec.ts` covers enabled, disabled, uninstalled, and enabled-but-not-running plugin rooms
- [x] 5.2 Map `plugin` on the room read (`rooms.mapper.ts`) and return empty `participants` and `customName` null for a `PLUGIN` room; verify `apps/api/test/rooms/rooms.mapper.spec.ts` covers a plugin room and a chat room with `plugin` null
- [x] 5.3 Confirm realtime subscribe in `apps/api/src/realtime/rooms.gateway.ts` rejects a hidden plugin room through the shared helper; verify `apps/api/test/realtime/rooms.gateway.spec.ts` covers the rejection

## 6. Workspace rooms and directory

- [x] 6.1 Replace the literal `["ANNOUNCEMENT", "CHAT"]` filters in `workspaces.service.ts` and `room-unread.ts` (`createWorkspaceParticipantsForMember`) with `WORKSPACE_ROOM_KINDS`; verify `apps/api/test/workspaces/workspaces.service.spec.ts` shows a new member gets participant rows on plugin rooms, including rooms of a disabled plugin
- [x] 6.2 Accept `kind: "PLUGIN"` in `WorkspacesService.createRoom`: check the pair with `PluginRoomTypeRegistry.has`, reject with `409` `PLUGIN_ROOM_TYPE_UNAVAILABLE`, store `pluginId`/`pluginRoomType`, append the position counting hidden plugin rooms, create participant rows, and return `plugin`; verify the workspaces spec covers a created plugin room, an unavailable type, a chat room with null plugin fields, and the hidden-room position case
- [x] 6.3 Split visible and hidden plugin rooms in `reorderRooms` (reject a hidden id with `422`, place hidden rooms after the submitted order in their earlier relative order) and return `ROOM_NOT_FOUND` for hidden plugin rooms in `archiveRoom`/`restoreRoom` while keeping plugin identity on archive; verify the workspaces spec covers the `[B, A]` + `H` scenario, a hidden id in the body, and archive and restore of a plugin room
- [x] 6.4 In `RoomsService.directory` load `enabledPluginIds` once per request, omit hidden plugin rooms, map `plugin`, and report `unreadCount` zero for `PLUGIN` rooms without counting them; verify `apps/api/test/rooms/rooms.service.spec.ts` covers a listed plugin room with zero unread and an omitted disabled one

## 7. No message stream in plugin rooms

- [ ] 7.1 Reject `PLUGIN` rooms with `409` `ROOM_KIND_INVALID` for message list and post, thread replies and mention candidates in `messages.service.ts` and `rooms.service.ts`; verify `apps/api/test/messages/messages.service.spec.ts` and `apps/api/test/rooms/rooms.service.spec.ts` cover list, post and mention search on a plugin room
- [x] 7.2 Confirm the call start guard in `calls.service.ts`, `PluginMessageGateway` (`messages.send`) and `plugin-embeds.service.ts` (`embeds.create`) reject a `PLUGIN` room; verify `apps/api/test/calls/calls.http.spec.ts`, `apps/api/test/plugins/plugin-message-gateway.spec.ts` and `apps/api/test/plugin-embeds/plugin-embeds.service.spec.ts` each cover a plugin room

## 8. Room scope for plugin routes

- [ ] 8.1 Accept `PLUGIN` in route `roomKinds` (`plugin-route-registry.ts`) and add `plugin` to `req.room` in `plugin-route-access.ts` without comparing it to the calling plugin; verify `apps/api/test/plugins/plugin-route-access.spec.ts` covers the own-room, another-plugin's-room and hidden-room scenarios, and `plugin-route-registry.spec.ts` accepts `["PLUGIN"]`

## 9. Search

- [ ] 9.1 Extend both room branches of the existing trigram query in `apps/api/src/search/search.service.ts` with the `PLUGIN` kind under project membership plus `EXISTS` on an enabled `plugin_installs` row, select `pluginId`/`pluginRoomType`, and map `plugin` on each item; verify `apps/api/test/search/search.service.spec.ts` covers a visible plugin room match and a hidden one excluded

## 10. Panel SDK

- [ ] 10.1 In `@abinest/plugin-sdk-panel` add `PLUGIN` to `PanelRoomKind`, add `ctx.rooms.registerRenderer({ type, label, icon, component })` with renderer and props types (`roomId`, `roomType`, `archived`), and export them; verify a type test in `packages/plugin-sdk-panel/test/` fails for a component whose props do not accept `roomId: string`, and `pnpm --filter @abinest/plugin-sdk-panel build` succeeds

## 11. Panel

- [ ] 11.1 Collect room renderers in `createSetupRegistrations` (`apps/panel/src/lib/panel-plugin-registry.ts`), validate the type grammar, the catalog `label` key and duplicates, and commit them with the other registrations keyed by `(pluginId, type)`; verify `apps/panel/test/lib/panel-plugin-registry.spec.ts` covers a committed renderer, an invalid type discarding the plugin's header slot, a duplicate type, and two plugins with the same type
- [ ] 11.2 Add the room types call to `apps/panel/src/api/plugins-ui.api.ts`, send `pluginId`/`pluginRoomType` from `workspaces.api.ts`, and offer in `DirectoryCreate.vue` only types that have both a server type and a loaded renderer, labeled with the renderer's translated label; verify the intersection with a unit test under `apps/panel/test/lib/` and that `pnpm --filter @abinest/panel typecheck` passes
- [ ] 11.3 Show the renderer icon and translated label on `PLUGIN` rows in `DirectoryRoomRow.vue`, with a generic plugin icon and locale label when no renderer is loaded; add the strings to `apps/panel/src/locales/en.ts` and `tr.ts`; verify panel typecheck and lint pass
- [ ] 11.4 Branch `RoomView.vue` on `kind === "PLUGIN"`: keep the host header and `room.header.actions` slot (passing `roomKind` `PLUGIN`), skip the message list, composer and call controls, and mount the renderer inside a `PluginBoundary` that falls back to a "this plugin is currently unavailable" placeholder, also used when no renderer is loaded; add the placeholder strings to both locales; verify `apps/panel/test/plugins/plugin-boundary.spec.ts` covers the fallback for a throwing component and panel typecheck passes

## 12. Bruno

- [ ] 12.1 Add `bruno/workspaces/create-plugin-room.bru` (kind `PLUGIN` with `pluginId`/`pluginRoomType`) and `bruno/plugins/room-types.bru`, following the existing request style; verify both files parse by opening the collection with the Bruno CLI or by matching the existing `.bru` structure

## 13. Integration checks

- [ ] 13.1 Add an integration spec under `apps/api/test/rooms/` that creates a plugin room against a registered type, then checks the directory, room read, search and message rejection while the plugin is enabled, after disable, after uninstall with `purgeData`, and after reinstall and enable; verify `pnpm --filter @abinest/api test:integration` passes
- [ ] 13.2 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/api --filter=@abinest/panel --filter=@abinest/contracts --filter=@abinest/plugin-sdk-server --filter=@abinest/plugin-sdk-panel` and verify every task passes

## 14. Docs

- [ ] 14.1 Update `abinest/docs` (`/Users/kutay.celebi/personal/abinest/docs`) and open a PR there: `plugins/server/define-plugin.md` (`app.rooms.registerType`), `plugins/server/routes.md` (`roomKinds` `PLUGIN`, `req.room.plugin`, existing room routes now receiving plugin rooms), a new `plugins/panel/rooms.md` for `ctx.rooms.registerRenderer` linked from `.vitepress/config.ts`, `plugins/panel/composer-actions.md` and `plugins/panel/embeds.md` where they list room kinds, and the "Workspaces and rooms" and "Plugins" sections of `guide/concepts.md`; verify the docs site builds

## 15. Changeset

- [ ] 15.1 Add `.changeset/plugin-rooms.md` with minor bumps for `@abinest/contracts`, `@abinest/api`, `@abinest/panel`, `@abinest/plugin-sdk-server` and `@abinest/plugin-sdk-panel`, naming the migration, the new endpoint and error code, and the breaking `PanelRoomKind` addition; verify `pnpm changeset status` lists those packages

## 16. Pull request

- [ ] 16.1 Commit the remaining work, push the branch, and open a pull request against `main`

## Workflow follow-up

- Do the manual checks in design.md's "Manual verification" section in a browser after implementation.
- Archive the change after the pull request is merged.
