---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/cli": minor
---

A plugin keeps running after abinest is upgraded. `engines.core` and `engines.sdk` are now checked by the lowest version their range allows, and the upper bound is ignored, so a plugin that declares `^0.2.0` starts on 0.3.0.

- The API starts a plugin when the lower bound of both ranges is at least the minimum supported version, `0.2.0`, and at most the version the instance runs. The marketplace marks registry releases as compatible by the same rule.
- A plugin that is not started logs one error per range: `engines.core ^0.1.0 is below the minimum supported version 0.2.0`, or `engines.core >=0.4.0 needs core 0.4.0 or newer, host core is 0.3.0`.
- `abinest build`, `watch` and `pack` fail when the installed `@abinest/plugin-sdk-server` is older than the lower bound of `engines.sdk`. A newer SDK no longer fails the check.
- `abinest build` and `watch` warn about a range below the minimum supported version. `abinest pack` rejects one, now for `engines.sdk` as well as `engines.core`.
- `abinest pack` warns about a range with an upper bound, such as `^0.2.0`, and suggests a `>=` range.
- No database migration.

**Breaking:** a plugin whose `engines.core` or `engines.sdk` allows a version older than `0.2.0` is no longer started. This includes `*`, `<1.0.0` and `>=0.1.0`. Set both ranges to `>=0.2.0` or newer.

**Breaking:** version `0.0.0` no longer skips the checks, neither for an instance that reports it nor for an SDK installed with it.

**Breaking:** `@abinest/contracts/plugin-engines` no longer exports `checkPluginEngines`, `isUnversioned`, `allowsCoreBelow`, `PLUGIN_LISTING_MIN_CORE`, `PluginEngineMismatch` or `PluginEngineVersions`. Use `checkEngineRange` and `PLUGIN_MIN_SUPPORTED_VERSION`.
