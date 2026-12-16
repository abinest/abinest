# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-engines-abinest` from the latest `origin/main`; verify `git branch --show-current` prints `feat/add-engines-abinest`

## 2. Contracts

`@abinest/api` and `@abinest/cli` do not typecheck between 2.1 and the end of their own groups, because `engines.core` and `engines.sdk` become optional here.

- [x] 2.1 Change `pluginEnginesSchema` to accept exactly `{ abinest }` or `{ core, sdk }`, with `core` and `sdk` marked `@deprecated 0.3.0` (design: Schema). Cover in `manifest.schema.spec.ts` both accepted forms, both forms together, mixed keys, missing keys, an unknown key, an invalid range per form, and that a wrong combination's message names both accepted forms; verify `pnpm exec turbo run lint typecheck test --filter=@abinest/contracts` passes
- [ ] 2.2 Add `declaredEngineRange`, `PLUGIN_ENGINES_ABINEST_SINCE` and the lower-bound comparison against it to `@abinest/contracts/plugin-engines` (design: One helper resolves the form). Cover in `engines.spec.ts` both forms, that `sdk` is ignored, and ranges below, at and above `0.3.0`; verify `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts` passes

## 3. API

- [ ] 3.1 Check the declared range against the single `@abinest/api` version: `PluginHostVersions`, `readHostVersions`, `engineRejection`, the launch check and the registry catalog (design: API). Move test fixtures and injected host versions to the new shape, keep old-form tests, and cover the scenarios of "Host checks engines lower bounds at launch" and "Release compatibility is computed by the host", including the field named in each log line and an `engines.sdk` range newer than the host; verify `pnpm exec turbo run lint typecheck test --filter=@abinest/api` passes
- [ ] 3.2 Log the deprecation warning in `PluginHost.launch`, once per plugin id per process (design: Deprecation warning lives in `PluginHost.launch`). Cover every scenario of "Host warns once about deprecated engines keys"; verify `pnpm exec turbo run lint typecheck test --filter=@abinest/api` passes

## 4. CLI

- [ ] 4.1 Switch `checkEngines`, the listing minimum-version check and the upper-bound warning to the declared range, so `engines.sdk` takes part in none of them. Cover the scenarios of "Abinest bundler commands check the engines range against the SDK", "Bundler warns about a lower bound below the minimum supported version" and "Pack requires listing information"; verify `pnpm exec turbo run lint typecheck test --filter=@abinest/cli` passes
- [ ] 4.2 Add the deprecated-keys warning to `checkEngines`, and the older-host warning and `>=0.3.0` suggestions to pack (design: CLI). Cover the scenarios of "Bundler warns about deprecated engines keys", "Pack warns about an abinest range that admits older hosts" and "Pack warns about an engines upper bound", including that `pack` prints the deprecation warning once; verify `pnpm exec turbo run lint typecheck test --filter=@abinest/cli` passes
- [ ] 4.3 Make `loadPluginManifest` report schema failures as a `PluginBuildError` with readable text. Cover the scenarios of "Bundler reports manifest errors as text" through `runAbinest`, for `build` and `pack`, asserting the message is not JSON and no stack trace is printed; verify `pnpm exec turbo run lint typecheck test --filter=@abinest/cli` passes

## 5. Integration

- [ ] 5.1 Verify `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts --filter=@abinest/api --filter=@abinest/cli` passes

## 6. Changesets and docs

- [ ] 6.1 Add `.changeset/add-engines-abinest.md` with a minor bump for `@abinest/contracts`, `@abinest/api` and `@abinest/cli`, covering the new key, the deprecation, that 0.2.x cannot read `engines.abinest`, the CLI now checking `engines.core` against the installed SDK, `engines.sdk` no longer being checked, and the contracts type change. Revise `.changeset/plugin-engines-lower-bound.md` so it no longer says that `engines.sdk` is checked or quotes the replaced log messages; verify the two files do not contradict each other or the delta specs
- [ ] 6.2 Run the `check-docs-impact` skill on the finished diff and write the affected `abinest/docs` pages (branch `next`) into the notes for the pull request description, with a link to abinest/docs#32; verify the list covers at least:
  - `plugins/manifest.md`: example and the `engines` section
  - `plugins/packaging.md`: SDK compatibility check and the `engines.core` listing item
  - `plugins/overview.md`: the Checked lifecycle step
  - `plugins/publishing-to-registry.md`: the manifest in the index example
  - `reference/cli.md`: listing items and the engines check paragraph
  - `self-hosting/features/plugins.md`: the Compatibility section
  - `self-hosting/upgrading.md`: the plugin steps, and that plugins on `engines.abinest` do not run after a rollback to 0.2
  - every page that says "These APIs need `engines.sdk` `^0.2.0`": `plugins/panel/{composer-actions,current-user,embeds,i18n,realtime,rooms}.md`, `plugins/server/{embeds,host-reads,realtime}.md`, and the room type paragraph in `plugins/server/define-plugin.md`

## 7. Pull request

- [ ] 7.1 Commit the remaining work, push the branch, and open a pull request against `main`
