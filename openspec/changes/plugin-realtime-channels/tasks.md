# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/plugin-realtime-channels` from the latest `origin/main` and verify `git status` shows it checked out with a clean tree

## 2. Contracts

- [x] 2.1 In `packages/contracts/src/realtime/realtime.schema.ts`, add the channel name (`^[a-z][a-z0-9-]{0,31}$`), key (`^[A-Za-z0-9_-]{1,128}$`) and room id (`^[A-Za-z0-9_-]{1,64}$`) grammars, `pluginEventDataSchema` with `PLUGIN_EVENT_DATA_MAX_BYTES` (moved from `embedDataSchema` / `EMBED_DATA_MAX_BYTES` in `message.schema.ts`), the `plugin.channel.subscribe` / `plugin.channel.unsubscribe` payload and ack schemas (`{ ok: true }` or `{ ok: false, reason: "denied" | "unavailable" }`), and `plugin.channel.event` / `plugin.channel.ended` (`kicked`, `closed`, `revoked`, `unavailable`) in `realtimeEventSchema`; verify `pnpm --filter @abinest/contracts typecheck` passes
- [x] 2.2 Remove `pluginEventSchema` (`plugin.event`), `plugin.embed.updated` and `embedDataSchema` / `EMBED_DATA_MAX_BYTES` from contracts and their exports; verify no reference remains with `git grep -nE "plugin\.embed\.updated|\"plugin\.event\"|embedDataSchema|EMBED_DATA_MAX_BYTES" packages/contracts`
- [x] 2.3 Replace `packages/contracts/test/realtime/plugin-event.spec.ts` with `plugin-channel.spec.ts` (grammars, 65536-byte UTF-8 limit at and over the bound, null `roomId`/`key`, ack and ended reasons) and drop the data cases from `test/messages/message-embed.spec.ts`; verify `pnpm --filter @abinest/contracts test` passes

## 3. Server SDK and worker protocol

- [x] 3.1 In `packages/plugin-sdk-server/src/types.ts`, add `PluginChannelDefinition`, `PluginChannelAuthorizeCtx`, `PluginChannelTarget` and `realtime.registerChannel` / `publish` / `kick` / `close` with doc comments for the plugin author (privacy of `data`, only `true` grants, kick before revoking access in plugin data), and remove `embeds.publish` and the old `realtime.publish`; verify `pnpm --filter @abinest/plugin-sdk-server typecheck` passes
- [x] 3.2 In `plugin-worker.protocol.ts`, add the `channels` list (`name`, `scope`, `roomKinds`, `authorizeHandlerId`) to `pluginRegistrationsSchema` with inlined grammars and `Assert<Equal<...>>` guards, replace `HostFns.publishEmbed` / `publishRoomEvent` with `publishChannel` / `kickChannel` / `closeChannel`; verify `apps/api/test/plugins/worker/plugin-worker.protocol.spec.ts` covers a valid channel, a bad name and a duplicate name and passes
- [x] 3.3 In `plugin-worker.entry.ts`, collect `registerChannel` calls during `start` (registering `authorize` in the handler table), throw on a call after `start`, forward `publish` / `kick` / `close` to the new host functions and drop `embeds.publish`; verify the plugin host suite (`test:plugin-host`, `apps/api/test/plugins/plugin-host.test.ts`) covers late registration throwing and passes

## 4. Channel registry and supervisor

- [x] 4.1 Add `PluginChannelRegistry` and `PluginChannelRegistryModule` in `apps/api/src/plugins/` (register, get, clear per plugin; reject duplicate names, `roomKinds` without `scope`, unscoped channels without `authorize`); verify a new `apps/api/test/plugins/plugin-channel-registry.spec.ts` covers each rule and passes
- [x] 4.2 Register channels in `PluginSupervisor.commit` (with `authorize` as a closure over `invoke`) and clear them in `clearRegistrations`; verify `plugin-host.test.ts` covers "bad channel rejects routes too" and channels being gone after the worker dies, and passes

## 5. Realtime layer

- [x] 5.1 Add `apps/api/src/realtime/plugin-channel-names.ts` (instance name with empty segments, index name, parser); verify `apps/api/test/realtime/plugin-channel-names.spec.ts` round-trips names with and without `roomId` / `key` and rejects foreign names
- [x] 5.2 Add to `RealtimePublisher`: `emitPluginChannelEvent`, `kickFromPluginChannel`, `closePluginChannel`, revocation of room-scoped instances inside `removeUserFromRoom` (cluster `fetchSockets` on the user channel, `void` with a logged catch) and local eviction by plugin through the index channel (`server.local`); remove `emitPluginEmbedUpdated` and `emitPluginEvent`; verify `realtime.publisher.spec.ts` covers kick, close, revoke (only matching `roomId`, unscoped untouched) and local eviction, and passes
- [x] 5.3 Add the `PluginChannelAccess` port to `RealtimeModule` and the `plugin.channel.subscribe` / `plugin.channel.unsubscribe` handlers to `RoomsGateway` (parse, ask the port, join instance and index channels, re-check room scope after the join); verify `rooms.gateway.spec.ts` covers ok, `denied`, `unavailable`, an unconfigured port and the post-join re-check, and passes

## 6. Plugin channels service and host wiring

- [x] 6.1 Add `src/plugin-channels/` (`PluginChannelsService`, `PluginChannelsModule` importing `RealtimeModule` and `PluginChannelRegistryModule`) implementing the subscribe decision (session re-authentication, registry lookup, target rules, `loadVisibleRoom`, `roomKinds`, `PLUGIN` room owner, `authorize` with strict `true`) and publish / kick / close validation, and configuring `PluginChannelAccess` on init; verify `apps/api/test/plugin-channels/plugin-channels.service.spec.ts` covers every scenario of the `plugin-realtime-channels` spec that the service owns and passes
- [x] 6.2 Replace `PluginRoomEventGateway` with `PluginChannelGateway` (publish, kick, close, evict) in `PluginHostModule`, bind `pluginId` in `PluginHost.createHostFns`, call `evict(pluginId)` from the supervisor `onExit`, and configure the gateway in `PluginsService`; verify `plugin-host.test.ts` covers publish rejecting for an unregistered channel and eviction on exit, and passes
- [x] 6.3 Delete `src/plugin-room-events/` and its tests, remove `PluginEmbedsService.publish` and `PluginEmbedGateway.publish` with their tests, and register `PluginChannelsModule` in the app module; verify `git grep -nE "publishEmbed|publishRoomEvent|PluginRoomEvent|plugin-room-events" apps/api` returns nothing and `pnpm --filter @abinest/api test` passes

## 7. Panel SDK and panel

- [x] 7.1 In `packages/plugin-sdk-panel/src/types.ts`, replace `PanelPluginRealtime` with `channel(name, target)` returning `PanelPluginChannel` (`status`, `on`, `onReconnect`, `release`) and remove `data` from `PanelEmbedRendererProps`; verify `pnpm --filter @abinest/plugin-sdk-panel typecheck` passes
- [x] 7.2 Add `subscribePluginChannel`, `unsubscribePluginChannel` and `onRealtimeDisconnect` to `useRealtimeSocket.ts`; verify `pnpm --filter @abinest/panel typecheck` passes
- [x] 7.3 Rewrite `apps/panel/src/lib/plugin-realtime.ts` as the channel hub (shared reference-counted entries, status transitions, resubscribe of `joining` entries on connect, `onReconnect` on every ack, ended handling, scope release, handler isolation); verify `apps/panel/test/lib/plugin-realtime.spec.ts` covers every panel scenario of the `plugin-realtime-channels` spec and passes
- [x] 7.4 Attach the hub in `useRealtimeRooms.ts` and remove its `plugin.event`, `plugin.embed.updated` and reconnect-notify branches; switch `panel-plugin-loader.ts` to the new `createRealtime`; remove `embed-data-store.ts`, its test and the `data` prop in `EmbedContent.vue`; verify `panel-plugin-loader.spec.ts` passes and `git grep -nE "embedData|plugin\.embed\.updated" apps/panel/src` returns nothing

## 8. Changeset

- [x] 8.1 Replace `.changeset/plugin-room-events.md` with `.changeset/plugin-realtime-channels.md` (minor for `@abinest/contracts`, `@abinest/api`, `@abinest/panel`, `@abinest/plugin-sdk-server`, `@abinest/plugin-sdk-panel`), describing channels and marking the `embeds.publish` and embed `data` removals as breaking with their migration; verify the file exists and the old one is gone

## 9. Verification

- [x] 9.1 Run `pnpm exec turbo run lint typecheck test build` for the touched packages and verify every task succeeds
- [x] 9.2 Run `openspec validate plugin-realtime-channels` and verify the change is valid

## 10. Documentation

- [x] 10.1 Update `abinest/docs`: rewrite `plugins/server/realtime.md` (registration, scope and `authorize`, targets, publish / kick / close, revocation and plugin stop, 65536-byte unstored data, privacy, and per-user delivery: the user id as `key` with `authorize: ({ user, key }) => key === user.userId`, noting that a room-scoped channel without that check lets any room member subscribe to another user's key) and `plugins/panel/realtime.md` (`channel`, statuses, `on`, `onReconnect`, `release`, shared subscriptions, and that a handle opened on an already joined channel gets no `onReconnect` for the past), and in `plugins/server/embeds.md` and `plugins/panel/embeds.md` replace `embeds.publish` and the `data` prop with the room-scoped card channel pattern; verify no page in `abinest/docs` mentions `embeds.publish`, `realtime.on(` or the renderer `data` prop

## 11. Pull request

- [x] 11.1 Commit the remaining work, push the branch, and open a pull request against `main`
