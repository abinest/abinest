---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

An admin can remove a plugin whose folder is gone from the plugins page, instead of deleting its row in the database.

- A `plugin_installs` row outlives its folder, for example when `PLUGINS_DIR` points at a local checkout and is later switched back. Such a plugin was shown as Local, with no way to remove it.
- `GET /api/v1/plugins`, and the install, update, enable and disable responses, add `install.present`: `true` when `PLUGINS_DIR` has an entry for the plugin, `false` when it has none. A symbolic link counts as present.
- `DELETE /api/v1/plugins/:pluginId` now works on a plugin whose folder is gone, whatever its `source`, with or without `purgeData`. The bot user, its messages and its files are kept, as with any uninstall. A plugin whose folder exists keeps the earlier rule, and update still answers `409` with `PLUGIN_NOT_MANAGED` for a plugin that is not from the registry.
- The plugins page shows such a plugin as Missing, in the group that needs attention, with Uninstall and, when the registry has a compatible release, Install. A registry plugin whose folder was deleted is Missing too, not Failed to start.
- No database migration.
