---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/cli": minor
---

**Breaking:** plugin `engines` ranges are now enforced.

- The API host compares `engines.core` with its `@abinest/api` version and `engines.sdk` with its installed `@abinest/plugin-sdk-server` version on boot, enable and reload. Versions are compared by their `major.minor.patch` part, so a `0.1.0-snapshot-…` build counts as `0.1.0`. A plugin whose ranges are not satisfied is not started and a warning is logged. No persona user, schema or worker is created for it, and its install row and `enabled` value are kept. A host whose version is exactly `0.0.0` skips the check and logs one warning.
- `abinest build`, `watch` and `pack` fail when `engines.sdk` is not satisfied by the `@abinest/plugin-sdk-server` version resolved from the plugin root. They warn and continue when the SDK cannot be resolved or is `0.0.0`.
- `@abinest/contracts` adds the `@abinest/contracts/plugin-engines` entry with `checkPluginEngines`, `releaseVersion` and `isUnversioned`.
