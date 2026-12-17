# Design

## Context

`pluginManifestSchema` in `@abinest/contracts` is the only parser of `plugin.json`. The host, the registry catalog, the registry installer and the CLI all go through it. After #152, the range logic lives in `@abinest/contracts/plugin-engines` and works on a single range, but every caller still loops over `core` and `sdk`:

- `engineRejections` in `apps/api/src/plugins/plugin-engines.ts`, shared by `PluginHost.launch` and the catalog, checks `core` against the `@abinest/api` version and `sdk` against the `@abinest/plugin-sdk-server` version.
- `checkEngines` in `packages/cli/src/engines.ts` compares the bundled SDK with `engines.sdk` and warns about both ranges.
- `manifestProblems` and `engineUpperBoundWarnings` in `packages/cli/src/listing.ts` loop over both ranges.

`abinest pack` parses the manifest, runs the listing checks and upper-bound warnings, and only then calls `build`, which is where `checkEngines` runs.

See proposal.md for motivation and the delta specs for behavior.

## Goals / Non-Goals

**Goals:**
- Resolve the two manifest forms to one range in one place. No caller branches on the form to decide which range to check.
- Keep `engines.core` and `engines.sdk` reads out of callers, so removing the old form later touches the schema, the helper and the deprecation warnings.

**Non-Goals:**
- Any panel change, including showing a rejection reason or a deprecation marker.
- Logging invalid manifests on the host. `PluginHost.load` keeps returning `null` without a log.
- Removing the old keys or raising the minimum supported version.
- Enabling `@typescript-eslint/no-deprecated` (#150).
- Updating `abinest/plugin-template` or `plan-poker`.

## Decisions

### Schema: one strict object with a refinement

```ts
export const pluginEnginesSchema = z
  .object({
    abinest: semverRangeSchema.optional(),
    /** @deprecated 0.3.0 Declare `abinest` instead. */
    core: semverRangeSchema.optional(),
    /** @deprecated 0.3.0 Declare `abinest` instead. */
    sdk: semverRangeSchema.optional(),
  })
  .strict()
  .superRefine(/* exactly { abinest } or { core, sdk } */);
```

A wrong combination adds one issue on `engines` whose message names both accepted forms. An unknown key and an invalid range keep Zod's own issue for that key.

- Alternative rejected: `z.union` of two strict objects. A wrong combination then reports as a generic union failure, and the reader has to dig through per-branch errors to learn what is allowed.
- Alternative rejected: a `transform` that rewrites the old form to `{ abinest }`. It would lose the field name the author wrote, which rejection messages must show.

### One helper resolves the form

`@abinest/contracts/plugin-engines` gains:

```ts
export const PLUGIN_ENGINES_ABINEST_SINCE = "0.3.0";

export interface DeclaredEngineRange {
  field: "abinest" | "core";
  range: string;
}

export function declaredEngineRange(engines: PluginEngines): DeclaredEngineRange;
```

`field === "core"` means the manifest uses the old keys. The helper throws when neither key is set, which a parsed manifest cannot produce. It is the only non-test code that reads `engines.core`, and nothing reads `engines.sdk`. When #150 enables `no-deprecated`, the suppression is needed only here.

The comparison of a range's lower bound with `PLUGIN_ENGINES_ABINEST_SINCE`, used by pack for its warning and its suggestions, also lives in this module, so the CLI still needs no `semver` dependency.

### API: one host version, one rejection

`PluginHostVersions` becomes `{ abinest: string }` and `readHostVersions` reads only `@abinest/api`. `findPackageVersion` stays as is, since `system.module.ts` uses it.

`engineRejections` becomes `engineRejection(engines, versions): EngineRejection | null`. `PluginHost.enginesSatisfied` and the catalog both call it, so "compatible" and "launchable" still cannot drift apart. Log text:

- `plugin hello not started: engines.abinest ^0.1.0 is below the minimum supported version 0.2.0`
- `plugin hello not started: engines.core >=0.4.0 needs abinest 0.4.0 or newer, host is 0.3.0`

### Deprecation warning lives in `PluginHost.launch`

`launch` warns after its `isRunning` early return and before the engines check, so a plugin that is then rejected still warns. A `Set<string>` of plugin ids on `PluginHost`, a singleton, limits it to once per process. Boot, enable, reload, install and update all pass through `launch`, and a disabled plugin and a catalog release never do.

- Alternative rejected: warning in `PluginHost.load`. It runs for every row of `GET /plugins` and on every `GET /plugins/ui`, and it also reads disabled plugins.

### CLI

- `loadPluginManifest` switches to `safeParse` and throws `PluginBuildError` with `z.prettifyError(error)`. `runAbinest` already prints a `PluginBuildError` without a stack trace, so `cli.ts` does not change.
- `checkEngines` takes the declared range, prints the deprecation warning, the minimum-version warning, and runs the SDK check against that range. `pack` reaches it once through `build`, so no command prints the deprecation warning twice.
- `manifestProblems` checks the declared range. The suggested range is `>=0.3.0` for `engines.abinest` and `>=0.2.0` for `engines.core`.
- `engineUpperBoundWarnings` becomes `enginePackWarnings` and returns the upper-bound warning and the older-host warning. For `engines.abinest` both suggest a range that does not start below `0.3.0`, so the two warnings never give conflicting advice.

```mermaid
flowchart TD
  M["plugin.json engines"] --> S["pluginEnginesSchema<br/>exactly { abinest } or { core, sdk }"]
  S -->|"other combination"| X["parse error<br/>CLI: readable message<br/>host: plugin not discovered<br/>catalog: compatible false"]
  S -->|"valid"| D["declaredEngineRange(engines)<br/>{ field: abinest or core, range }"]

  subgraph api["apps/api"]
    L["PluginHost.launch"] -->|"field is core, first time for this id"| W["warn: deprecated keys"]
    L --> ER["engineRejection(engines, { abinest })"]
    C["registry catalog"] --> ER
    ER -->|"rejected"| N["launch: log error with field, do not start<br/>catalog: compatible false"]
    ER -->|"accepted"| OK["launch: start worker<br/>catalog: compatible true"]
  end

  subgraph cli["packages/cli"]
    P["pack: checkListing"] -->|"lower bound below 0.2.0"| PF["fail"]
    P -->|"passes"| PW["enginePackWarnings<br/>upper bound, abinest below 0.3.0"]
    PW --> B["build / watch: checkEngines"]
    B -->|"field is core"| BW["warn: deprecated keys"]
    B -->|"lower bound below 0.2.0"| BM["warn: below minimum"]
    B -->|"bundled SDK older than lower bound"| BF["fail"]
  end

  D --> L
  D --> C
  D --> P
  D --> B
```

### Changesets

This change adds its own changeset. `.changeset/plugin-engines-lower-bound.md` is unreleased and ships in the same 0.3.0, and several of its bullets describe checking `engines.sdk` and log messages that this change replaces. It is edited so the 0.3.0 changelog does not contradict itself; the lower-bound rule itself stays described there.

## Risks / Trade-offs

- [A plugin that switches to `engines.abinest` cannot load on 0.2.x, and a host downgraded to 0.2.x stops discovering it] → The CLI warning about the old keys names the 0.3.0 requirement, pack warns about an `abinest` range starting below 0.3.0, and the changeset states it. On a 0.2.x host such a registry release is incompatible, so `latestVersion` stays on the newest release that host can read.
- [An old-form plugin that raised only `engines.sdk` to get a newer SDK API now starts on a host that lacks that API] → Lockstep releases make the two values the same version, so the author's fix is to put that lower bound in `engines.core` or `engines.abinest`. Called out in the changeset.
- [An old-form plugin whose `engines.core` is newer than its installed SDK now fails `build`] → The message names `engines.core`, the range and the resolved version.
- [`PluginEngines` has three optional keys, so the type does not express the two forms] → Callers go through `declaredEngineRange` and never read the keys.

## Migration Plan

No data or configuration migration. Ships in 0.3.0. Rolling back the host to 0.2.x needs no cleanup, but plugins that already switched to `engines.abinest` do not run there.
