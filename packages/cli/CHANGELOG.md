# @abinest/cli

## 0.2.0-next.0

### Minor Changes

- 27cf11c: Add `abinest create <id>`. It downloads the `abinest/plugin-template` repository, asks for a persona name, whether the plugin needs storage and whether to set up OpenSpec, renders a new plugin folder with the id, schema name and identifiers filled in, and runs `pnpm install`. Pass `.` instead of an id to create the plugin in the current folder, using the folder name as the id; a folder that holds only `.git` is accepted. The download uses `GITHUB_TOKEN`, `GH_TOKEN` or `NODE_AUTH_TOKEN` when one is set, so a private template repository can be read. Options: `--dir <path>` and `--ref <ref>`. `renderTemplate` is exported for tools that render the template without prompts.

### Patch Changes

- Updated dependencies [38b37db]
- Updated dependencies [525aaec]
- Updated dependencies [d085888]
  - @abinest/contracts@0.2.0-next.0
  - @abinest/logger@0.2.0-next.0

## 0.1.0

### Minor Changes

- d7c08ad: `abinest build`, `abinest watch` and `abinest pack` no longer require the plugin folder name to equal the `plugin.json` `id`, so a plugin can live in a repository with any name. The host still requires the folder name under `PLUGINS_DIR` to equal the `id`.
- 96bada9: Add `abinest pack [--out <dir>]`, which writes a deterministic `<id>-<version>.tgz` plugin archive and a `sha256sum`-compatible `.tgz.sha256` file after building the plugin (default output: `out/`). `abinest build` and `abinest watch` now bundle all dependencies of the server entry into `dist/index.js` (only Node.js built-ins stay external), so the bundle runs without `node_modules`.
- d7c08ad: **Breaking:** `abinest build`, `abinest watch` and `abinest pack` no longer run `prisma generate`. A plugin whose sources import the generated Prisma client must run `prisma generate` itself before building (for example in its `build` and `dev` scripts). `abinest migrate --create-only` is unchanged.
- 2be5762: **Breaking:** plugin `engines` ranges are now enforced.

  - The API host compares `engines.core` with its `@abinest/api` version and `engines.sdk` with its installed `@abinest/plugin-sdk-server` version on boot, enable and reload. Versions are compared by their `major.minor.patch` part, so a `0.1.0-snapshot-…` build counts as `0.1.0`. A plugin whose ranges are not satisfied is not started and a warning is logged. No persona user, schema or worker is created for it, and its install row and `enabled` value are kept. A host whose version is exactly `0.0.0` skips the check and logs one warning.
  - `abinest build`, `watch` and `pack` fail when `engines.sdk` is not satisfied by the `@abinest/plugin-sdk-server` version resolved from the plugin root. They warn and continue when the SDK cannot be resolved or is `0.0.0`.
  - `@abinest/contracts` adds the `@abinest/contracts/plugin-engines` entry with `checkPluginEngines`, `releaseVersion` and `isUnversioned`.

- 96bada9: Initial release of abinest. The shared packages (`@abinest/contracts`, `@abinest/logger`, `@abinest/plugin-sdk-server`, `@abinest/cli`, `@abinest/eslint-config`, `@abinest/tsconfig`) are published to GitHub Packages, and the `api` and `panel` images to GHCR.
- ce90eb8: **Breaking:** `plugin.json` now requires `engines.core` and `engines.sdk`, each a valid semver range. A manifest without them is rejected: the host skips the plugin and `abinest build`, `watch` and `pack` fail. The ranges are only validated for now and are not compared with any version.

  `pluginManifestSchema`, `PluginManifest`, `PLUGIN_ID_PATTERN`, `PLUGIN_VERSION_PATTERN`, `PLUGIN_ENTRY`, `PLUGIN_UI_ENTRY` and `PLUGIN_UI_STYLE` moved from `@abinest/plugin-sdk-server` to `@abinest/contracts`, and the SDK no longer exports them. Import them from `@abinest/contracts`.

- 96bada9: Add runtime panel plugin UI: new `@abinest/plugin-sdk-panel` package, `ui` manifest flag, `abinest build`/`watch` panel entry (`dist/ui.js`, Vue SFC support), and the `plugins/ui` listing contract.

### Patch Changes

- 2e1441f: Move package tests out of `src/` into a mirrored `test/` directory. Builds now use `tsconfig.build.json` and emit only runtime output to `dist/`, so `files` no longer needs spec exclusions. Published tarball contents are unchanged.
- Updated dependencies [2be5762]
- Updated dependencies [96bada9]
- Updated dependencies [2e1441f]
- Updated dependencies [ce90eb8]
- Updated dependencies [96bada9]
  - @abinest/contracts@0.1.0
  - @abinest/logger@0.1.0
