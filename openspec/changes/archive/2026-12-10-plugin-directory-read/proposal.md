# Proposal

## Why

A plugin only ever sees bare user ids (`req.auth.user`, a command's `userId`, ids it stored itself) and a room id. It cannot read the host's `users`, `memberships` or `room_participants` tables, so it cannot show a name or avatar for a stored id, offer an assignee picker, or list who belongs to the project behind one of its rooms. Plugins such as boards and polls need this to be useful.

## What Changes

- Server SDK: the plugin start context gains read-only lookups that resolve through the host:
  - `users.get(ids)` and `users.search(query)`
  - `projects.get(projectId)` and `projects.members(projectId, page?)`
  - `rooms.get(roomId)` and `rooms.participants(roomId, page?)`, next to the existing `rooms.registerType`
- The lookups are app-wide: the worker reads as the plugin, not on behalf of a signed-in user. Registry plugins are reviewed before publication and local plugins are placed by the operator, so plugin code is trusted. The host still guards against plugin author mistakes:
  - `PRIVATE` rooms are out of reach: `rooms.get` returns `null` and `rooms.participants` rejects.
  - A `PLUGIN` room whose plugin is not installed and enabled is treated as missing.
- A user result carries `id`, `email`, `name`, `avatarUpdatedAt` and `bot`. A project member also carries its membership `role`. Search matches name or email case-insensitively, or an exact id, the same way people search does.
- `rooms.participants` returns the people who can see the room now: active participants for a `GROUP`, and the project's members for `CHAT`, `ANNOUNCEMENT` and `PLUGIN` rooms. Departed group participants are excluded.
- Member and participant lists are cursor pages with a default of 50 and a maximum of 100 items.
- A room result and the scoped route `req.room` both gain `projectId`, which is `null` for a room that belongs to no project (`GROUP`).
- Panel plugins get this data through the plugin's own routes. The panel SDK does not change, and no new host HTTP endpoint is added.
- Out of scope: lookups bound to the calling user's visibility, a manifest permission list, panel SDK lookups, writes of any kind, user presence or availability, and changes to people search.
- No database change. Nothing persisted changes.

## Capabilities

### New Capabilities
- `plugin-host-reads`: read-only lookups of users, projects, rooms and their members that a running plugin makes through the host, with the result shapes and the limits the host applies.

### Modified Capabilities
- `plugins`: the room-scope requirement adds `projectId` to `req.room`.

## Impact

- `packages/contracts`: input and result schemas for the lookups in the plugins domain schema file.
- `packages/plugin-sdk-server`: `PluginAppCtx.users`, `PluginAppCtx.projects`, `PluginAppCtx.rooms.get` and `.participants`, the result types, and `PluginReqRoom.projectId`. This is an additive SDK API change and needs a changeset.
- `apps/api`: new worker protocol host functions, the worker entry, `PluginHost.createHostFns`, a lookup gateway port configured by `PluginsService`, a new feature module that reads through Prisma Client, and `plugin-route-access.ts` for `req.room.projectId`.
- No REST endpoint changes, so no Bruno changes.
- Docs (`abinest/docs`): a new server SDK page for the lookups (shapes, limits, the `PRIVATE` exclusion, and the rule to take ids from `req.room` or the plugin's own data rather than an unchecked request body), and an update to the scoped routes page for `req.room.projectId`.
