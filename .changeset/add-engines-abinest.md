---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/cli": minor
---

A plugin declares the abinest version it needs with one range, `engines.abinest`, in place of `engines.core` and `engines.sdk`.

```json
"engines": { "abinest": ">=0.3.0" }
```

- `engines` is either `{ "abinest" }` or the deprecated `{ "core", "sdk" }`. The two forms cannot be combined.
- abinest 0.2.x cannot read `engines.abinest` and does not discover a plugin that declares it. Keep `engines.core` and `engines.sdk` while a plugin must run on 0.2.x. A plugin that has switched does not run after an instance is rolled back to 0.2.
- With the old keys, `engines.core` is the range that is checked. The API, the marketplace and the CLI do not check `engines.sdk`, so a plugin that needs a newer SDK API has to say so in `engines.core`.
- The API logs a warning when it launches a plugin with the old keys, once per plugin until the API restarts. A plugin that is not started names the field from its manifest, for example `engines.abinest >=0.4.0 needs abinest 0.4.0 or newer, host is 0.3.0`.
- `abinest build`, `watch` and `pack` warn about the old keys. `abinest pack` also warns about an `engines.abinest` range that allows a version older than `0.3.0`.
- `abinest build`, `watch` and `pack` report an invalid `plugin.json` as a list of problems, each with the field it concerns, in place of a JSON dump and a stack trace.
- No database migration.

**Breaking:** `abinest build`, `watch` and `pack` compare the installed `@abinest/plugin-sdk-server` with the lower bound of `engines.core` where they compared it with `engines.sdk`. A plugin whose `engines.core` starts above its installed SDK fails the check until the SDK is upgraded or the range is lowered.

**Breaking:** in `@abinest/contracts`, `core` and `sdk` are optional on `PluginEngines`. Read the range with `declaredEngineRange` from `@abinest/contracts/plugin-engines`.
