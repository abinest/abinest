# Tasks

## 1. Contracts: manifest schema with engines

- [x] 1.1 Add `semver` (and its types if needed) to `packages/contracts` with `pnpm --filter @abinest/contracts add`; verify the lockfile updates and install succeeds
- [x] 1.2 Create `packages/contracts/src/plugins/manifest.schema.ts` with `pluginManifestSchema` (including strict required `engines.core` and `engines.sdk` validated through `semver/ranges/valid`, empty string rejected), `PluginManifest`, `PLUGIN_ID_PATTERN`, `PLUGIN_VERSION_PATTERN`, `PLUGIN_ENTRY`, `PLUGIN_UI_ENTRY` and `PLUGIN_UI_STYLE`; export it from `plugins/index.ts`
- [x] 1.3 Enable tests in contracts: remove the `src/**/*.spec.ts` exclusion from `tsconfig.json` and add a `test` script (`node --test dist/*.spec.js`); verify `pnpm --filter @abinest/contracts test` runs
- [x] 1.4 Move `manifest.spec.ts` from `plugin-sdk-server` to contracts, add `engines` to every existing case, and add cases for each `engines` scenario in the delta spec (valid caret, compound and wildcard ranges; invalid range, empty string, non-string, missing key, unknown key, missing `engines`); verify `pnpm --filter @abinest/contracts test` passes

## 2. SDK: stop exporting the manifest

- [x] 2.1 Delete `packages/plugin-sdk-server/src/manifest.ts` and remove its exports from `src/index.ts` without adding a re-export; verify `pnpm --filter @abinest/plugin-sdk-server typecheck` and `test` pass
- [x] 2.2 Search the repository (excluding `node_modules`, `dist`, `openspec/changes/archive`) for the removed names imported from `@abinest/plugin-sdk-server` and verify none remain outside the files covered by tasks 3 and 4

## 3. CLI: use the contracts schema

- [x] 3.1 Change `packages/cli/src/build.ts` to import `pluginManifestSchema` and `PluginManifest` from `@abinest/contracts`, add `@abinest/contracts` to `packages/cli/package.json` with `workspace:*`, and remove the `@abinest/plugin-sdk-server` dependency only if no CLI source imports it afterwards; verify `pnpm --filter @abinest/cli typecheck` passes
- [x] 3.2 Add `engines` to every `plugin.json` fixture in `cli.spec.ts`, `build.spec.ts` and `pack.spec.ts`, and add pack tests for a missing `engines` and an invalid `engines.sdk` that assert a non-zero exit and no `.tgz` or `.tgz.sha256` file; verify `pnpm --filter @abinest/cli test` passes

## 4. API: use the contracts schema

- [x] 4.1 Switch the manifest imports (`pluginManifestSchema`, `PluginManifest`, `PLUGIN_ID_PATTERN`, `PLUGIN_ENTRY`, `PLUGIN_UI_ENTRY`, `PLUGIN_UI_STYLE`) in `plugin-host.ts`, `plugin-slash-command.ts`, `plugin-file-watcher.ts`, `plugins.service.ts`, `plugin-ui.controller.ts` and `plugin-command-registry.ts` to `@abinest/contracts`; keep the SDK imports for definition, route, command and context types and for the worker entry; verify `pnpm --filter @abinest/api typecheck` passes
- [x] 4.2 Keep `@abinest/plugin-sdk-server` in `apps/api/package.json` and verify `pnpm --filter @abinest/api` source still imports it (`plugin-route-registry.ts`, `plugin-worker.entry.ts`, specs)
- [x] 4.3 Add `engines` to every `plugin.json` written by API tests (`plugin-host.test.ts`, `plugin-ui.http.spec.ts`, `plugin-watcher.*`), and add a host test that a manifest without `engines` is skipped without taking down the API and that a valid but out-of-range `engines.core` still starts; verify `pnpm --filter @abinest/api test` passes

## 5. Docs, changeset and cleanup

- [x] 5.1 Remove the three `decouple-package-versions-plugin-compat` references from `openspec/changes/archive/2026-11-15-add-plugin-panel-sdk/proposal.md` and `design.md`, rewording each sentence so it says compatibility enforcement belongs to a later change; verify `grep -rn "decouple-package-versions-plugin-compat" .` (excluding `node_modules`) returns nothing
- [x] 5.2 Document `engines` in the plugin author docs that describe `plugin.json` (find them with a search for `"storage"` in `README.md` and package READMEs), including that the ranges are validated but not yet compared; verify the documented example parses with the new schema
- [x] 5.3 Add a changeset in `.changeset/` for `@abinest/contracts`, `@abinest/plugin-sdk-server`, `@abinest/cli` and `@abinest/api` (`minor`) that states the required `engines` field and the moved imports; verify `pnpm changeset status` lists them
- [ ] 5.4 Run `pnpm exec turbo run lint typecheck test build` for the touched packages and verify all pass
- [x] 5.5 Check the panel build output size before and after the `semver` addition and verify the growth is recorded in the PR description; if it is material, move the manifest to a separate contracts entry point

## Workflow follow-up

- Update `plugin.json` in `hello-plugin` and any other external plugin to add `engines` before upgrading the host.
- Archive the change after review and after the changeset exists.
