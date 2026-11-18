---
"@abinest/contracts": minor
"@abinest/api": minor
---

**Breaking:** admins can update and uninstall registry plugins at runtime.

- `install` in every plugin list item now has a required `source` (`REGISTRY` or `LOCAL`). Plugins installed from the registry are `REGISTRY`; plugins found in `PLUGINS_DIR` without an install row are `LOCAL`. A new migration adds `plugin_installs.source`, and every existing row becomes `LOCAL`, so a plugin that was installed from the registry earlier must be removed by hand and installed again before the API can update or uninstall it.
- New `POST /api/v1/plugins/:pluginId/update` (no body). It moves the plugin to the registry's newest compatible release, never to an older one. The release is verified while the current version keeps running; if the swap or the start fails, the previous files are put back and the plugin stays stopped. Database migrations that already ran are not rolled back.
- New `DELETE /api/v1/plugins/:pluginId` with optional `purgeData=true`. It stops the plugin and removes its folder and install row. The plugin's bot user, its messages and its files are always kept. With `purgeData=true` the plugin's `p_<id>` database schema is dropped as well, which cannot be undone.
- Update and uninstall refuse `LOCAL` plugins and plugin folders that are symbolic links with `PLUGIN_NOT_MANAGED`. Install, update, uninstall and enable/disable of one plugin no longer run at the same time; a second request answers `PLUGIN_BUSY`, except install, which keeps `PLUGIN_ALREADY_INSTALLED`. The dev file watcher skips a plugin while one of these runs.
- Installing a plugin again after an uninstall relinks its kept bot user instead of failing on the unique bot email.
- On boot, an update that stopped between its two folder renames is recovered from `PLUGINS_DIR/.staging`.
- `@abinest/contracts` adds `pluginInstallSourceSchema`, `uninstallPluginQuerySchema` and the `PLUGIN_NOT_MANAGED`, `PLUGIN_BUSY`, `PLUGIN_UP_TO_DATE` and `PLUGIN_UPDATE_FAILED` error codes.
