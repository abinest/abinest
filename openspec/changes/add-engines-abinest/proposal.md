# Proposal

## Why

`plugin.json` declares `engines.core` and `engines.sdk`, but every `@abinest/*` package is released in lockstep, so both ranges always name the same version and the SDK range adds nothing. The manifest schema is strict, so the keys cannot simply be swapped: a host that does not know a key rejects the whole manifest. This change adds the single `engines.abinest` range from #144 in 0.3.0 and deprecates the old pair without breaking existing plugins (issue #146).

## What Changes

- `plugin.json` `engines` accepts `{ "abinest": "<range>" }`. The range is checked by the existing lower-bound rule and minimum supported version against the host's abinest version, which is the `@abinest/api` package version.
- The old form `{ "core": "<range>", "sdk": "<range>" }` is still accepted and is deprecated as of 0.3.0. `engines.core` is used as the abinest range. `engines.sdk` must still be a valid semver range but takes no part in any check.
- A manifest uses exactly one form. Any other combination of `abinest`, `core` and `sdk` fails parse with a message that names both accepted forms. `abinest build`, `watch` and `pack` print manifest errors as readable text instead of a JSON dump of the validation issues.
- The host reads only the `@abinest/api` version. It no longer reads the `@abinest/plugin-sdk-server` version. A launch rejection is logged once, naming the field the manifest uses (`engines.abinest` or `engines.core`).
- At launch, the host logs one deprecation warning per plugin per API process for a manifest with the old keys. Disabled plugins and the registry catalog do not warn.
- The marketplace catalog marks a release compatible by the same rule for either form. A release that declares both forms fails parse and is incompatible.
- `abinest build`, `watch` and `pack`:
  - compare the bundled `@abinest/plugin-sdk-server` with the lower bound of the manifest's range: `engines.abinest`, or `engines.core` in the old form.
  - warn about the old keys and say that hosts older than 0.3.0 cannot read `engines.abinest`.
  - warn about a lower bound below the minimum supported version for that one range.
- `abinest pack` applies its minimum-version rejection and upper-bound warning to that one range. It also warns when the lower bound of `engines.abinest` is below 0.3.0, since no older host can read the key.
- **BREAKING** (old form only): `abinest build`, `watch` and `pack` now fail when the bundled SDK is older than the lower bound of `engines.core`. Before, the CLI compared only `engines.sdk` with the bundled SDK.
- Old-form behaviour that relaxes: `engines.sdk` no longer stops a plugin from starting, no longer makes a registry release incompatible, and no longer makes `abinest build`, `watch` or `pack` fail or warn.
- **BREAKING** (`@abinest/contracts`): `PluginEngines` gains optional `abinest`, `core` and `sdk` become optional and `@deprecated`, and `PluginEngineField` gains `abinest`. A new helper in `@abinest/contracts/plugin-engines` returns the one range a manifest declares and whether it uses the old keys.
- No panel change. `PluginListItem` and every other API response are unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugins`:
  - The manifest engines requirement accepts the two exclusive forms and deprecates the old one.
  - The launch check uses one range against the host's abinest version and logs with the field the manifest uses.
  - A new requirement covers the host's deprecation warning.
  - The bundler SDK check and minimum-version warning use the manifest's range.
  - A new requirement covers the bundler's deprecation warning.
- `plugin-archive`:
  - Pack's manifest validation, minimum-version rejection and upper-bound warning use the manifest's range.
  - Pack warns about an `engines.abinest` lower bound below 0.3.0.
- `plugin-registry`: Release compatibility accepts either form and checks the one range against the host's abinest version.

## Impact

- `packages/contracts/src/plugins/manifest.schema.ts` and `engines.ts`, plus their tests: the engines schema, the range helper and the deprecation markers.
- API:
  - `apps/api/src/plugins/host-versions.ts`, `plugins.types.ts`, `plugin-engines.ts`, `plugin-host.ts`, `plugin-registry.catalog.ts` and `plugin-listing-files.ts`: one host version, one range check, the deprecation warning.
  - API test fixtures and injected host versions across `apps/api/test`.
- CLI:
  - `packages/cli/src/engines.ts`, `listing.ts`, `pack.ts` and `build.ts`: the range used by every check, the deprecation and below-0.3.0 warnings, readable manifest errors.
  - CLI tests and fixtures under `packages/cli/test`.
- No database, API endpoint, panel or environment changes.
- Released packages: `@abinest/contracts`, `@abinest/api` and `@abinest/cli` need a changeset for 0.3.0. The unreleased `.changeset/plugin-engines-lower-bound.md` ships in the same release and describes the two-range behavior, so it is revised too.
- Outside this repo:
  - `abinest/plugin-template` and `plan-poker` keep working with the old keys and get the deprecation warning. They should switch to `engines.abinest` and `^0.3.0` dependencies only after 0.3.0 is published.
  - Docs are tracked in abinest/docs#32.
