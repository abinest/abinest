# Design

## Context

See proposal.md for motivation and specs for the required behaviour. Current state:

- `PluginHost.launch()` (`apps/api/src/plugins/plugin-host.ts`) is the only way a worker starts. It is called from three paths in `PluginsService`: `onModuleInit` (boot), `setEnabled(true)` and `reload()`. Each path runs `ensurePersona()` before `launch()`, so the persona user is created or renamed before the host checks anything else about the plugin.
- `launch()` checks, in order: already running, `dist/index.js` present, schema creation (storage plugins), then supervisor start.
- The manifest schema (`@abinest/contracts`, `plugins/manifest.schema.ts`) validates `engines.core` and `engines.sdk` with `semver/ranges/valid`. `semver` is already a dependency of contracts.
- `@abinest/contracts` is CommonJS with a single `"."` export, and the panel imports it in 78 places. The previous change flagged that `semver` code reaching the panel through contracts does not tree-shake.
- `@abinest/plugin-sdk-server` exports only `"."` (`dist/index.js`). `require.resolve("@abinest/plugin-sdk-server/package.json")` fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`, both in the API and from a plugin root.
- `@abinest/api` is CommonJS. Its `package.json` sits at `apps/api/package.json` in the workspace and at `/app/package.json` in the image (`pnpm deploy`). Compiled code runs from `dist/src/**`, and jest runs from `src/**`.
- All `@abinest/*` packages are in one changesets `fixed` group and are `0.0.0` in the workspace. Snapshot releases use `useCalculatedVersion`, which produces the next version with a prerelease tag (for example `0.1.0-snapshot-<ts>`).
- The CLI's `preparePluginRoot()` (`packages/cli/src/build.ts`) runs for `build` and `watch`. `pack` calls `buildPlugin()`, which also runs it. `panel-shared-deps.ts` already resolves packages from a plugin root with `createRequire(join(root, "package.json"))`.

## Goals / Non-Goals

**Goals:**

- Define the compatibility rule once and use it in the API and the CLI.
- Enforce at a single point in the host, before any side effect (persona, schema, worker).
- Read host versions in a way that works in the workspace, in jest, and in the production image, and that tests can override.

**Non-Goals:**

- A `status` field (`running | stopped | incompatible | failed`) on the admin plugin item. Deferred until an admin plugin screen exists. See Follow-ups.
- An `engines` key for `@abinest/plugin-sdk-panel`.
- Checking `engines.core` in the CLI. The CLI does not know the target host.
- Stamping the bundled SDK version into `dist/` for the host to read.
- Changing how versions are assigned or splitting the changesets `fixed` group.

## Decisions

### Compatibility rule lives in a contracts subpath

New module `packages/contracts/src/plugins/engines.ts`, published as a separate entry `@abinest/contracts/plugin-engines` (new `exports` key). It contains only pure functions:

- `releaseVersion(version)`: parses a semver and returns `major.minor.patch`, dropping prerelease and build tags. It throws on an invalid version.
- `isUnversioned(version)`: true only for the exact string `0.0.0`.
- `checkPluginEngines(engines, { core?, sdk? })`: returns a list of mismatches `{ field: "core" | "sdk", range, version }` for each provided version whose release part does not satisfy its range. It imports `semver/functions/satisfies` and `semver/functions/parse` only.

The API passes both versions. The CLI passes only `sdk`.

Why a subpath and not the root index: the root index is what the panel imports. `satisfies` pulls in `Range`, `Comparator` and `SemVer`, and CommonJS contracts does not tree-shake. A subpath keeps that code out of the panel bundle. The CLI and API are Node consumers with NodeNext resolution and can import subpaths.

Alternatives:
- Duplicate the rule in API and CLI: two copies of "strip prerelease, special-case 0.0.0" would drift.
- Put it in `@abinest/plugin-sdk-server`: the CLI no longer depends on the SDK, and the rule is not part of the plugin-author API.

### Compare the release part, not the raw version

`semver.satisfies("0.1.0-snapshot-x", "^0.1.0", { includePrerelease: true })` is false, because a prerelease ranks below its release. With `useCalculatedVersion`, every snapshot carries a prerelease of the version it will become. The rule therefore compares `releaseVersion(v)`. A snapshot of `0.1.0` is treated as `0.1.0`, and a snapshot of `0.2.0` is treated as `0.2.0`, which correctly fails `^0.1.0`. A range that itself contains a prerelease (`^0.2.0-beta`) is compared against the release part as plain semver does. That works for every release and is acceptable for a range nobody writes today.

### `0.0.0` means "unversioned build"

The workspace never bumps versions, so every `pnpm api:dev` host is `0.0.0`. Enforcing there would reject every plugin. Exactly `0.0.0` (no tags) disables the check:

- API: when `core` is `0.0.0`, the host skips both fields and logs one warning per process the first time a check is skipped. The flag lives on `PluginHost`.
- CLI: when the resolved SDK is `0.0.0` (workspace link), it warns and skips.

`0.0.0-snapshot-x` is still checked: it can only come from a snapshot with no pending changesets, and it is a real published artifact.

### Host versions are an injected provider

New file `apps/api/src/plugins/host-versions.ts`:

- `PLUGIN_HOST_VERSIONS` injection token with type `{ core: string; sdk: string }`.
- `readHostVersions()` factory. `core` comes from walking up from `__dirname` to the first `package.json` whose `name` is `@abinest/api`. `sdk` comes from `require.resolve("@abinest/plugin-sdk-server")` and walking up from the resolved file to the first `package.json` whose `name` is `@abinest/plugin-sdk-server`. A missing file throws at module init: the API ships both, so a missing file is a broken deployment, not a plugin problem.

`PluginHostModule` registers the provider with `useFactory: readHostVersions`. `PluginHost` receives it as a new constructor parameter. Tests that construct `PluginHost` directly (`plugin-host.test.ts`, `plugins.http.spec.ts`, `plugin-ui.http.spec.ts`) pass explicit versions.

Walking up by name, instead of a fixed relative path, works in all three layouts (`src/plugins`, `dist/src/plugins`, `/app/dist/src/plugins`) and survives a change to `rootDir`.

Alternatives:
- Add `"./package.json"` to the SDK's `exports`: needed in the CLI as well, and already published SDK versions lack it, so the CLI would still need the walk-up for them.
- Build-time injection (define a constant at `nest build`): jest and `nest start --watch` would need the same wiring, and the version would be fixed at compile time rather than read from the installed package.

### One enforcement point in `launch()`, persona through a hook

`launch()` gains the engines check as its first step after "already running". To create or rename the persona after the check and before any other side effect, `LaunchOptions` gains `beforeStart?: () => Promise<boolean>`. `PluginsService` passes `() => this.ensurePersona(...)` on all three paths instead of calling `ensurePersona` before `launch`. A `false` result aborts the launch exactly as a failed persona does today.

New order inside `launch()`:

1. Already running: return true.
2. Engines check: on mismatch, log a warning per mismatched field and return false.
3. `beforeStart` (persona): on false, return false.
4. Entry present.
5. Schema creation (storage).
6. Supervisor start.

Persona stays before the entry check, so a plugin with a missing `dist/index.js` keeps getting its persona as it does today. Only the engines check moves ahead of it.

Alternatives:
- `PluginsService` calls a public `host.checkEngines()` before `ensurePersona`: this gives two places that must agree, and any future caller of `launch()` could skip the check.
- Check in `discover()` / `load()`: the plugin would vanish from `plugin_installs`, from the admin list and from the file watcher, so fixing `plugin.json` would not trigger a reload.

```mermaid
flowchart TD
  subgraph PluginsService
    B[boot: upsert row] --> L
    E[PATCH enabled=true: find] --> L
    R[reload: stop, find] --> L
  end
  L["host.launch(plugin, { migrate, beforeStart: ensurePersona })"]
  L --> RUN{already running?}
  RUN -- yes --> OK[return true]
  RUN -- no --> V{"core == '0.0.0'?"}
  V -- yes --> W1[warn once: check disabled] --> P
  V -- no --> C["checkPluginEngines(engines, hostVersions)<br/>@abinest/contracts/plugin-engines"]
  C -- mismatch --> X[warn: plugin, field, range, version<br/>return false<br/>no persona, schema, worker]
  C -- ok --> P{"beforeStart()<br/>ensurePersona"}
  P -- false --> F[return false]
  P -- true --> EN{dist/index.js exists?}
  EN -- no --> F
  EN -- yes --> S[storage: CREATE SCHEMA p_id] --> SUP[start supervisor / worker] --> OK2[return true]
  HV["PLUGIN_HOST_VERSIONS<br/>readHostVersions(): walk up to package.json<br/>@abinest/api, @abinest/plugin-sdk-server"] -.-> C
```

### CLI: SDK lookup in `preparePluginRoot`

New `packages/cli/src/engines.ts` with `checkSdkEngine(root, manifest, logger)`:

1. `createRequire(join(root, "package.json")).resolve("@abinest/plugin-sdk-server")`. On failure, warn `cannot resolve @abinest/plugin-sdk-server from <root>; engines.sdk not checked` and return.
2. Walk up from the resolved file to the `package.json` named `@abinest/plugin-sdk-server` and read `version`. If none is found, treat it like step 1.
3. If the version is `0.0.0`, warn `@abinest/plugin-sdk-server is unversioned (0.0.0); engines.sdk not checked` and return.
4. `checkPluginEngines(manifest.engines, { sdk: version })`. On mismatch, throw `PluginBuildError("engines.sdk <range> is not satisfied by @abinest/plugin-sdk-server <version>")`.

`preparePluginRoot` calls it after `loadPluginManifest` and before `mkdir(dist)`. `build` and `watch` therefore fail before any output, and `watch` never enters watch mode. `pack` reaches it through `buildPlugin` before it writes the archive. The bundler logger is threaded into `preparePluginRoot`. The check runs once per command, and `watch` does not re-check on rebuild, matching how it treats the manifest today.

```mermaid
flowchart LR
  build[abinest build] --> PR
  watch[abinest watch] --> PR
  pack[abinest pack] --> LM[loadPluginManifest] --> BP[buildPlugin] --> PR
  PR[preparePluginRoot] --> M[loadPluginManifest] --> CS[checkSdkEngine]
  CS -- unresolved / 0.0.0 --> WARN[warn, continue] --> D[mkdir dist, bundle]
  CS -- ok --> D
  CS -- mismatch --> ERR[PluginBuildError, exit != 0, no dist, no archive]
```

### Dependencies

`semver` is already a dependency of `@abinest/contracts`. The API and CLI import the rule from the contracts subpath and gain no direct `semver` dependency. Each contracts `exports` key needs `types` and `default`, as the root entry has.

## Risks / Trade-offs

- [Every existing deployment that runs plugins built with mismatched ranges stops starting them] → The change is marked **BREAKING**. The warning names the field, range and host version. `*` remains as an explicit opt-out.
- [A host whose `package.json` is not reachable by walking up from `__dirname` fails at boot] → Fails loudly at module init with the path searched. The Dockerfile already ships `package.json` via `pnpm deploy`. A test covers `readHostVersions()` from the source tree.
- [The `0.0.0` exception could hide a real version problem if an image is ever built without bumping versions] → Release and snapshot workflows always run `changeset version` first. The warning is logged on every boot of such a host, so it is visible.
- [Comparing only the release part lets a `0.1.0-snapshot` host run plugins that target the final `0.1.0`, even though the snapshot is older] → This is intended: a snapshot exists to test the next release with plugins that target it.
- [The CLI warns rather than fails when the SDK cannot be resolved, so a misconfigured plugin can still be packed] → Accepted by decision. The host still enforces `engines.sdk` at launch.
- [A new contracts subpath must stay out of the panel] → The panel never imports `@abinest/contracts/plugin-engines`. The root index does not re-export it.

## Migration Plan

1. Land contracts subpath, API host changes, CLI check, test fixture updates, README update and a changeset (`@abinest/contracts`, `@abinest/api`, `@abinest/cli`, minor) together.
2. Plugin authors make sure `engines` covers the version they target. `hello-plugin` (`^0.1.0`) already matches the first `0.1.x` release.
3. Rollback is a revert. No persisted data changes. Install rows of plugins that were skipped stay as they were.

## Follow-ups

- Admin plugin status field (`running | stopped | incompatible | failed`) on `PluginInstallItem` when the admin plugin screen is built. It would expose the engines mismatch, missing entry and start failures, which today only appear in logs.
- Optional `engines` key for `@abinest/plugin-sdk-panel`.
