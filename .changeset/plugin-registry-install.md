---
"@abinest/contracts": minor
"@abinest/api": minor
---

**Breaking:** admins can install plugins from the plugin registry at runtime.

- `GET /api/v1/plugins` now lists installed plugins and the plugins in the registry together. The response is `{ registry: { available }, data }`, and each item is `{ pluginId, install, registry }`: `install` is `{ enabled, running, version }` or null, and `registry` is `{ repository, latestVersion, releases }` or null. When the registry cannot be read, the list still returns the installed plugins with `registry.available` false. `PATCH /api/v1/plugins/:pluginId` returns the same item shape.
- New `POST /api/v1/plugins` with `{ pluginId, version? }`. Without `version` it installs the newest compatible release that is not a prerelease. The archive is checked against its SHA-256 and validated before it is moved into the plugins directory. The plugin is then enabled and started.
- New optional env: `PLUGIN_REGISTRY_REPO` (default `abinest/plugin-registry`), `PLUGIN_REGISTRY_TOKEN`, and `PLUGIN_REGISTRY_CACHE_TTL_SECONDS` (default 300, `0` disables the cache).
- `PLUGINS_DIR` now defaults to `data/plugins` under the `@abinest/api` package root (`/app/data/plugins` in the image) instead of `../../plugins` from the working directory. Boot creates the directory and fails when it is not writable. The image declares `/app/data` as a volume.
- `@abinest/contracts` replaces `pluginInstallItemSchema` and `pluginInstallListSchema` with `pluginListItemSchema` and `pluginListSchema`. It also adds `installPluginSchema`, the registry schemas, and the `PLUGIN_NOT_IN_REGISTRY`, `PLUGIN_ALREADY_INSTALLED`, `PLUGIN_INCOMPATIBLE`, `PLUGIN_DOWNLOAD_FAILED`, `PLUGIN_ARCHIVE_INVALID` and `PLUGIN_REGISTRY_UNAVAILABLE` error codes.
