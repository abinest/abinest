# Design

## Context

`@abinest/contracts/plugin-engines` (`packages/contracts/src/plugins/engines.ts`) is a separate subpath so the panel bundle never carries semver's range classes. Today it exports `releaseVersion`, `isUnversioned`, `PLUGIN_LISTING_MIN_CORE`, `allowsCoreBelow` and `checkPluginEngines`. Four call sites use them:

- `PluginHost.enginesSatisfied` (`apps/api/src/plugins/plugin-host.ts`), reached through `launch()` on boot, enable, reload, registry install and update.
- `enginesSatisfied` in `apps/api/src/plugins/plugin-registry.catalog.ts`, which sets `compatible` for the marketplace. It copies the host rule by hand.
- `checkSdkEngine` (`packages/cli/src/engines.ts`), called from `preparePluginRoot` and so from `build`, `watch` and `pack`.
- `manifestProblems` (`packages/cli/src/listing.ts`), called from `checkListing` before `pack` builds.

All workspace packages are at `0.2.0` and no workflow publishes snapshots, so the `0.0.0` paths are dead in practice. The requirements are in the delta specs. The motivation is in proposal.md.

## Goals / Non-Goals

**Goals:**
- One single-range check in contracts, used unchanged by the host, the catalog and the CLI, which `engines.abinest` (#146) can reuse.
- The host and the catalog share one function over both fields, so "compatible" and "launchable" cannot drift apart.

**Non-Goals:**
- `engines.abinest` and the deprecation of `engines.core` and `engines.sdk` (#146).
- API Extractor, deprecation tooling, a CI check that the minimum supported version matches removals (#144).
- Showing the rejection reason in the panel. The marketplace keeps its boolean `compatible`.
- Updating `abinest/plugin-template` or `plan-poker`. Both keep working with `^0.2.0`.

## Decisions

### Contracts API

```ts
export const PLUGIN_MIN_SUPPORTED_VERSION = "0.2.0";
export function releaseVersion(version: string): string; // unchanged
export function engineLowerBound(range: string): string | null;
export function startsBelowMinSupportedVersion(range: string): boolean;
export function lowerBoundNewerThan(range: string, version: string): string | null;
export type EngineRangeRejection =
  | { reason: "below-min-supported"; minVersion: string }
  | { reason: "newer-than-host"; lowerBound: string; version: string };
export function checkEngineRange(range: string, version: string): EngineRangeRejection | null;
export function engineRangeHasUpperBound(range: string): boolean;
```

- `engineLowerBound` is `releaseVersion(minVersion(range))`, or `null` when `minVersion` returns `null`. It replaces `allowsCoreBelow`, and the minimum-version check in pack uses it too.
- `checkEngineRange` combines `startsBelowMinSupportedVersion` and `lowerBoundNewerThan`. The CLI calls the two helpers directly, so it needs no `semver` dependency of its own. A `null` lower bound returns `below-min-supported`. The user chose to reject a range that matches no version without a third reason. Saying it does not start at or above the minimum supported version is true for that range, so every caller can print one message.
- `checkPluginEngines`, `isUnversioned`, `allowsCoreBelow`, `PLUGIN_LISTING_MIN_CORE`, `PluginEngineMismatch` and `PluginEngineVersions` are removed rather than deprecated. The subpath is consumed only inside this repo. It is not re-exported by either SDK.
- Alternative rejected: `checkEngineRange(engines, versions)` over both fields. It would have to change again when #146 drops to one field, and the CLI needs a single field anyway.

### Upper-bound detection

`engineRangeHasUpperBound` builds `new Range(range)` (`semver/classes/range`) and returns true when every comparator set contains a `<` or `<=` comparator. `^0.2.0` expands to `>=0.2.0 <0.3.0-0` and is bounded. `*`, `>=0.2.0` and `^0.2.0 || >=1.0.0` each have an open set and are not. The pack warning suggests `>=` followed by `engineLowerBound(range)`.

- Alternative rejected: testing `satisfies("999999.0.0", range)`. This depends on an arbitrary sentinel, and a range such as `<1.0.0 || >=1000000.0.0` would fool it.

### API: one shared check over both fields

A new `apps/api/src/plugins/plugin-engines.ts` exports `engineRejections(engines, versions)`. It returns `{ field, range, rejection }[]` for `core` against `versions.core` and `sdk` against `versions.sdk`, via `checkEngineRange`. `PluginHost.enginesSatisfied` logs one error per entry and returns whether the list is empty. The catalog's `enginesSatisfied` returns `engineRejections(...).length === 0`. The `uncheckedWarned` field and both `isUnversioned` branches go.

Log text, one per rejected field:
- `plugin hello not started: engines.core ^0.1.0 is below the minimum supported version 0.2.0`
- `plugin hello not started: engines.core >=0.4.0 needs core 0.4.0 or newer, host core is 0.3.0`

### CLI

`checkSdkEngine` becomes `checkEngines(root, manifest, log)` in `packages/cli/src/engines.ts`, still called from `preparePluginRoot`:

1. For `core` and `sdk`, warn when `engineLowerBound(range)` is `null` or below the minimum supported version. This does not need the SDK, so it runs even when the SDK cannot be resolved.
2. Resolve the SDK version. If it cannot be resolved, warn and stop as today. The `0.0.0` branch is removed.
3. If `engineLowerBound(engines.sdk)` is not null and the SDK's release part is below it, throw `PluginBuildError`. The message names `engines.sdk`, the range and the resolved version.

`checkEngineRange(engines.sdk, sdkVersion)` is not reused for step 3 because it would also fail on the minimum supported version, which must only warn in `build` and `watch`.

`manifestProblems` in `listing.ts` adds one problem per field whose lower bound is null or below `PLUGIN_MIN_SUPPORTED_VERSION`. The message suggests `>=0.2.0`. `packPlugin` calls a new `engineUpperBoundWarnings(manifest)` after `checkListing` and logs each through `log.warn`. `checkListing` collects only failures, so the warnings stay outside it.

```mermaid
flowchart TD
  subgraph contracts["@abinest/contracts/plugin-engines"]
    LB["engineLowerBound(range)"]
    CR["checkEngineRange(range, version)"]
    UB["engineRangeHasUpperBound(range)"]
    F["PLUGIN_MIN_SUPPORTED_VERSION = 0.2.0"]
    CR --> LB
    CR --> F
  end

  subgraph api["apps/api"]
    ER["engineRejections(engines, versions)<br/>core vs host core, sdk vs host sdk"]
    H["PluginHost.launch<br/>boot / enable / reload / install / update"]
    C["catalog: release.compatible"]
    H -->|"rejections: log an error per field, do not start"| ER
    C -->|"compatible = no rejections"| ER
    ER --> CR
  end

  subgraph cli["packages/cli"]
    PR["preparePluginRoot (build, watch, pack)"]
    CE["checkEngines"]
    L["checkListing (pack only, before build)"]
    W["upper-bound warnings (pack only)"]
    PR --> CE
    CE -->|"lower bound null or below minimum: warn"| LB
    CE -->|"bundled SDK older than lower bound of sdk: fail"| LB
    L -->|"lower bound null or below minimum: fail"| LB
    W --> UB
  end
```

### Tests and fixtures

Most API and CLI fixtures declare `^0.1.0` against a `0.1.0` host or SDK. With a minimum supported version of `0.2.0` these no longer start, so fixtures move to `^0.2.0` or `>=0.2.0` and default host versions to `0.3.0`. Using `0.3.0` rather than `0.2.0` lets the tests prove the caret case. The `0.0.0` tests are inverted to show that the check runs.

## Risks / Trade-offs

- [Local plugins declaring `*` or `>=0.1.0` stop after the upgrade] → Breaking note in the changeset, a warning on every `build` and `watch`, and a host log that names the minimum supported version. Registry plugins are unaffected, because pack already required a core lower bound of at least `0.2.0`.
- [A host built from `main` between releases reports the last released version, so a plugin that targets unreleased API with `>=<next>` will not start on it] → abinest/docs#32 documents keeping the lower bound at the latest released version while developing.
- [The upper bound is ignored, so a plugin cannot opt out of a future host] → Intended by #144. Breaking removals raise the minimum supported version instead.
- [Removing exports from `@abinest/contracts/plugin-engines` breaks an external importer] → None is known. The subpath is not part of either SDK. The changeset marks it breaking.

## Migration Plan

No data or configuration migration. Ship in 0.3.0 together with the changeset. Rollback is a revert of the release: no state is written differently.
