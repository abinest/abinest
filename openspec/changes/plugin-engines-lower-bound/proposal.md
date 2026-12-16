# Proposal

## Why

The host starts a plugin only when its own version satisfies the full `engines.core` and `engines.sdk` ranges. All packages are released in lockstep on 0.x and plugins declare caret ranges such as `^0.2.0`, which end below the next minor, so every monthly release stops every installed plugin even when the plugin API did not change. `plan-poker` declares `^0.2.0` and stops on 0.3.0 unless this ships in that release (issue #145, part of #144).

## What Changes

- The host checks each engines range by its lower bound only: a range is accepted when `minimum supported version <= lower bound <= host version`, both compared by their `major.minor.patch` part. Upper bounds are ignored.
- The minimum supported version, `0.2.0`, is exported as a constant from `@abinest/contracts/plugin-engines`. 0.2.0 replaced `app.embeds.publish` with channels, so plugins targeting 0.1.0 stay rejected.
- The same rule applies to `engines.core` (against the host `@abinest/api` version) and `engines.sdk` (against the host `@abinest/plugin-sdk-server` version) at plugin start, enable, reload, update and registry install, and in the marketplace catalog's `compatible` flag.
- A rejection names its reason in the API log: a lower bound below the minimum supported version names the minimum supported version, a lower bound newer than the host names the host version. A range that matches no version has no lower bound and is rejected as below the minimum supported version.
- `abinest build`, `watch` and `pack` fail when the bundled `@abinest/plugin-sdk-server` is older than the lower bound of `engines.sdk`, and warn when the lower bound of `engines.core` or `engines.sdk` is below the minimum supported version.
- `abinest pack` rejects a lower bound below the minimum supported version for `engines.core` and `engines.sdk`, replacing the `engines.core`-only `PLUGIN_LISTING_MIN_CORE` rule, and warns when a range has an upper bound, suggesting a `>=` range.
- **BREAKING**: Plugins whose range starts below `0.2.0`, including `*`, `<1.0.0` and `>=0.1.0`, no longer start.
- **BREAKING**: The `0.0.0` bypass is removed. A host whose core version is `0.0.0` checks plugins like any other version, and the CLI checks a `0.0.0` SDK. Workspace packages carry real versions, so no supported build reports `0.0.0`.
- **BREAKING** (`@abinest/contracts/plugin-engines`): `checkPluginEngines`, `isUnversioned`, `allowsCoreBelow` and `PLUGIN_LISTING_MIN_CORE` are removed and replaced by a single-range check, a lower-bound helper, an upper-bound helper and the minimum supported version constant.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugins`: the manifest engines requirement drops the rule that `*` is satisfied by every version; the launch check moves from full-range satisfaction to the lower-bound rule with reason-specific logs; the unversioned-host bypass is removed; the bundler SDK check compares the bundled SDK with the lower bound and warns about a lower bound below the minimum supported version; the unknown-SDK skip keeps only the unresolvable case.
- `plugin-archive`: pack's SDK check follows the bundler rule, the listing rule rejects a lower bound below the minimum supported version for both engines fields, and pack warns about upper bounds.
- `plugin-registry`: release compatibility follows the lower-bound rule and no longer has an unversioned-host exception.

## Impact

- `packages/contracts/src/plugins/engines.ts` and its tests: new exports, removed exports.
- `apps/api/src/plugins/plugin-host.ts` and `plugin-registry.catalog.ts`: one shared engines check, new log messages, no unversioned path.
- `packages/cli/src/engines.ts`, `listing.ts`, `pack.ts`: lower-bound SDK check, minimum-version warnings, minimum-version rejection in pack, upper-bound warning.
- Test fixtures across `apps/api/test` and `packages/cli/test` that declare `^0.1.0` against a `0.1.0` host move to ranges and versions at or above the minimum supported version.
- No database, API endpoint, panel or environment changes.
- Released packages: `@abinest/contracts`, `@abinest/api`, `@abinest/cli` need a changeset.
- Outside this repo: `abinest/plugin-template` and `plan-poker` keep working with `^0.2.0` but get the pack upper-bound warning until they switch to `>=0.2.0`. Docs are tracked in abinest/docs#32. `engines.abinest` is a separate change (#146) that reuses the single-range check.
