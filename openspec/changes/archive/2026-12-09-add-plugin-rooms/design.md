# Design

## Context

See proposal.md for the motivation. Relevant state:

- Workspace rooms (`ANNOUNCEMENT`, `CHAT`) are created by `WorkspacesService.createRoom`. It writes one `RoomParticipant` cursor row per project member. `createWorkspaceParticipantsForMember` adds rows when a member joins and filters kinds explicitly.
- Room visibility is centralised in `rooms/room-access.ts` (`loadReadableRoom`). The directory (`RoomsService.directory`) and search (`SearchService`, raw trigram SQL) filter by kind lists of their own.
- Plugin registrations are collected in the worker and committed by `PluginSupervisor.commit` against `PluginRouteRegistry` and `PluginCommandRegistry`. The wire schema is `pluginRegistrationsSchema`, which inlines room kinds and checks against the SDK types with `Assert<Equal<...>>`.
- Host features reach plugins through host-owned ports (`PluginEmbedGateway`, `PluginMessageGateway`), so `apps/api/src/plugins` does not import feature modules.
- Panel plugin registrations are collected in `panel-plugin-registry.ts` (`createSetupRegistrations`) and committed together after `setup`.

## Goals / Non-Goals

**Goals:**
- Use one visibility rule for plugin rooms ("install row exists and is enabled") and apply it in the same places that enforce project membership.
- Keep the plugin host independent of the rooms and workspaces modules.
- Leave existing `ANNOUNCEMENT`, `CHAT`, `PRIVATE` and `GROUP` behaviour byte-for-byte unchanged.

**Non-Goals:**
- No live push into plugin rooms. Plugin bodies fetch through their own scoped routes.
- No `directory.changed` broadcast on plugin enable, disable or uninstall. The panel picks the change up on its next directory load, as plugin UI already does on the next page load.

## Decisions

### Flow

```mermaid
sequenceDiagram
    participant W as Plugin worker
    participant S as PluginSupervisor
    participant T as PluginRoomTypeRegistry
    participant API as Workspaces / Rooms / Search
    participant DB as Postgres
    participant P as Panel

    W->>S: registrations { routes, commands, roomTypes }
    S->>T: register(pluginId, type) (atomic with routes and commands)
    P->>API: GET /plugins/room-types
    API->>T: list()
    P->>P: intersect with loaded room renderers
    P->>API: POST workspaces/:ws/rooms { kind: PLUGIN, pluginId, pluginRoomType }
    API->>T: has(pluginId, type)?
    API->>DB: create Room + RoomParticipant rows
    P->>API: GET /directory, GET /rooms/:id
    API->>DB: rooms + enabled plugin_installs
    API-->>P: PLUGIN rooms of enabled plugins, with plugin { id, type }
    P->>P: RoomView: host header + renderer component or unavailable placeholder
    P->>API: /ext/:pluginId/... { roomId } (scope: room)
    API->>W: handle(req.room.plugin)
```

### Room type registry is a host-owned port
A new `PluginRoomTypeRegistry` provider (`has`, `list`, `register`, `clear(pluginId)`) is filled by `PluginSupervisor.commit` and cleared next to routes and commands in `clearRegistrations`. `WorkspacesModule` and the plugin UI controller read it. The registry lives in a small module that both sides import, the same way `PluginEmbedGateway` does, so `plugins/` never imports `workspaces/`.

*Alternative:* query `PluginHost.isRunning` and keep the types inside the supervisor. Rejected because create would then depend on the whole host, and the listing would need to iterate supervisors.

### Visibility check: one helper, three callers
`room-access.ts` gains `isPluginRoomVisible(db, room)` for single reads and `enabledPluginIds(db)` for list paths. `loadReadableRoom` returns `ROOM_NOT_FOUND` for a hidden plugin room. Room reads, realtime subscribe, room-scoped plugin routes, archive and restore, and mention candidates all go through it. The directory loads `enabledPluginIds` once per request and filters in memory. Reorder uses the same set to split the visible and hidden siblings.

Search already uses raw SQL for trigram similarity. The `PLUGIN` branch extends that query with `EXISTS (SELECT 1 FROM plugin_installs pi WHERE pi."pluginId" = r."pluginId" AND pi.enabled)`. The Prisma client cannot express trigram ordering, so this stays raw. It is a narrow extension of the existing statement.

*Alternative:* a `Room.hiddenAt`-style flag written on disable and uninstall. Rejected because it duplicates install state, needs a write path in the plugin admin flows and needs a backfill on reinstall.

### Visibility follows `enabled`, creation follows `running`
Hiding on worker crashes would make rooms flicker in and out of the directory. The `enabled` flag is the admin's intent. The registry ("running") gates only creation, because a type cannot be validated without a running plugin.

### `PLUGIN` joins the workspace room kind lists
`WORKSPACE_ROOM_KINDS` becomes `["ANNOUNCEMENT", "CHAT", "PLUGIN"]`. The literal kind filters in `createWorkspaceParticipantsForMember`, the directory mapper, reorder and archive move to that constant. Message, mention and call guards already allow only explicit kinds (`CHAT`/`GROUP`, `ANNOUNCEMENT`, `PRIVATE`/`GROUP`). The message list and post paths check the kind and reject `PLUGIN` with `ROOM_KIND_INVALID`. The mention candidates endpoint is left as it is for plugin rooms: it only lists people and writes nothing.

### Participant rows are kept for plugin rooms
The cursor rows are the per-user settings row, used for mute today and possibly a plugin badge later. Creating them keeps the create and join code free of special cases. `unreadCount` is reported as zero for `PLUGIN` rooms without running `countUnreadByRoom` for them.

### Scope does not check ownership
`resolveRoomScope` adds `plugin: { id, type } | null` to `req.room`. It does not compare `pluginId` with the calling plugin, so header actions and commands of one plugin keep working in another plugin's room. The wire `roomKinds` enum and `PluginReqRoom` gain `PLUGIN` and `plugin`. The `Assert<Equal>` checks catch drift.

### Panel registration mirrors embed renderers
`ctx.rooms.registerRenderer` is collected in `createSetupRegistrations` and committed with slots, actions, embed renderers and catalogs. The room kind picker uses `GET /plugins/room-types` intersected with loaded renderers. `RoomView` branches on `kind === "PLUGIN"`. It looks up the renderer by `(plugin.id, plugin.type)`, mounts it inside an error boundary that shares the "unavailable" placeholder, and renders no stream or composer.

### API shapes
- `createWorkspaceRoomSchema` becomes a discriminated union on `kind`. The `PLUGIN` branch requires `pluginId` and `pluginRoomType`; the other branches stay strict without them.
- Room, directory workspace room and search room items gain `plugin: { id, type } | null`.
- New contract `pluginRoomTypeSchema` `{ pluginId, type }` for `GET /api/v1/plugins/room-types`, served by the existing plugin UI controller next to `GET /plugins/ui`.

## Risks / Trade-offs

- [Existing room-scoped routes without `roomKinds` start receiving `PLUGIN` rooms] → Their `req.room.kind` is `PLUGIN` and `req.room.plugin` is set, so a route that assumes a chat room can tell the difference. The SDK changeset and the docs call this out.
- [Plugins that switch exhaustively over `PanelRoomKind` stop typechecking] → Marked breaking in the proposal. Ship it as a minor SDK bump with a changeset.
- [Hidden plugin rooms keep positions that admins cannot see] → Reorder moves them after the visible ones, so the dense invariant holds and re-enabled rooms reappear at the end.
- [Deleting a workspace or plugin room leaves plugin-side data] → Accepted. Plugins already own their data lifecycle the same way for embeds.
- [Each list request adds one `plugin_installs` query] → The table is tiny and read once per directory or search request.

## Migration Plan

1. Change `schema.prisma` (`RoomKind.PLUGIN`, `Room.pluginId`, `Room.pluginRoomType`, `@@index([pluginId])`) and generate the migration with `db:create-migration`. There is no data SQL.
2. Deploy API and panel together. Older panels never send `PLUGIN` and ignore the extra `plugin` field.
3. Rollback: no plugin room exists until an admin creates one. Rolling back with plugin rooms present requires deleting those rows before reverting the enum.

## Manual verification

- An admin sees a plugin room type in the add-room picker only while the plugin is running and its panel entry has loaded.
- The plugin room row shows the renderer icon, and the generic icon when the panel entry is missing.
- Opening the room shows the host header with plugin header actions and the plugin body, with no composer.
- After the plugin worker crashes, the room stays in the sidebar and opens to the unavailable placeholder.
- After the plugin is disabled or uninstalled, the room disappears from the sidebar and search on reload. After reinstall and enable it comes back.
- Light and dark themes look the same as the chat room rows.
