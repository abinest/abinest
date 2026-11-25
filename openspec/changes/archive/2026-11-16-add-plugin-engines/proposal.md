# Proposal

## Why

`plugin.json` says nothing about which host or SDK a plugin was built for, so the host cannot tell a compatible plugin from an incompatible one. Declaring a core range and an SDK range in the manifest gives later work the data it needs to enforce compatibility. This change only records and validates those ranges; it does not compare them with anything.

The manifest schema also lives in `@abinest/plugin-sdk-server`, although the host, the CLI and the SDK all consume it. `@abinest/contracts` is the project's single source of shared Zod types, so the schema belongs there.

## What Changes

- Add a required `engines` object to `plugin.json`, with required `core` and `sdk` fields. Each is a semver range string, checked with `semver.validRange` at parse time. `engines` is strict: unknown keys fail parse.
- **BREAKING**: a `plugin.json` without `engines`, or with an invalid range, is rejected. The host skips that plugin and `abinest build`, `watch` and `pack` fail. All existing plugins and test fixtures must add `engines`.
- Move `pluginManifestSchema`, `PluginManifest`, `PLUGIN_ID_PATTERN`, `PLUGIN_VERSION_PATTERN`, `PLUGIN_ENTRY`, `PLUGIN_UI_ENTRY` and `PLUGIN_UI_STYLE` from `@abinest/plugin-sdk-server` to `@abinest/contracts`.
- **BREAKING**: `@abinest/plugin-sdk-server` stops exporting those symbols and does not re-export them. The API, the CLI and plugins import them from `@abinest/contracts`.
- Add the `semver` dependency to `@abinest/contracts`. The API keeps its dependency on `@abinest/plugin-sdk-server` for the plugin definition, route, command and context types and for `definePlugin`.
- Remove the references to the nonexistent `decouple-package-versions-plugin-compat` change from the archived `add-plugin-panel-sdk` proposal and design.
- No version comparison is added. The host does not read its own version, does not compare `engines` with any version, and does not reject a plugin for being out of range. Compatibility enforcement is a later change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugins`: the "plugin.json manifest" requirement gains required `engines.core` and `engines.sdk`, validated as semver ranges, and the manifest schema is defined in `@abinest/contracts`.
- `plugin-archive`: "Pack validates the manifest" rejects a manifest with a missing or invalid `engines` field and writes no archive.

## Impact

- `packages/contracts`: new `plugins/` manifest module, `semver` dependency, a test script for the moved manifest tests.
- `packages/plugin-sdk-server`: remove `manifest.ts`, its spec and its index exports.
- `packages/cli`: import the schema from `@abinest/contracts`, add the dependency, update test fixtures.
- `apps/api`: the plugin host, watcher, slash command, UI controller, service and registries import the moved symbols from `@abinest/contracts`; test fixtures gain `engines`.
- First-party plugins outside this repository (for example `hello-plugin`) must add `engines` to `plugin.json` before they load.
- A changeset is required because published packages change.
- Archived `add-plugin-panel-sdk` proposal and design text is edited to drop the dead change name.
