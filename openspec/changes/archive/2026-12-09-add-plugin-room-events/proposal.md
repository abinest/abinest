# Proposal

## Why

Plugins can now own `PLUGIN` rooms (boards, dashboards), but their room bodies cannot update live. The only plugin push today is `embeds.publish`, which is tied to an embed card in a `CHAT` or `GROUP` room. A board cannot tell the people viewing it that a card moved, so they only see the change after reloading.

## What Changes

- Server SDK: a plugin can call `realtime.publish({ roomId, event, data })` to send an event to everyone currently subscribed to one of its own `PLUGIN` rooms. The host accepts only a `PLUGIN` room whose `pluginId` is the calling plugin. `event` follows a fixed name grammar. `data` is a JSON object of at most 4096 UTF-8 bytes. The host does not store `data` and does not replay it.
- Contracts: a new `plugin.event` realtime event `{ type, roomId, pluginId, event, data }`, sent on the existing room channel to connections that passed `room.subscribe`.
- Panel SDK: the runtime context gains `realtime.on(roomId, event, handler)`, which delivers only the calling plugin's events for that room, and `realtime.onReconnect(roomId, handler)`, which fires after a connect has re-subscribed that room as the active room and the server has acknowledged it. Both return an unsubscribe function and are removed automatically when the Vue effect scope that called them is disposed.
- Panel host: routes `plugin.event` to the right plugin's listeners. After its own reconnect reconciliation re-subscribes the active room, it signals reconnect listeners for that room.
- Out of scope: client-to-plugin socket messages (room-scoped HTTP routes stay the way in), targeting single users in a room, publishing to `CHAT`, `GROUP`, `PRIVATE` or `ANNOUNCEMENT` rooms, rate limiting, and any change to `embeds.publish` or `plugin.embed.updated`.
- No database change. Nothing persisted changes.

## Capabilities

### New Capabilities
- `plugin-room-events`: live, unstored events a plugin sends to the viewers of its own `PLUGIN` rooms, and how panel plugin code listens for them and recovers after a reconnect.

### Modified Capabilities
None. Room subscription, visibility and the existing reconnect reconciliation keep their current requirements. The new event rides on them without changing them.

## Impact

- `packages/contracts`: `realtime.schema.ts` adds `pluginEventSchema` to the realtime event union, plus the event-name pattern.
- `packages/plugin-sdk-server`: `PluginAppCtx.realtime.publish`. This is an additive SDK API change and needs a changeset.
- `packages/plugin-sdk-panel`: `PanelPluginRuntimeCtx.realtime` with `on` and `onReconnect`. This is an additive SDK API change and needs a changeset.
- `apps/api`: worker protocol `HostFns.publishRoomEvent`, worker entry, `PluginHost` host functions, a room-event gateway port configured by the plugins service, and `RealtimePublisher.emitPluginEvent`.
- `apps/panel`: `useRealtimeSocket` and `useRealtimeRooms` event and reconnect routing, plus `panel-plugin-loader` runtime context construction.
- Docs (`abinest/docs`): new or extended pages under `plugins/server/` and `plugins/panel/` that describe publishing and listening.
