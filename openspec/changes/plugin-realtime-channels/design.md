# Design

## Context

See proposal.md (Why). The pieces this change builds on:

- **Registrations:** the worker collects routes, commands and room types during `start` and returns them from `WorkerFns.start` (`pluginRegistrationsSchema` in `plugin-worker.protocol.ts`, grammars inlined so the worker bundle does not load contracts). `PluginSupervisor.commit` registers them all or none, and `clearRegistrations` runs from `die()` on every stop or failure. Handlers cross as `handlerId`s and run through `PluginSupervisor.invoke`, which applies `PLUGIN_INVOKE_TIMEOUT_MS` (default 10 s) and rejects with `PLUGIN_TIMEOUT`.
- **Ports:** `PluginHostModule` reaches feature services through small ports configured by `PluginsService` (`PluginEmbedGateway`, `PluginRoomEventGateway`, `PluginLookupGateway`). `PluginRoomTypesModule` holds a registry outside the host so other modules can read it.
- **Realtime:** `RoomsGateway` (`/rooms` namespace) authenticates the `sid` cookie on connect and keeps only `userId`, `sessionId` and `rawToken` on the socket. `room.subscribe` runs `loadVisibleRoom`, joins `room:<id>`, then checks again so a removal between check and join does not leave the socket subscribed. `RealtimePublisher.removeUserFromRoom` makes a user's sockets leave a room channel; today only group participant removal calls it. The Redis adapter, when enabled, makes `fetchSockets`, `socketsLeave` and `RemoteSocket.join/leave/emit` cluster-wide (Socket.IO 4.8.4).
- **Panel:** `useRealtimeSocket` owns one socket, parses `event` payloads with `realtimeEventSchema` (unknown types are dropped) and offers `onRealtimeEvent` and `onRealtimeConnect`. `lib/plugin-realtime.ts` is a listener registry keyed by plugin, room and event; `lib/embed-data-store.ts` keeps the last embed data per embed for `EmbedContent.vue`. `panel-plugin-loader` builds each plugin's runtime context from injected deps.
- No plugin in this repository uses `realtime.publish`, `realtime.on` or `embeds.publish`. The room events API is unreleased; `.changeset/plugin-room-events.md` is still pending.

## Goals / Non-Goals

**Goals:**
- Registering a channel looks and fails like registering a route.
- `RealtimeModule` stays free of plugin imports and `PluginHostModule` stays free of realtime imports.
- The host can always find and evict a plugin's sockets, also for keys it never saw.

**Non-Goals:**
- Presence, client-to-server channel messages, rate limits and an `embed` scope.
- Evicting sockets when a project member is removed. Room channels do not do this today either.
- Delivery or ordering guarantees beyond a single Socket.IO emitter.

## Decisions

### D1. Channels are a fourth registration kind, `authorize` is a handler
`registerChannel` adds `{ name, scope?, roomKinds?, authorizeHandlerId? }` to a new `channels` list in `PluginRegistrations`. `authorize` is registered with the same handler table as route `handle`, so the host calls it through `PluginSupervisor.invoke` and inherits its timeout and error handling. `commit` registers channels in a new `PluginChannelRegistry` together with the rest, and `clearRegistrations` clears it.

- Grammars are inlined in `pluginRegistrationsSchema` with `Assert<Equal<...>>` guards, as for room types. The host validates the rules that span fields (unique name, `roomKinds` only with `scope`, `authorize` required without `scope`) in the registry, so a bad channel fails `start` like a bad route.
- `PluginChannelRegistry` lives in its own `PluginChannelRegistryModule`, like `PluginRoomTypesModule`. A registry entry holds `authorize?: (ctx) => Promise<unknown>`, a closure over `invoke`, so the registry does not know about supervisors.

Alternative: a new `WorkerFns.authorize`. Rejected because `invoke` already dispatches handlers with a deadline.

### D2. Channel names carry the full address
```
plugin:<pluginId>:<name>:<roomId>:<key>     empty segment for a missing roomId or key
plugin-index:<pluginId>                    joined once per socket and plugin
```
`pluginId`, `name`, `roomId` (`^[A-Za-z0-9_-]{1,64}$` in the subscribe schema) and `key` contain no `:`, so a name splits back into its parts. `key` has at least one character, so an empty segment cannot be confused with a key. Helpers live in `src/realtime/plugin-channel-names.ts`.

This lets the host evict without knowing which keys exist: it reads `socket.rooms` and filters by prefix or by the `roomId` segment.

Alternative: track instances in a host map. Rejected because the state would need sharing across replicas, and Socket.IO already holds it.

### D3. Subscribe: the gateway joins, a port decides
```mermaid
sequenceDiagram
    participant P as Panel hub
    participant G as RoomsGateway
    participant A as PluginChannelAccess (port in RealtimeModule)
    participant S as PluginChannelsService
    participant Sess as SessionsService
    participant Reg as PluginChannelRegistry
    participant DB as loadVisibleRoom
    participant W as Plugin worker (invoke)

    P->>G: plugin.channel.subscribe { pluginId, channel, roomId?, key? }
    G->>G: parse with contracts schema (invalid -> denied)
    G->>A: decide(rawToken, input)
    A->>S: decide(rawToken, input)
    S->>Sess: authenticate(rawToken, slideIdle false)
    alt session invalid
        S-->>G: denied
    end
    S->>Reg: get(pluginId, channel)
    alt plugin not running or channel unknown
        S-->>G: unavailable
    end
    S->>S: target matches scope (roomId / key rules)
    opt scope room
        S->>DB: loadVisibleRoom(userId, roomId)
        S->>S: roomKinds and PLUGIN room owner == pluginId
    end
    opt authorize registered
        S->>W: authorize({ user, room, key })
        W-->>S: result (only true grants; throw or timeout denies)
    end
    S-->>G: ok
    G->>G: join plugin:<pid>:<name>:<roomId>:<key> and plugin-index:<pid>
    opt scope room
        G->>DB: canSee(userId, roomId) again, leave and deny if lost
    end
    G-->>P: ack { ok: true } or { ok: false, reason }
```
- `PluginChannelAccess` is an injectable port in `RealtimeModule`, configured by the new `PluginChannelsModule` on init, the same pattern as the plugin host ports. `RealtimeModule` keeps no plugin import.
- The session is authenticated again on each channel subscribe. That proves the session is still valid and gives `authorize` the same `AuthUser` (`userId`, `email`, `role`) that route handlers get. The socket keeps only `rawToken`, so nothing goes stale.
- The room passed to `authorize` is built with the same mapping as route `req.room`.
- Refusals keep only two reasons, `denied` and `unavailable`. A room the user cannot see is `denied`, the same as an `authorize` refusal, so the reason does not reveal which rooms exist.
- `plugin.channel.unsubscribe` leaves the instance channel. The index channel stays; it is only a lookup set.

### D4. Publish, kick and close go through a host port
```mermaid
sequenceDiagram
    participant W as Plugin worker
    participant H as PluginHost (HostFns)
    participant Port as PluginChannelGateway (port in PluginHostModule)
    participant S as PluginChannelsService
    participant R as RealtimePublisher
    participant C as Sockets (cluster)

    W->>H: publishChannel / kickChannel / closeChannel
    H->>Port: pluginId bound by host
    Port->>S: validate registered channel, target, event, data
    alt publish
        S->>R: emitPluginChannelEvent
        R->>C: to(instance).emit("event", plugin.channel.event)
    else kick
        S->>R: kickFromPluginChannel(instance, userId)
        R->>C: in(instance).fetchSockets(), for userId: emit ended(kicked), leave
    else close
        S->>R: closePluginChannel(instance)
        R->>C: to(instance).emit(ended(closed)), in(instance).socketsLeave
    end
    S-->>W: resolve (or reject with the host error)
```
- Publish makes no database read. Access is enforced when a user subscribes, and a publish to an instance nobody may join reaches nobody.
- `PluginChannelGateway` replaces `PluginRoomEventGateway` and also carries `evict(pluginId)` (D5). `HostFns.publishEmbed` and `publishRoomEvent` are removed; `publishChannel`, `kickChannel` and `closeChannel` are added. `PluginEmbedGateway` keeps only `create`.
- Data uses the 65536-byte schema, moved from `embedDataSchema` in `message.schema.ts` to `pluginEventDataSchema` in `realtime.schema.ts`. The event name schema stays.

### D5. Eviction reads socket rooms
```mermaid
flowchart TD
    A["RoomsService removes group participant"] --> B["RealtimePublisher.removeUserFromRoom(userId, roomId)"]
    B --> C["in(user:id).socketsLeave(room:roomId) (unchanged)"]
    B --> D["in(user:id).fetchSockets() (cluster)"]
    D --> E["for each socket: rooms whose roomId segment == roomId"]
    E --> F["emit plugin.channel.ended(revoked), leave"]

    G["PluginSupervisor.die() clears registrations"] --> H["PluginHost onExit -> PluginChannelGateway.evict(pluginId)"]
    H --> I["server.local.in(plugin-index:pid).fetchSockets()"]
    I --> J["for each socket: rooms with prefix plugin:pid:"]
    J --> K["emit plugin.channel.ended(unavailable), leave, leave index"]
```
- Room revocation runs as `void` with a logged catch inside `removeUserFromRoom`, so the existing ordering before the system message fan-out stays.
- Plugin eviction uses `server.local`. Each API process runs its own worker, and a worker that stops on one process must not end subscriptions served by another process. When an admin disables a plugin, every process stops its worker and evicts its own sockets. The registry is cleared before eviction, so a racing subscribe is already `unavailable`.

### D6. Panel hub with shared subscriptions
`lib/plugin-realtime.ts` is rewritten as `createPluginRealtimeHub({ subscribe, unsubscribe, log })`, with socket functions injected so it can be tested without a socket. `useRealtimeSocket` adds `subscribePluginChannel`, `unsubscribePluginChannel` and `onRealtimeDisconnect`.

```mermaid
stateDiagram-v2
    [*] --> joining: first handle opened
    joining --> joined: ack ok
    joining --> denied: ack denied
    joining --> unavailable: ack unavailable
    joined --> joining: socket disconnect
    joined --> kicked: ended kicked
    joined --> closed: ended closed
    joined --> revoked: ended revoked
    joined --> unavailable: ended unavailable
    denied --> [*]: last handle released
    kicked --> [*]: last handle released
    closed --> [*]: last handle released
    revoked --> [*]: last handle released
    unavailable --> [*]: last handle released
    joined --> [*]: last handle released (unsubscribe sent)
```
- One entry per plugin, name, `roomId` and `key`, with a reference count, one shared `status` ref and handler sets. `channel()` registers `onScopeDispose(release)` when a scope is active.
- On connect, every entry in `joining` is subscribed again; each ack `ok` runs that entry's `onReconnect` handlers. Firing on the first ack too covers the gap between a card's initial HTTP fetch and its subscription, the same reasoning as the earlier room events design.
- `useRealtimeRooms` drops its `plugin.event`, `plugin.embed.updated` and reconnect branches and attaches the hub on mount. `embed-data-store.ts` and the `data` prop of `EmbedContent.vue` and `PanelEmbedRendererProps` are removed.
- The loader dep `createRealtime(pluginId)` now returns `{ channel }`.

### D7. SDK surface
- Server: `PluginAppCtx.realtime: { registerChannel(def: PluginChannelDefinition): void; publish(input): Promise<void>; kick(input): Promise<void>; close(input): Promise<void> }`, with `PluginChannelDefinition { name; scope?: "room"; roomKinds?; authorize?(ctx: PluginChannelAuthorizeCtx): unknown }` and `PluginChannelAuthorizeCtx { user: AuthUser; room: PluginReqRoom | null; key: string | null }`. `embeds.publish` is removed.
- Panel: `PanelPluginRealtime { channel(name, target: { roomId?: string; key?: string }): PanelPluginChannel }`, with `PanelPluginChannel { readonly status: Readonly<Ref<PanelPluginChannelStatus>>; on(event, handler): () => void; onReconnect(handler): () => void; release(): void }`.
- One changeset replaces `.changeset/plugin-room-events.md`. It bumps the same five packages by a minor version (0.x) and lists the removals as breaking with their migration.

## Risks / Trade-offs

- [Many subscriptions or a slow `authorize` load the worker] → No rate limit (Non-Goals). Shared handles keep a room's cards at one subscription. `authorize` is bounded by `PLUGIN_INVOKE_TIMEOUT_MS`, and the handle stays `joining` until then.
- [A kick between `authorize` and the join leaves the user subscribed] → Accepted. Room scope is checked again after the join; `authorize` is not, to avoid a second worker call. The plugin can kick again, and the next reconnect runs `authorize` again.
- [A removed project member keeps receiving room-scoped events until reconnect] → Same gap as room channels today (Non-Goals). Revocation covers every place the host already evicts.
- [In development, a plugin reload ends its channels with `unavailable`, and the panel does not resubscribe by itself] → The plugin's panel code reloads as well; components that open a new handle subscribe again.
- [Without the Redis adapter on several replicas, events reach only the publishing process] → Same constraint as every room event today.
- [Plugins written against `embeds.publish` or the room events API break] → The room events API was never released. The changeset and docs give the channel migration for embeds.

## Migration Plan

No database or configuration change. Ship API, panel and SDK packages together; the API serves the panel, so they move in step. An older panel drops the new event types, and its embed cards lose live data until it reloads. Rollback is a plain redeploy of the previous version. Update `abinest/docs` (`plugins/server/realtime.md`, `plugins/server/embeds.md`, `plugins/panel/realtime.md`, `plugins/panel/embeds.md`) in the same release.

## Manual verification

- With a test plugin that registers `cards` (`scope: "room"`, `roomKinds: ["CHAT", "GROUP"]`), open a chat room with several of its cards in two browsers as two members. An update made in one shows in the other, and the network panel shows one `plugin.channel.subscribe` per browser for that room.
- With a test plugin that registers an unscoped `session` channel whose `authorize` allows only invited users, an uninvited user sees `denied`. Kicking an invited user changes only that user's state; closing the session changes everyone's.
- Remove a member from a group while a room-scoped card channel is open for them. Their card stops updating and reports `revoked`.
- Stop the API while a channel is open, then start it again. The handle returns to `joined` and the plugin's `onReconnect` runs.
- Disable the plugin while its channel is open. The handle reports `unavailable`.
