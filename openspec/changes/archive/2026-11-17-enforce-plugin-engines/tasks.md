# Tasks

## 1. Shared compatibility rule in contracts

- [x] 1.1 Add `packages/contracts/src/plugins/engines.ts` with `releaseVersion`, `isUnversioned` and `checkPluginEngines` as described in design.md. Import only `semver/functions/parse` and `semver/functions/satisfies`. Verify with `pnpm --filter @abinest/contracts typecheck`.
- [x] 1.2 Add an `exports` entry `"./plugin-engines"` (with `types` and `default` pointing at the built file) to `packages/contracts/package.json`. Do not re-export the module from the root index. Verify that `node -p "require('@abinest/contracts/plugin-engines').checkPluginEngines"` from `apps/api` prints a function after `pnpm --filter @abinest/contracts build`.
- [x] 1.3 Add `engines.spec.ts` covering: `releaseVersion("0.1.0-snapshot-x")` is `0.1.0`; `^0.1.0` matches `0.1.0` and `0.1.0-snapshot-x`; `^0.1.0` rejects `0.2.0-snapshot-x` and `0.0.0-snapshot-x`; `*` matches a snapshot; `isUnversioned` is true only for `0.0.0`; a call with only `sdk` never reports `core`; each mismatch carries field, range and version. Verify with `pnpm --filter @abinest/contracts test`.
- [x] 1.4 Confirm the panel does not pull in the new code: `grep -r "plugin-engines" apps/panel/src` returns nothing, and `pnpm panel:build` output size is unchanged within noise.

## 2. Host versions in the API

- [x] 2.1 Add `apps/api/src/plugins/host-versions.ts` with the `PLUGIN_HOST_VERSIONS` token, the `{ core, sdk }` type and `readHostVersions()`, which walks up by package name for `@abinest/api` (from `__dirname`) and `@abinest/plugin-sdk-server` (from `require.resolve`). Throw with the searched path when a file is missing. Add a jest spec showing that `readHostVersions()` returns the versions in `apps/api/package.json` and `packages/plugin-sdk-server/package.json`. Verify with `pnpm --filter @abinest/api test:unit`.
- [x] 2.2 Register the provider in `PluginHostModule` with `useFactory: readHostVersions` and inject it into `PluginHost` as a new constructor parameter. Update every direct `new PluginHost(...)` (`plugin-host.test.ts`, `plugins.http.spec.ts`, `plugin-ui.http.spec.ts`) to pass versions. Verify with `pnpm --filter @abinest/api typecheck`.

## 3. Enforce engines in `PluginHost.launch()`

- [x] 3.1 In `launch()`, after the already-running check, skip the check and warn once per host instance when `core` is exactly `0.0.0`. Otherwise call `checkPluginEngines(manifest.engines, versions)`, log one warning per mismatch naming the plugin, `engines.<field>`, range and host version, and return false. Verify with the tests in 3.3.
- [x] 3.2 Add `beforeStart?: () => Promise<boolean>` to `LaunchOptions` and call it after the engines check and before the entry check. Return false when it resolves false. Verify with the tests in 3.3.
- [x] 3.3 In `plugin-host.test.ts`, replace "discovers a plugin whose valid engines no real version satisfies" so it covers both halves: the plugin is still discovered, and `launch` returns false without a worker. Add tests for: core mismatch and SDK mismatch, each with warning text; a matching range starts; a snapshot host (`0.1.0-snapshot-x`) starts a `^0.1.0` plugin; `0.2.0-snapshot-x` rejects `^0.1.0`; a `0.0.0` host starts `^0.1.0` and warns once across two launches; a `0.0.0-snapshot-x` host is checked; an incompatible storage plugin creates no schema (the DDL fake is not called); `beforeStart` is not called on mismatch; `beforeStart` returning false skips the entry check and start. Existing fixtures use `^0.1.0`, so pass host versions `0.1.0` (or `0.0.0` where the test is not about engines). Verify with `pnpm --filter @abinest/api test:plugin-host`.

## 4. Move persona behind the check in `PluginsService`

- [x] 4.1 In `onModuleInit`, `setEnabled(true)` and `reload()`, stop calling `ensurePersona` before `launch`. Pass `beforeStart: () => this.ensurePersona(pluginId, manifest, personaUserId)` instead, and keep `migrate: false` on reload. Verify with `pnpm --filter @abinest/api typecheck`.
- [x] 4.2 Update `plugins.service.spec.ts` so the host fake's `launch` invokes `options.beforeStart` when present, keeping the persona tests (create, reuse/rename, no persona, persona create throws, reload rename) meaningful. Add tests showing that a fake `launch` that rejects before `beforeStart` creates no persona user and leaves the persona name unchanged on boot, enable and reload, and that `enabled` is unchanged. Verify with `pnpm --filter @abinest/api test:unit`.
- [x] 4.3 Add or extend an HTTP spec (`plugins.http.spec.ts`) so that PATCHing `enabled: true` for a plugin whose engines the injected host versions do not satisfy returns `enabled: true, running: false`, and the API keeps serving. Verify with `pnpm --filter @abinest/api test`.

## 5. CLI SDK check

- [x] 5.1 Add `packages/cli/src/engines.ts` with `checkSdkEngine(root, manifest, logger)`: resolve the SDK with `createRequire(join(root, "package.json"))`, walk up to its `package.json` by name, warn and return on an unresolved SDK or `0.0.0`, and throw `PluginBuildError` naming `engines.sdk`, the range and the version on a mismatch. Verify with `pnpm --filter @abinest/cli typecheck`.
- [x] 5.2 Call it from `preparePluginRoot` after `loadPluginManifest` and before `mkdir(dist)`, and pass the bundler logger through `buildPlugin` and `watchPlugin`. Verify with the tests in 5.3.
- [x] 5.3 Give the CLI fixtures that create `node_modules/@abinest/plugin-sdk-server` a `package.json` with `name` and `version` `0.1.0`. Add tests in `build.spec.ts`: a matching SDK builds; a `0.3.0` SDK with `^0.1.0` throws with the expected message and writes no `dist/index.js`; `watch` with a mismatch rejects before watching; an unresolvable SDK warns and builds; a `0.0.0` SDK warns and builds; `engines.core` `^99.0.0` does not fail. Add tests in `pack.spec.ts`: a mismatched SDK writes no `.tgz` or `.tgz.sha256`, and an unresolvable SDK warns and writes both. Verify with `pnpm --filter @abinest/cli test`.

## 6. Documentation and release notes

- [x] 6.1 Update the plugin section of `README.md` (the `engines` paragraph): the host enforces both ranges at launch, compared by release part; `0.0.0` disables the check; the CLI enforces `engines.sdk` and warns when the SDK cannot be resolved or is `0.0.0`; `*` opts out. Verify that the old sentence saying ranges are only validated is gone.
- [x] 6.2 Add `.changeset/enforce-plugin-engines.md` with `@abinest/contracts`, `@abinest/api` and `@abinest/cli` as `minor`, with a **Breaking** note matching the proposal. Verify with `pnpm changeset status`.

## 7. Integration checks

- [ ] 7.1 Run `pnpm exec turbo run lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`, and verify that all pass.
- [x] 7.2 Run `openspec validate enforce-plugin-engines --strict` and verify that it passes.
