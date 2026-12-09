# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-plugin-room-events` from the latest `origin/main` and verify `git status` shows it as the current branch

## 2. Contracts

- [x] 2.1 Add `PLUGIN_EVENT_NAME_PATTERN` (1 to 64 characters, `^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$`) and a `pluginEventNameSchema` to the contracts plugins or realtime schema file, and verify with a spec in `packages/contracts/test/realtime/` that `card.moved` passes and `Card.Moved`, `card..moved`, `.moved`, an empty string and a 65-character name fail
- [x] 2.2 Add `pluginEventSchema` `{ type: "plugin.event", roomId, pluginId, event, data }` (`data` reuses `embedDataSchema`) to `realtime.schema.ts`, export its type, add it to `realtimeEventSchema`, and verify in the same spec that `realtimeEventSchema` parses a valid payload and rejects data over 4096 bytes; run `pnpm --filter @abinest/contracts build` and its tests

## 3. Server SDK and worker bridge

- [x] 3.1 Add `realtime.publish(input: { roomId; event; data }): Promise<void>` to `PluginAppCtx` in `plugin-sdk-server`, with a doc comment stating that only the plugin's own `PLUGIN` rooms are accepted and that `data` reaches every viewer of the room and is not stored. Verify that the package typecheck and tests pass
- [x] 3.2 Add `HostFns.publishRoomEvent` to `plugin-worker.protocol.ts` and map `realtime.publish` to it in `plugin-worker.entry.ts`. Verify with `apps/api/test/plugins/worker/plugin-worker.protocol.spec.ts` or the plugin host test that a worker call reaches the host function with the same input
- [x] 3.3 Add `PluginRoomEventGateway` (port with `configure` and `publish(pluginId, input)`) to `PluginHostModule`, and bind it in `PluginHost.createHostFns` with the caller's `pluginId` through `plainRejection`. Verify with a test that an unconfigured gateway rejects and a configured one receives the bound `pluginId`

## 4. Host publish service

- [x] 4.1 Add `RealtimePublisher.emitPluginEvent(event)` that emits on `room:<roomId>`, and verify in `apps/api/test/realtime/realtime.publisher.spec.ts` that it targets that channel only
- [x] 4.2 Create the `src/plugin-room-events/` module with `PluginRoomEventsService.publish(pluginId, input)`. It validates the name and data with contracts (`VALIDATION_FAILED`), loads the room with `prisma.room.findUnique` selecting `kind` and `pluginId`, and rejects a missing room or one owned by another plugin with `ROOM_NOT_FOUND` and a non-`PLUGIN` kind with `ROOM_KIND_INVALID`. Otherwise it calls `emitPluginEvent`. Verify with `apps/api/test/plugin-room-events/plugin-room-events.service.spec.ts`, covering every requirement scenario of "Plugin publishes an event to its own plugin room", "Publish accepts only the calling plugin's own plugin rooms", "Publish validates the event name" and "Publish data is a small unstored JSON object", including that a rejected publish emits nothing and an archived own room is accepted
- [x] 4.3 Import the new module in `PluginsModule` and configure `PluginRoomEventGateway` in `PluginsService` next to the embed gateway. Verify in `plugins.service.spec.ts` that the gateway forwards to the service
- [x] 4.4 Add an integration check to the plugin host test (`plugin-host.test.ts`) with a fixture plugin that calls `realtime.publish`. The call should resolve for its own room and reject for a chat room, and the publish should emit no message, unread or directory event. Verify with `pnpm --filter @abinest/api test:plugin-host`

## 5. Panel SDK

- [x] 5.1 Add `realtime: { on(roomId, event, handler): () => void; onReconnect(roomId, handler): () => void }` to `PanelPluginRuntimeCtx` in `plugin-sdk-panel`, with doc comments stating that `onReconnect` runs after every successful connect once that room's subscription is acknowledged, and that listeners are removed when the calling effect scope is disposed. Verify with a type test in `packages/plugin-sdk-panel/test/` and the package tests

## 6. Panel host

- [x] 6.1 Create `apps/panel/src/lib/plugin-realtime.ts` with `createRealtime(pluginId)`, `dispatch(event)` and `notifyReconnect(roomId)`. It filters by plugin, room and event name, removes listeners on `onScopeDispose` when a scope is active, and logs a handler throw or rejection without stopping other listeners. Verify with `apps/panel/test/lib/plugin-realtime.spec.ts`, covering the panel requirement scenarios for matching, filtering, manual removal, scope disposal, reconnect for the right room only, and a failing handler
- [x] 6.2 Pass `createRealtime` into `panel-plugin-loader` deps and put its result on each committed runtime context. Update the runtime context fixtures in the panel tests. Verify in `apps/panel/test/lib/panel-plugin-loader.spec.ts` that a committed context exposes `realtime` bound to its plugin id
- [x] 6.3 In `useRealtimeRooms`, send `plugin.event` to `dispatch`. Register an `onRealtimeConnect` listener, removed on unmount, that awaits `subscribeRoom` for the open room and calls `notifyReconnect(roomId)` only when it returns `true` and the route still shows that room. Verify with a unit test that a rejected subscription or a route change before the ack sends no signal, then run `pnpm --filter @abinest/panel test`

## 7. Verification

- [x] 7.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts --filter=@abinest/plugin-sdk-server --filter=@abinest/plugin-sdk-panel --filter=@abinest/api --filter=@abinest/panel` and confirm that every task passes

## 8. Changeset

- [x] 8.1 Add `.changeset/plugin-room-events.md` with minor bumps for `@abinest/contracts`, `@abinest/api`, `@abinest/panel`, `@abinest/plugin-sdk-server` and `@abinest/plugin-sdk-panel`, describing `realtime.publish`, `realtime.on`, `realtime.onReconnect` and the `plugin.event` event. Verify that `pnpm changeset status` lists those packages

## 9. Docs

- [x] 9.1 Update `abinest/docs`: add `plugins/server/realtime.md` (publish rules, own-room limit, name grammar, 4 KB data, no storage, privacy note) and `plugins/panel/realtime.md` (`on`, `onReconnect`, resync pattern, scope cleanup), and link both from the plugin docs sidebar and `plugins/overview.md`. Verify that the docs site builds

## 10. Pull request

- [x] 10.1 Commit the remaining work, push the branch, and open a pull request against `main`
