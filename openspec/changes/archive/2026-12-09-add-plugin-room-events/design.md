# Design

## Context

See proposal.md (Why). The pieces this change builds on already exist:

- **Realtime:** the `/rooms` Socket.IO namespace has `room:<roomId>` channels. A connection joins one only through `room.subscribe`, which runs `loadVisibleRoom`. That check already hides `PLUGIN` rooms of disabled or uninstalled plugins and rooms outside the caller's projects. `RealtimePublisher` emits on these channels after commits.
- **Embed publish:** `embeds.publish` follows the path worker → birpc `HostFns.publishEmbed` → `PluginHost.createHostFns` → `PluginEmbedGateway` (a port configured by `PluginsService`) → `PluginEmbedsService.publish` → `RealtimePublisher.emitPluginEmbedUpdated`. Data is validated with `embedDataSchema` (a JSON object of at most 4096 bytes) and not stored. This change follows the same path.
- **Panel socket:** `useRealtimeSocket` owns one socket. It parses every `event` with `realtimeEventSchema`, so an unknown `type` is dropped, and it exposes `onRealtimeEvent` and `onRealtimeConnect`. On every connect the socket re-subscribes the open room without waiting for the ack and then calls the `onRealtimeConnect` listeners, so a listener that needs the subscription must await `subscribeRoom` itself. `useRealtimeRooms.reconcileAfterConnect` runs once, on mount; reconnects reach other composables (calls, notifications, presence) through `onRealtimeConnect`. `subscribeRoom` resolves `true` only on a positive ack.
- **Panel plugins:** `panel-plugin-loader` builds each plugin's `PanelPluginRuntimeCtx` from injected deps (`createApi`, `i18n`, and so on). `PluginBoundary` provides it to slot, embed and room renderer components through `usePluginContext()`.

## Goals / Non-Goals

**Goals:**
- Reuse the existing room channel and subscription check. Add no new socket channel and no new authorization path.
- Keep the worker bundle free of contracts at runtime, and keep authoritative validation on the host.
- Let a plugin resync correctly after a reconnect without the host knowing anything about the plugin's state.

**Non-Goals:**
- A signal when the user switches rooms. A newly mounted renderer fetches its own initial state, as the host does for messages.
- Ordering or delivery guarantees beyond what Socket.IO already gives a single emitter.
- Changing `plugin.embed.updated` or routing it through the new path.

## Decisions

### D1. A new `plugin.event` realtime type, not a generalized embed event
`plugin.embed.updated` carries `embedId` and `kind`, and the panel stores its data per embed in `embedData`. Room events have no embed and no stored value. Reusing the embed type would force optional fields and branch logic into an existing consumer. A separate `pluginEventSchema` `{ type: "plugin.event", roomId, pluginId, event, data }` in `realtime.schema.ts` (`data` reuses `embedDataSchema`) keeps both simple. Older panels parse it as unknown and drop it.

### D2. Host-side ownership check through a gateway port
```mermaid
sequenceDiagram
    participant W as Plugin worker
    participant H as PluginHost (HostFns)
    participant G as PluginRoomEventGateway
    participant S as PluginRoomEventsService
    participant DB as Prisma (Room)
    participant R as RealtimePublisher
    participant C as Subscribed sockets (room:roomId)

    W->>H: publishRoomEvent({ roomId, event, data })
    H->>G: publish(pluginId, input)
    G->>S: publish(pluginId, input)
    S->>S: parse event name and data (contracts)
    alt invalid name or data
        S-->>W: reject VALIDATION_FAILED
    end
    S->>DB: room.findUnique({ id }, select kind, pluginId)
    alt missing room
        S-->>W: reject ROOM_NOT_FOUND
    else kind is not PLUGIN
        S-->>W: reject ROOM_KIND_INVALID
    else pluginId differs
        S-->>W: reject ROOM_NOT_FOUND
    end
    S->>R: emitPluginEvent({ type: "plugin.event", roomId, pluginId, event, data })
    R->>C: emit("event", payload)
    S-->>W: resolve
```
- The worker adds `realtime.publish` to the app context and forwards it as a new `HostFns.publishRoomEvent`. `PluginHost` binds `pluginId` and wraps the call in `plainRejection`, as it does for embeds. The plugin cannot choose `pluginId`.
- `PluginRoomEventGateway` lives in `PluginHostModule` and is configured in `PluginsService`, the same pattern as `PluginEmbedGateway`. With it, `PluginHostModule` does not import `RealtimeModule` or the room service. `PluginRoomEventsService` lives in a new `src/plugin-room-events/` feature module that imports `RealtimeModule`.
- Rejections reuse existing codes. Another plugin's room gets `ROOM_NOT_FOUND`, the same as a missing room, so a plugin cannot probe which rooms other plugins own. No new `ErrorCode` is added.
- No archived or enabled check is made. A stopped plugin cannot call publish. A disabled plugin's rooms already have no subscribers, because `room.subscribe` refuses them and disabling stops the worker.
- One indexed `findUnique` by primary key runs per publish. Nothing is cached, so a room's ownership is always read fresh.

Alternative considered: check ownership in the worker from the room types the plugin registered. Rejected because the worker does not know which rooms exist or who owns them.

### D3. Event name grammar
`PLUGIN_EVENT_NAME_PATTERN = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/`, 1 to 64 characters, in contracts. Dots let a plugin namespace its events (`card.moved`, `column.renamed`). The embed and room type pattern (`^[a-z][a-z0-9-]{0,31}$`) was rejected because it has no namespace separator. The worker does not validate the name. As with `roomKinds`, the worker bundle avoids loading contracts at runtime, and the host check is authoritative.

### D4. Panel listener registry injected into the loader
```mermaid
sequenceDiagram
    participant Sock as useRealtimeSocket
    participant Rooms as useRealtimeRooms
    participant Reg as plugin-realtime registry
    participant P as Plugin component (via usePluginContext)

    P->>Reg: realtime.on(roomId, "card.moved", fn)
    P->>Reg: realtime.onReconnect(roomId, resync)
    Sock-->>Rooms: event { type: "plugin.event", pluginId, roomId, event, data }
    Rooms->>Reg: dispatch(event)
    Reg->>P: fn(data) for matching pluginId, roomId, event
    Note over Sock,Rooms: socket connect (first or reconnect)
    Sock-->>Rooms: onRealtimeConnect
    Rooms->>Rooms: await subscribeRoom(activeRoomId)
    alt ack true and route still on that room
        Rooms->>Reg: notifyReconnect(activeRoomId)
        Reg->>P: resync() for every plugin listener of that room
    else rejected or route changed
        Rooms-->>Reg: nothing
    end
    Note over P: component unmount disposes its scope and removes both listeners
```
- A new panel module, `src/lib/plugin-realtime.ts`, holds listeners keyed by `pluginId`. It exposes `createRealtime(pluginId)`, which returns the SDK-facing `{ on, onReconnect }`, plus host-only `dispatch(event)` and `notifyReconnect(roomId)`. The loader receives `createRealtime` as a dep, the same way it receives `createApi`, so it stays free of socket singletons and stays testable.
- `useRealtimeRooms` sends `plugin.event` to `dispatch`, next to the existing `plugin.embed.updated` branch. It registers its own `onRealtimeConnect` listener, removed on unmount, that awaits `subscribeRoom` for the open room and calls `notifyReconnect(roomId)` only when that returns `true` and the route still shows that room. That is the only point where the subscription is known to be acknowledged. `reconcileAfterConnect` is left as it is.
- `on` and `onReconnect` call `getCurrentScope()`. When it is defined, they register `onScopeDispose(off)`. Called outside a scope, they rely on the returned `off`.
- Each handler call is wrapped in try/catch, and a returned promise gets a `.catch`. Failures are logged with the plugin id prefix, as `PluginBoundary` does. One plugin's error cannot break host handling or other listeners.

### D5. The first connect also signals
The connect listener runs on every connect, including the first. A plugin room opened from a deep link can mount and fetch over HTTP before the socket's first subscription is acknowledged, so it has the same gap as a reconnect. Firing on every connect makes a single `onReconnect` handler correct in both cases. The cost is one extra fetch at startup. The SDK doc comment says the handler runs after every successful connect, so the name does not mislead.

### D6. SDK surface
- Server: `PluginAppCtx.realtime: { publish(input: { roomId: string; event: string; data: Record<string, unknown> }): Promise<void> }`.
- Panel: `PanelPluginRuntimeCtx.realtime: { on(roomId, event, handler: (data: Readonly<Record<string, unknown>>) => unknown): () => void; onReconnect(roomId, handler: () => unknown): () => void }`. It goes on the runtime context, not the setup context, because listeners belong to mounted components and their rooms.
- Both changes are additive. One changeset bumps `@abinest/contracts`, `@abinest/api`, `@abinest/panel`, `@abinest/plugin-sdk-server` and `@abinest/plugin-sdk-panel` by a minor version.

## Risks / Trade-offs

- [A plugin floods a room with events] → There is no rate limit, the same as `embeds.publish`. Plugins are installed by admins and run as trusted code, and data is capped at 4 KB. Add a limit later if a real plugin needs one.
- [A plugin puts private data in `data`] → Every viewer of the room receives it. The SDK doc comment and the docs page say that `data` must hold nothing a room viewer may not see, as for embeds.
- [Events sent between a renderer's initial HTTP fetch and the subscription ack after a room switch are lost] → This is the existing host behavior for messages and is out of scope (see Non-Goals). A later, additive `onSubscribed` hook can close the gap without changing this API.
- [With several API replicas and no Redis adapter, events reach only sockets on the publishing replica] → This is the same constraint as every other room event today. The Redis adapter already covers it.
- [Duplicate `room.subscribe` on connect (socket handler plus reconcile)] → This already happens today, and joining twice is idempotent. Signalling is tied only to the awaited call.

## Migration Plan

No database or configuration change. Ship API and panel together. An older panel drops the unknown event type. An older plugin that does not call `realtime` is unaffected. Rollback is a plain redeploy of the previous version.

## Manual verification

- Open a `PLUGIN` room of a plugin that publishes events in two browsers as two project members. A change made in one updates the other without a reload.
- Stop the API briefly while the room is open, then start it again. After the socket reconnects, the room body resyncs. Check that the plugin's `onReconnect` fired, for example in its own log output.
- Disable the plugin while the room is open in one browser. After the directory reloads, no further events arrive in that browser.
