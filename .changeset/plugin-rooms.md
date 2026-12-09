---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
"@abinest/plugin-sdk-server": minor
"@abinest/plugin-sdk-panel": minor
---

Plugins can add their own kind of room to workspaces.

- **Breaking:** `PanelRoomKind` in `@abinest/plugin-sdk-panel` gains `PLUGIN`. A plugin that handles every kind must handle it.
- A plugin declares a room type with `app.rooms.registerType` and draws it with `ctx.rooms.registerRenderer`. Project admins create these rooms while the plugin is running.
- Plugin rooms have no messages or calls. They are hidden while the plugin is disabled or uninstalled, and come back when it is installed and enabled again.
- New `GET /api/v1/plugins/room-types`, and a new `PLUGIN_ROOM_TYPE_UNAVAILABLE` error code.
- Room, directory and search room items carry `plugin`.
- Plugin routes receive `req.room.plugin`. A `room` route without `roomKinds` also receives plugin rooms.
- Upgrading runs one database migration. It adds a room kind and two columns, and changes no existing rows.
