---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/plugin-sdk-server": minor
---

Plugins can read users, projects, rooms and the people in them through the host.

- New lookups on the plugin context: `app.users.get` and `app.users.search`, `app.projects.get` and `app.projects.members`, `app.rooms.get` and `app.rooms.participants`. They only read.
- The lookups read as the plugin, not as the signed-in user: a plugin sees every user, including email addresses, and every project and its members. Check an id taken from a request before returning the result to a caller.
- Private rooms and the rooms of disabled or uninstalled plugins are out of reach.
- `members` and `participants` return cursor pages, 50 items by default and 100 at most.
- Plugin routes receive `req.room.projectId`, which is `null` for a room that belongs to no project.
- New `PluginUser`, `PluginMember`, `PluginProject`, `PluginRoom`, `PluginUserPage` and `PluginMemberPage` types.
- No database migration.
