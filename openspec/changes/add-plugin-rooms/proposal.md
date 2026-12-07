# Proposal

## Why

Plugins can only add things to rooms that already exist: messages, embed cards, a room header action or a composer action. A plugin that owns a whole surface, such as a board, a wiki or a dashboard, has nowhere to live in the directory. This change opens a new injection point: a plugin declares a room type, a project admin creates rooms of that type in a workspace, and the plugin renders the entire room body.

## What Changes

- New room kind `PLUGIN`. A plugin room lives in a workspace next to `ANNOUNCEMENT` and `CHAT` rooms and follows the same rules for visibility (project membership), slug, position, reorder, rename, archive, restore and delete.
- **Database work:** `RoomKind` gains `PLUGIN`. `Room` gains nullable `pluginId` and `pluginRoomType` columns that are set exactly when the kind is `PLUGIN`, with an index on `pluginId`. There is no relation to `PluginInstall`, so uninstalling never cascades into rooms. The change ships as a create-only migration with no backfill. The delta specs MUST list every schema and data change.
- Server SDK: `app.rooms.registerType({ type })` during `start`. Room types are committed atomically with routes and commands and exist only while the plugin runs.
- New signed-in endpoint lists the room types of running plugins, for the room creation dialog.
- Workspace room create accepts `kind: "PLUGIN"` with `pluginId` and `pluginRoomType`. The host rejects a type that no running plugin has registered.
- Plugin rooms get a `RoomParticipant` row for every project member, the same as chat rooms, so per-user state such as mute works for them.
- A plugin room has no message stream: no messages, composer, mentions, threads or calls. Message and call writes to it are rejected.
- Visibility follows the plugin install row. A plugin room whose plugin has no install row (uninstalled) or a disabled one is hidden from the directory, room reads, search, realtime subscription and room-scoped plugin routes. An enabled plugin whose worker is not running keeps its rooms listed.
- Uninstalling a plugin, with or without `purgeData`, keeps its rooms. They stay hidden until the plugin is installed and enabled again. With purged data the body is then empty.
- Room-scoped plugin routes may list `PLUGIN` in `roomKinds`. The host does not restrict a plugin to its own rooms. Instead `req.room` gains `plugin: { id, type }` for a plugin room and `null` otherwise, so the plugin can decide.
- Panel SDK: `rooms.registerRenderer({ type, label, icon, component })` during `setup`. The component receives `roomId`, `roomType` and `archived`.
- Panel: the "new room" flow offers the room types that have both a running server type and a loaded renderer. The room view keeps the host header (name, `room.header.actions`, admin actions) and mounts the plugin component as the whole body. When the renderer is missing, the panel bundle failed to load or the plugin is not running, the body shows a "this plugin is currently unavailable" placeholder.
- The panel SDK type for room kinds and the `room.header.actions` slot props gain `PLUGIN`. Plugins that switch exhaustively over room kinds must handle the new value. **BREAKING** for those plugins.

Non-goals: plugin-created rooms (only admins create them), participant-based plugin rooms outside workspaces, plugin-driven unread badges, realtime pushes into plugin rooms, notifying the plugin when its room is renamed, archived or deleted, and a manifest field for room types.

## Capabilities

### New Capabilities
- `plugin-rooms`: plugin room types. Covers server type registration, the room type listing, plugin room storage, visibility tied to the plugin install, the absence of a message stream, panel renderers, the body mount, and the unavailable placeholder.

### Modified Capabilities
- `workspace-rooms`: create, directory, member visibility, read-cursor participants, order, reorder, archive and restore extend from `ANNOUNCEMENT` and `CHAT` to `PLUGIN` rooms, with hidden plugin rooms left out of the directory and the reorder sibling set.
- `plugins`: registrations committed after `start` include room types. Room scope accepts `PLUGIN` rooms and exposes `req.room.plugin`.
- `plugin-panel-ui`: `room.header.actions` props accept `roomKind` `PLUGIN`. The panel SDK exports the room renderer types.
- `global-search`: room results include visible plugin rooms and exclude hidden ones.
- `panel-directory-shell`: the admin "add room" flow offers plugin room types, workspace room rows show plugin rooms, and the room view mounts the plugin body.

## Impact

- **API:** `apps/api/prisma/schema.prisma` and a new migration; `workspaces` (create, reorder, archive), `rooms` (directory, access, read), `room-unread` (participants for new members), `search`, `messages` and `calls` (kind guards), `realtime/rooms.gateway.ts` (subscribe), the `plugins` host (registry, worker protocol, room scope, room-types endpoint).
- **Contracts:** room kind and workspace room schemas, the directory schema, a new room-types response schema and a new error code for an unavailable room type.
- **SDKs:** `@abinest/plugin-sdk-server` (`rooms.registerType`, `PluginReqRoom.plugin`) and `@abinest/plugin-sdk-panel` (`rooms.registerRenderer`, `PanelRoomKind`). Both need changesets.
- **Panel:** room creation dialog, directory rows, `RoomView`, plugin loader.
- **Bruno:** room create request and the new room-types request.
- **Docs (`abinest/docs`):** plugin SDK pages (server and panel) and the room hierarchy concept page.
