# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/plugin-engines-lower-bound` from the latest `origin/main` and verify with `git branch --show-current`

## 2. Contracts: single-range check

- [x] 2.1 In `packages/contracts/src/plugins/engines.ts`, add `PLUGIN_MIN_SUPPORTED_VERSION` (`0.2.0`), `engineLowerBound`, `EngineRangeRejection`, `checkEngineRange` and `engineRangeHasUpperBound` as described in design.md (Contracts API, Upper-bound detection). Remove `checkPluginEngines`, `isUnversioned`, `allowsCoreBelow`, `PLUGIN_LISTING_MIN_CORE`, `PluginEngineMismatch` and `PluginEngineVersions`, and update the top-of-file comment if its reasoning no longer matches the imports. Verify with `pnpm exec turbo run typecheck --filter=@abinest/contracts`
- [x] 2.2 Rewrite `packages/contracts/test/plugins/engines.spec.ts` to cover every scenario of "Engines range lower bound and minimum supported version" in the `plugins` delta: caret on a later minor, lower bound equal to the version, `^0.1.0`/`*`/`<1.0.0`/`>=0.1.0` below the minimum supported version, newer than the version, `>1.0.0 <0.5.0` rejected as below the minimum supported version, alternatives, prerelease parts. Also cover `engineRangeHasUpperBound` for `^0.2.0`, `>=0.2.0 <1.0.0` (true) and `*`, `>=0.2.0`, `^0.2.0 || >=1.0.0` (false), and keep the `releaseVersion` tests. Verify with `pnpm exec turbo run test --filter=@abinest/contracts`
- [x] 2.3 Confirm the panel still does not import the subpath: `grep -r "plugin-engines" apps/panel/src` returns nothing

## 3. API: host and catalog

- [x] 3.1 Add `apps/api/src/plugins/plugin-engines.ts` with `engineRejections(engines, versions)` over `core` and `sdk`. Make `PluginHost.enginesSatisfied` log one error per rejection in the formats from design.md, and remove `uncheckedWarned` and the `isUnversioned` branch. Verify with `pnpm exec turbo run typecheck --filter=@abinest/api`
- [x] 3.2 Make `enginesSatisfied` in `plugin-registry.catalog.ts` return `engineRejections(...).length === 0` and drop its `isUnversioned` branch. Verify with `pnpm exec turbo run typecheck --filter=@abinest/api`
- [x] 3.3 Update the "engines check" block in `apps/api/test/plugins/plugin-host.test.ts` to the scenarios of "Host checks engines lower bounds at launch": caret on a later minor starts, core below the minimum supported version (error names the minimum supported version), core and SDK newer than host (error names host version), prerelease host, `0.0.0` host checked with no disabled-check warning, plus a `*` manifest discovered but not started. Move the default host versions to `0.3.0` and fixtures from `^0.1.0` to `^0.2.0` in the same file. Verify with `pnpm exec turbo run test --filter=@abinest/api`
- [x] 3.4 Update `apps/api/test/plugins/plugin-registry.catalog.spec.ts` to the `plugin-registry` delta scenarios (compatible, incompatible, below the minimum supported version, `0.0.0` host without exception) and remove "accepts every range on an unversioned host". Verify with `pnpm exec turbo run test --filter=@abinest/api`
- [x] 3.5 Move the remaining API fixtures that declare ranges below the minimum supported version or host versions below `0.2.0` to `^0.2.0`/`>=0.2.0` and `0.3.0`. This covers `plugins.service.spec.ts`, `plugins.http.spec.ts`, `plugin-ui.http.spec.ts`, `plugin-watcher.spec.ts`, `plugin-watcher.test.ts`, `registry-index.schema.spec.ts`, `fixtures/plugin-archive.ts`, `rooms/rooms.plugin-rooms.integration.spec.ts` and `auth/register.http.spec.ts`. Keep any fixture whose test is about manifest parsing only. Verify with `pnpm exec turbo run test --filter=@abinest/api`

## 4. CLI: build, watch and pack

- [x] 4.1 Replace `checkSdkEngine` with `checkEngines` in `packages/cli/src/engines.ts` following design.md (CLI): minimum-version warnings for `core` and `sdk`, the unresolved-SDK warning, a failure when the bundled SDK is older than the lower bound of `engines.sdk`, and no `0.0.0` branch. Update `preparePluginRoot` in `build.ts`. Verify with `pnpm exec turbo run typecheck --filter=@abinest/cli`
- [x] 4.2 Update the "SDK engines check" tests in `packages/cli/test/build.spec.ts` to the `plugins` delta scenarios: matching SDK, mismatched SDK (`0.2.0` vs `>=0.3.0`), watch with a mismatched SDK, core not compared, unresolved SDK, workspace-linked `0.0.0` SDK failing, and minimum-version warnings for `engines.core` `^0.1.0` and `engines.sdk` `*` that still exit 0. Move the other build fixtures to `^0.2.0` with an SDK of `0.3.0`. Verify with `pnpm exec turbo run test --filter=@abinest/cli`
- [x] 4.3 In `packages/cli/src/listing.ts`, replace the `allowsCoreBelow` rule with one problem per field (`core`, `sdk`) whose lower bound is null or below `PLUGIN_MIN_SUPPORTED_VERSION`, naming the field, range and minimum supported version and suggesting `>=0.2.0`. Add `engineUpperBoundWarnings(manifest)` and log its results from `packPlugin` after `checkListing`. Verify with `pnpm exec turbo run typecheck --filter=@abinest/cli`
- [x] 4.4 Update `packages/cli/test/pack.spec.ts` and `listing-fixture.ts` to the `plugin-archive` delta: core below the minimum supported version (`^0.1.0`, `*`, `>=0.1.0`), SDK below the minimum supported version, a range that matches no version, the SDK range not satisfied (`0.2.0` vs `>=0.3.0`), upper-bound warning for `^0.2.0` with the archive still written, and no warning for `>=0.2.0` or `^0.2.0 || >=1.0.0`. Move the listing fixture to `>=0.2.0` for both fields. Verify with `pnpm exec turbo run test --filter=@abinest/cli`

## 5. Integration checks

- [ ] 5.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts --filter=@abinest/api --filter=@abinest/cli` and verify every task passes
- [ ] 5.2 Verify no references remain: `grep -rn "checkPluginEngines\|isUnversioned\|allowsCoreBelow\|PLUGIN_LISTING_MIN_CORE" apps packages --include=*.ts` returns nothing outside `node_modules` and `dist`

## 6. Changeset and docs

- [ ] 6.1 Add `.changeset/plugin-engines-lower-bound.md` with `@abinest/contracts`, `@abinest/api` and `@abinest/cli` as `minor`. Add **Breaking** notes for: ranges whose lower bound is below `0.2.0` (including `*`) no longer start, the `0.0.0` bypass is removed, and the `@abinest/contracts/plugin-engines` exports are replaced. Verify with `pnpm changeset status`
- [ ] 6.2 Record the docs impact for `abinest/docs` in abinest/docs#32 or the PR description. Pages: `plugins/manifest.md` (lower-bound rule, minimum supported version, `>=` ranges instead of `^`), `reference/cli.md` (pack minimum-version rejection and upper-bound warning, build/watch minimum-version warning, SDK lower-bound failure), and `self-hosting/features/plugins.md` (log lines that name the minimum supported version or the host version for a stopped plugin)

## 7. Pull request

- [ ] 7.1 Commit the remaining work, push the branch, and open a pull request against `main`
