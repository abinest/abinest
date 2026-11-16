# Design

## Context

See proposal.md for motivation. Current state:

- `pluginManifestSchema` and the plugin file constants live in `packages/plugin-sdk-server/src/manifest.ts` and are re-exported from its `index.ts`.
- The schema is read by the API plugin host (`safeParse`, skip on failure), by the CLI (`loadPluginManifest`, used by `build`, `watch` and `pack`), and its constants by the file watcher and UI controller.
- `@abinest/contracts` is a CommonJS package (NodeNext, no `"type": "module"`) that already depends on `zod` and is consumed by the API, the panel, the CLI path through the SDK, and `plugin-sdk-server`. It has no `test` script and its `tsconfig.json` excludes `src/**/*.spec.ts`.
- `@abinest/*` packages are versioned together (changesets `fixed` group), so core and SDK share one version today. This change does not alter that.
- No `semver` package is a direct dependency of any workspace package. `semver@7.8.5` is already in the lockfile transitively.

## Goals / Non-Goals

**Goals:**

- Make `engines.core` and `engines.sdk` a required, validated part of the manifest.
- Make `@abinest/contracts` the only place that defines the manifest schema and plugin file constants.

**Non-Goals:**

- Comparing ranges with any version, exposing the host's version, or changing how versions are assigned.
- A separate range for `@abinest/plugin-sdk-panel`. A later change can add an optional key.
- Making older hosts tolerate the new field. They reject unknown keys under the existing strict rule, so a manifest with `engines` is rejected by a host that predates this change.

## Decisions

### Schema moves to contracts, no re-export

`packages/contracts/src/plugins/manifest.schema.ts` holds `pluginManifestSchema`, `PluginManifest`, `PLUGIN_ID_PATTERN`, `PLUGIN_VERSION_PATTERN`, `PLUGIN_ENTRY`, `PLUGIN_UI_ENTRY` and `PLUGIN_UI_STYLE`, exported through the existing `plugins/index.ts`. `plugin-sdk-server` deletes `manifest.ts` and its spec and stops exporting those names. Consumers import from `@abinest/contracts`.

The file path constants move with the schema because the CLI and API need them next to the manifest. Leaving them in the SDK would send each consumer to two packages for one concept.

Alternative: re-export from the SDK so plugin authors keep their imports. Rejected: it keeps two import paths for one symbol, and the project has no published plugin that depends on the old path.

```mermaid
flowchart LR
  subgraph before
    SDK1[plugin-sdk-server<br/>manifest + definePlugin + types] --> API1[api]
    SDK1 --> CLI1[cli]
  end
  subgraph after
    C[contracts<br/>manifest schema + constants + semver check]
    SDK2[plugin-sdk-server<br/>definePlugin + types]
    C --> API2[api]
    C --> CLI2[cli]
    SDK2 --> API2
  end
```

### The API keeps its SDK dependency

`apps/api` still imports `PluginDefinition`, `PluginCommand`, `PluginCommandCtx`, `PluginReqCtx`, `PluginRoute` and related types, and `definePlugin`, `parsePluginDefinition` and `runPrismaMigration` in the worker entry. Only the manifest symbols change source. `plugin-command-registry.ts` and `plugin-route-registry.ts` import from both packages. The `@abinest/plugin-sdk-server` dependency stays in `apps/api/package.json`.

The CLI imports only the manifest schema from the SDK today. After the move it depends on `@abinest/contracts` instead, and its `@abinest/plugin-sdk-server` dependency is removed if no other import remains.

### Range validation with `semver`

`engines.core` and `engines.sdk` are `z.string().refine(range => validRange(range) !== null)`. `semver` is added to `@abinest/contracts` as a dependency with the package manager. The manifest module imports `semver/ranges/valid` rather than the package root, which keeps the code the panel pulls in small.

`validRange` accepts `*` and the empty string `""`. An empty string is rejected explicitly by `.min(1)`, because it would mean "any version" by accident. `*` is accepted as an intentional wildcard. Alternatives: a regex (wrong for compound ranges, hyphen ranges and `||`), or storing any string and validating later (a bad value would surface only when comparison arrives).

`engines` is `.strict()`, like the manifest itself.

### Contracts gets a test script

The moved `manifest.spec.ts` needs a runner. Contracts removes the spec exclusion from `tsconfig.json` and adds `"test": "node --test dist/*.spec.js"`, as `plugin-sdk-server` does. `files` in `package.json` already excludes `dist/**/*.spec.*` from the published package.

### Existing manifests and fixtures

Every `plugin.json` fixture in the API and CLI tests gains `engines`. A shared constant is not introduced; each test writes the literal it needs, as they do today. The first-party plugin outside this repository (`hello-plugin`) is updated by its owner before it loads.

## Risks / Trade-offs

- [Existing plugins stop loading because `engines` is required] → The change is marked **BREAKING** in the proposal and in the changeset. The host logs the parse failure and skips only that plugin.
- [Older hosts reject any manifest that carries `engines`] → Accepted. First-party hosts and plugins ship together at this stage.
- [`semver` enters the panel bundle through CommonJS `@abinest/contracts`, which does not tree-shake] → Import `semver/ranges/valid` only. Check the panel build size before and after; if the growth is material, split the manifest into a separate entry point of the contracts package.
- [Plugin authors write ranges that never match, for example `^0.1.0` while the packages are `0.0.0`] → Acceptable now because nothing compares them. The comparison change must decide how ranges relate to pre-1.0 versions.
- [A `*` wildcard defeats the purpose of the field] → Allowed deliberately as an explicit opt-out; the later enforcement change can tighten it.

## Migration Plan

1. Land the contracts module, SDK removal, and consumer import changes together, since the SDK stops exporting the old names.
2. Update test fixtures and add a changeset that describes the breaking manifest change. Packages are pre-1.0, so the bump is `minor`, as in the existing changesets.
3. Update `plugin.json` in each external plugin before upgrading the host.

Rollback is a revert of the change; no persisted data is touched, so there is no database work.
