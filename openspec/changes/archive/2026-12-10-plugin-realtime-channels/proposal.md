# Proposal

## Why

Every plugin gets `realtime.publish` and `embeds.publish` by default, but both only reach everyone viewing one room: `realtime.publish` only works in the plugin's own `PLUGIN` room, and `embeds.publish` goes to every viewer of the embed's room. A plugin cannot open a live channel for something it owns, such as an estimation session with invited participants, and it cannot decide who may listen. Plugins should register the channels they need, the same way they register routes, and the host should check access before anyone receives an event.

## What Changes

- **BREAKING** Remove `app.realtime.publish({ roomId, event, data })` from the server SDK and `realtime.on(roomId, ...)` / `realtime.onReconnect(roomId, ...)` from the panel SDK. Remove the `plugin.event` realtime event. This API has not been released yet; its pending changeset is replaced.
- **BREAKING** Remove `app.embeds.publish(kind, ref, data)`, the `plugin.embed.updated` realtime event, and the `data` prop of panel embed renderers. A card that needs live data subscribes to a room-scoped channel itself. `embeds.create` and `<plugin:{id}>` tokens do not change.
- New server SDK `app.realtime.registerChannel({ name, scope?, roomKinds?, authorize? })`, callable only during `start` and committed with routes, commands and room types.
- A channel instance is addressed by `{ roomId?, key? }`. With `scope: "room"`, `roomId` is required and `key` is optional, so one room can hold several instances, such as one per session. Without a scope, only `key` is given and `authorize` is required.
- Subscription access is checked in three layers: the host checks the session, the plugin and the channel; for `scope: "room"` the host also checks room visibility and room kind; the plugin's `authorize` decides last.
- New server SDK `app.realtime.publish({ channel, roomId?, key?, event, data })`, `app.realtime.kick({ channel, roomId?, key?, userId })` and `app.realtime.close({ channel, roomId?, key? })`. `data` stays a JSON object of at most 65536 bytes. The host does not store or replay it.
- When the host removes a user from a room, it also removes that user from every room-scoped plugin channel of that room. When a plugin stops on an API process, the host removes that process's connections from all of the plugin's channels.
- New panel SDK `realtime.channel(name, { roomId?, key? })` returns a handle with a reactive `status`, `on(event, handler)` and `onReconnect(handler)`. Handles for the same channel share one subscription, which is renewed after every socket reconnect and released with the last handle or its Vue effect scope.
- New realtime events `plugin.channel.event` and `plugin.channel.ended`, and new socket messages `plugin.channel.subscribe` and `plugin.channel.unsubscribe`, in `@abinest/contracts`.
- No database change.

## Capabilities

### New Capabilities
- `plugin-realtime-channels`: plugin-registered realtime channels: registration, addressing, layered subscription access, publish, kick, close, host-side eviction and the panel channel handle.

### Modified Capabilities
- `plugin-room-events`: every requirement is removed; plugin room events become room-scoped channels.
- `plugin-message-content`: the live embed data requirement is removed and embed renderers no longer receive `data`.
- `plugins`: the worker context exposes `realtime.registerChannel`, `realtime.publish`, `realtime.kick` and `realtime.close` instead of `embeds.publish`, and channels join the atomic registration commit.

## Impact

- **Contracts:** `realtime.schema.ts` loses `plugin.event` and `plugin.embed.updated` and gains the channel events, socket messages and grammars; `message.schema.ts` loses the embed data schema, which moves to the realtime schema as the plugin event data schema.
- **API:** new `src/plugin-channels/` feature module and channel registry; `rooms.gateway.ts` handles the channel socket messages; `RealtimePublisher` gains channel emit and eviction; the worker protocol, worker entry, `PluginSupervisor`, `PluginHost` and `PluginsService` handle channel registrations, `authorize` invocation and eviction on exit. `src/plugin-room-events/`, `PluginRoomEventGateway`, `PluginEmbedsService.publish` and the `publishEmbed` / `publishRoomEvent` host functions are removed.
- **Panel:** `lib/plugin-realtime.ts` is rewritten as a channel hub; `lib/embed-data-store.ts` is removed; `EmbedContent.vue`, `useRealtimeRooms.ts` and `panel-plugin-loader.ts` change.
- **SDKs:** `@abinest/plugin-sdk-server` and `@abinest/plugin-sdk-panel` change their public types; one changeset replaces `.changeset/plugin-room-events.md`.
- **Docs (`abinest/docs`):** `plugins/server/realtime.md`, `plugins/server/embeds.md`, `plugins/panel/realtime.md` and `plugins/panel/embeds.md`.
- No database migration, no environment variable, no Bruno change (no HTTP endpoint changes).
