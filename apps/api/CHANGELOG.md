# @abinest/api

## 0.2.0-next.0

### Minor Changes

- 38b37db: **Breaking:** message references use one inline token grammar, `<kind:id>`, and a plugin command runs only from a leading command token.

  - A user mention is stored as `<mention:userId>` and the everyone mention as `<mention:everyone>`. The old `@<user:id>` form and a literal `@everyone` are plain text now. Existing message bodies are not rewritten.
  - A plugin command runs only when the body starts with `<command:name>`, inserted from the new `/` popover at the start of the composer in `CHAT` and `GROUP` rooms. Typed `/name` is plain text. A leading command token that no running plugin registers, or one in another room kind, is rejected with `422` and `COMMAND_INVALID`. A command token elsewhere in a body renders as a chip and does nothing.
  - Tokens inside inline code and code blocks are ignored by the mention index, command dispatch and the renderer. Typed token-like text is stored escaped, so it never becomes a token.
  - New `GET /api/v1/rooms/:id/command/search` lists the registered commands for a room.
  - `@abinest/plugin-sdk-server`: `PluginCommand` has an optional `description` shown in the popover. Plugins that send mentions through `messages.send` must use `<mention:id>`.
  - `@abinest/contracts` adds `inlineTokens`, `extractInlineTokens`, `parseLeadingCommand`, `serializeInlineToken`, `INLINE_TOKEN_KINDS`, `EVERYONE_MENTION_ID`, `commandCandidatesQuerySchema`, `commandCandidatesSchema` and the `COMMAND_INVALID` error code. It removes `serializeUserMention`, `findMentionMatches` and `EVERYONE_MENTION_TOKEN`, and now depends on `markdown-it`.
  - Quoted-message rows, edit and quote banners and search results show a plain-text preview (markdown marks dropped, mentions as `@name`, commands as `/name`) instead of the raw first line. `@abinest/contracts` adds `messagePreview`.

- 525aaec: **Breaking:** admins can update and uninstall registry plugins at runtime.

  - `install` in every plugin list item now has a required `source` (`REGISTRY` or `LOCAL`). Plugins installed from the registry are `REGISTRY`; plugins found in `PLUGINS_DIR` without an install row are `LOCAL`. A new migration adds `plugin_installs.source`, and every existing row becomes `LOCAL`, so a plugin that was installed from the registry earlier must be removed by hand and installed again before the API can update or uninstall it.
  - New `POST /api/v1/plugins/:pluginId/update` (no body). It moves the plugin to the registry's newest compatible release, never to an older one. The release is verified while the current version keeps running; if the swap or the start fails, the previous files are put back and the plugin stays stopped. Database migrations that already ran are not rolled back.
  - New `DELETE /api/v1/plugins/:pluginId` with optional `purgeData=true`. It stops the plugin and removes its folder and install row. The plugin's bot user, its messages and its files are always kept. With `purgeData=true` the plugin's `p_<id>` database schema is dropped as well, which cannot be undone.
  - Update and uninstall refuse `LOCAL` plugins and plugin folders that are symbolic links with `PLUGIN_NOT_MANAGED`. Install, update, uninstall and enable/disable of one plugin no longer run at the same time; a second request answers `PLUGIN_BUSY`, except install, which keeps `PLUGIN_ALREADY_INSTALLED`. The dev file watcher skips a plugin while one of these runs.
  - Installing a plugin again after an uninstall relinks its kept bot user instead of failing on the unique bot email.
  - On boot, an update that stopped between its two folder renames is recovered from `PLUGINS_DIR/.staging`.
  - `@abinest/contracts` adds `pluginInstallSourceSchema`, `uninstallPluginQuerySchema` and the `PLUGIN_NOT_MANAGED`, `PLUGIN_BUSY`, `PLUGIN_UP_TO_DATE` and `PLUGIN_UPDATE_FAILED` error codes.

- d085888: **Breaking:** admins can install plugins from the plugin registry at runtime.

  - `GET /api/v1/plugins` now lists installed plugins and the plugins in the registry together. The response is `{ registry: { available }, data }`, and each item is `{ pluginId, install, registry }`: `install` is `{ enabled, running, version }` or null, and `registry` is `{ repository, latestVersion, releases }` or null. When the registry cannot be read, the list still returns the installed plugins with `registry.available` false. `PATCH /api/v1/plugins/:pluginId` returns the same item shape.
  - New `POST /api/v1/plugins` with `{ pluginId, version? }`. Without `version` it installs the newest compatible release that is not a prerelease. The archive is checked against its SHA-256 and validated before it is moved into the plugins directory. The plugin is then enabled and started.
  - New optional env: `PLUGIN_REGISTRY_REPO` (default `abinest/plugin-registry`), `PLUGIN_REGISTRY_TOKEN`, and `PLUGIN_REGISTRY_CACHE_TTL_SECONDS` (default 300, `0` disables the cache).
  - `PLUGINS_DIR` now defaults to `data/plugins` under the `@abinest/api` package root (`/app/data/plugins` in the image) instead of `../../plugins` from the working directory. Boot creates the directory and fails when it is not writable. The image declares `/app/data` as a volume.
  - `@abinest/contracts` replaces `pluginInstallItemSchema` and `pluginInstallListSchema` with `pluginListItemSchema` and `pluginListSchema`. It also adds `installPluginSchema`, the registry schemas, and the `PLUGIN_NOT_IN_REGISTRY`, `PLUGIN_ALREADY_INSTALLED`, `PLUGIN_INCOMPATIBLE`, `PLUGIN_DOWNLOAD_FAILED`, `PLUGIN_ARCHIVE_INVALID` and `PLUGIN_REGISTRY_UNAVAILABLE` error codes.

### Patch Changes

- Updated dependencies [38b37db]
- Updated dependencies [15963c0]
- Updated dependencies [525aaec]
- Updated dependencies [d085888]
  - @abinest/contracts@0.2.0-next.0
  - @abinest/plugin-sdk-server@0.2.0-next.0
  - @abinest/logger@0.2.0-next.0

## 0.1.0

### Minor Changes

- 2be5762: **Breaking:** plugin `engines` ranges are now enforced.

  - The API host compares `engines.core` with its `@abinest/api` version and `engines.sdk` with its installed `@abinest/plugin-sdk-server` version on boot, enable and reload. Versions are compared by their `major.minor.patch` part, so a `0.1.0-snapshot-…` build counts as `0.1.0`. A plugin whose ranges are not satisfied is not started and a warning is logged. No persona user, schema or worker is created for it, and its install row and `enabled` value are kept. A host whose version is exactly `0.0.0` skips the check and logs one warning.
  - `abinest build`, `watch` and `pack` fail when `engines.sdk` is not satisfied by the `@abinest/plugin-sdk-server` version resolved from the plugin root. They warn and continue when the SDK cannot be resolved or is `0.0.0`.
  - `@abinest/contracts` adds the `@abinest/contracts/plugin-engines` entry with `checkPluginEngines`, `releaseVersion` and `isUnversioned`.

- 96bada9: Initial release of abinest. The shared packages (`@abinest/contracts`, `@abinest/logger`, `@abinest/plugin-sdk-server`, `@abinest/cli`, `@abinest/eslint-config`, `@abinest/tsconfig`) are published to GitHub Packages, and the `api` and `panel` images to GHCR.
- ce90eb8: **Breaking:** `plugin.json` now requires `engines.core` and `engines.sdk`, each a valid semver range. A manifest without them is rejected: the host skips the plugin and `abinest build`, `watch` and `pack` fail. The ranges are only validated for now and are not compared with any version.

  `pluginManifestSchema`, `PluginManifest`, `PLUGIN_ID_PATTERN`, `PLUGIN_VERSION_PATTERN`, `PLUGIN_ENTRY`, `PLUGIN_UI_ENTRY` and `PLUGIN_UI_STYLE` moved from `@abinest/plugin-sdk-server` to `@abinest/contracts`, and the SDK no longer exports them. Import them from `@abinest/contracts`.

### Patch Changes

- Updated dependencies [2be5762]
- Updated dependencies [96bada9]
- Updated dependencies [2e1441f]
- Updated dependencies [ce90eb8]
- Updated dependencies [96bada9]
  - @abinest/contracts@0.1.0
  - @abinest/logger@0.1.0
  - @abinest/plugin-sdk-server@0.1.0
