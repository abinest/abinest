# Proposal

## Why

`plugin.json` declares `engines.core` and `engines.sdk`, but nothing compares them with a real version. A plugin built for another core or SDK line still starts, and fails later in ways that are hard to trace. The previous change (`add-plugin-engines`) only validated the ranges and left enforcement to a later change. This is that change: the host refuses to launch an incompatible plugin, and the CLI refuses to build one whose declared SDK range does not match the SDK it bundles.

## What Changes

- **BREAKING**: the API host compares `engines.core` with its own `@abinest/api` version and `engines.sdk` with its installed `@abinest/plugin-sdk-server` version before it launches a plugin. Each version is compared by its `major.minor.patch` part only, with prerelease and build tags dropped. A snapshot build such as `0.1.0-snapshot-…` is compared as `0.1.0` and matches `^0.1.0`. Plain semver would rank it below `0.1.0` and reject it, even with `includePrerelease`. If either range is not satisfied, the host does not start the plugin. It logs a warning that names the field, the range and the host version. It keeps the install row and its `enabled` value, and `running` stays false.
- The check runs on every launch path (boot, enable through PATCH, reload) and runs before the persona user is created or renamed. An incompatible plugin creates no schema, no worker and no persona user.
- A host whose core version is exactly `0.0.0` (an unversioned workspace build) skips the engines check entirely and logs one warning per process. Released and snapshot builds always carry a real version, so the exception does not reach them.
- **BREAKING**: `abinest build`, `abinest watch` and `abinest pack` resolve `@abinest/plugin-sdk-server` from the plugin root, read its version, and, comparing by the same release-part rule, fail with a non-zero exit when `engines.sdk` does not match it. `pack` writes no archive or checksum. The CLI does not check `engines.core`.
- When the CLI cannot resolve the SDK from the plugin root, it logs a warning, skips the SDK check and continues. When the resolved SDK version is `0.0.0` (a workspace link), it logs a warning and skips the check.
- The `*` range stays valid and matches every version. It is a deliberate opt-out.
- The admin plugin list keeps its current shape. Incompatibility appears only as `running: false` and as a log line. No contracts change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugins`: "Manifest engines declare core and SDK ranges" drops the validate-only rule. "Boot starts enabled plugins" adds unsatisfied engines as a reason not to start. "Install initializes a persona user when the manifest asks" and "Persona user is reused and kept" stop creating or renaming a persona for an incompatible plugin. New requirements cover the host launch check on boot, enable and reload, the absence of side effects for a rejected plugin, the `0.0.0` exception, the bundler SDK check, and the bundler's unknown-SDK fallback.
- `plugin-archive`: "Pack validates the manifest" fails when `engines.sdk` does not match the SDK resolved from the plugin root.

## Impact

- `packages/contracts`: a new `@abinest/contracts/plugin-engines` subpath holds the shared compatibility rule. The root index does not export it, so the panel bundle does not grow.
- `apps/api`: `PluginHost` gains an engines check and an injected host version pair. Persona creation moves behind the check on boot, enable and reload. Test fixtures in `plugin-host.test.ts` that assume an out-of-range plugin starts are inverted.
- `packages/cli`: `preparePluginRoot` (used by `build`, `watch` and `pack`) gains the SDK lookup and range check. CLI fixtures that already create `node_modules/@abinest/plugin-sdk-server` gain a `package.json` with a version.
- The panel and the admin API response shape are unchanged.
- No database change. No migration, no backfill.
- `README.md` plugin section and a changeset (`@abinest/contracts`, `@abinest/api`, `@abinest/cli`, minor, breaking) describe the new behaviour.
- External plugins must declare ranges that match the host and SDK they target. `hello-plugin` declares `^0.1.0`, which matches the next `0.1.x` release.
