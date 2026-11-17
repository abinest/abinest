# @abinest/api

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
