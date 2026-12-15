---
"@abinest/api": patch
---

A plugin that runs from `PLUGINS_DIR` shows its own icon, screenshots and changelog on the plugins page, so an author can preview the listing before a release.

- For a plugin with `source` `LOCAL`, `listing.iconUrl`, `screenshotUrls` and `changelogUrl` now point at `icon.png`, the first eight `.png` or `.webp` files of `screenshots/` in name order, and `CHANGELOG.md` in the plugin's folder. They were always empty before.
- `GET /api/v1/plugins/:pluginId/listing/icon`, `.../listing/screenshots/:position` and `.../listing/changelog` read those files for such a plugin and no longer need the registry. The same type and size checks apply, and the files are sent with `Cache-Control: private, no-cache`.
- A plugin installed from the registry, or not installed, is unchanged.
- No database migration.
