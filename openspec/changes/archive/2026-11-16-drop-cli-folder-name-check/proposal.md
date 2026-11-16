# Proposal

## Why

`abinest build`, `watch` and `pack` refuse to run unless the plugin folder name equals the manifest `id`. A plugin that lives in its own repository is checked out under the repository name (locally and on a GitHub Actions runner), so a repo named `hello-plugin` cannot be packed even though the manifest is valid. The archive carries no folder name, so the check protects nothing at pack time. The host keeps its own folder check when it scans `PLUGINS_DIR`, which is where the rule belongs.

## What Changes

- `loadPluginManifest` stops comparing the manifest `id` with the plugin folder name, so `build`, `watch` and `pack` accept any folder name.
- `abinest pack` still fails for a missing or invalid manifest and writes no archive.
- Tests that expect a folder/id mismatch to fail are replaced with tests that expect success.
- The host rule that a scanned folder name must equal the manifest `id` is unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `plugin-archive`: `abinest pack` no longer requires the manifest `id` to equal the plugin folder name.

## Impact

- `packages/cli/src/build.ts` (`loadPluginManifest`), `build.spec.ts`, `pack.spec.ts`.
- Needs a release of `@abinest/cli` before plugin repositories can rely on it; add a changeset.
- No change to the API, the panel, the archive format, or the host folder check in `plugin-host.ts`.
