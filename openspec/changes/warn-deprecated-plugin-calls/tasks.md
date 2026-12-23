# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/warn-deprecated-plugin-calls` from the latest `origin/main` and verify with `git branch --show-current`

## 2. API

- [x] 2.1 Add `deprecatedCall(name, guidance)` to `HostFns` and to `HOST_EVENT_NAMES` in `apps/api/src/plugins/worker/plugin-worker.protocol.ts`. Implement it in `createHostFns` of `plugin-host.ts`: log the warning from design.md once per plugin and function for the life of the process. Verify with tests in `apps/api/test/plugins/plugin-host.test.ts` that:
  - the first report logs the exact text;
  - a repeated report logs nothing, also after the plugin was stopped and launched again;
  - another function and another plugin each log their own warning;
  - a plugin that registers a route and a command and writes to `app.log.info` causes no warning.
- [x] 2.2 Add `apps/api/src/plugins/worker/warn-deprecated.ts` with `warnDeprecated(host, name, guidance)`, which sends `deprecatedCall` once per function. Keep its imports free of Nest, Prisma and config. Verify with `apps/api/test/plugins/worker/warn-deprecated.spec.ts` that repeated calls send one event with the name and guidance, and that a second function sends its own
- [x] 2.3 Verify `pnpm exec turbo run lint typecheck test --filter=@abinest/api` passes

## 3. Panel

- [x] 3.1 Add `apps/panel/src/lib/plugin-deprecation.ts` with `warnDeprecated(pluginId, name, guidance)`, which writes the text from design.md with `console.warn` once per plugin and function. Verify with `apps/panel/test/lib/plugin-deprecation.spec.ts` that:
  - the first call writes the exact text and a repeated call writes nothing;
  - another plugin and another function each write their own warning.
- [x] 3.2 Add a test to `apps/panel/test/lib/panel-plugin-loader.spec.ts` that a plugin which registers a slot and reads its runtime context causes no `console.warn`. Verify `pnpm exec turbo run lint typecheck test --filter=@abinest/panel` passes

## 4. Host developer documentation

- [x] 4.1 Extend step 1 of "Deprecating and removing an item" in `packages/api-baseline/README.md`: a deprecated function of a plugin context also calls `warnDeprecated` in its implementation, with the text of the tag. Name both modules, show one example, and say that no check notices a missing call. Verify `pnpm format:check` passes

## 5. Integration checks

- [x] 5.1 Run `pnpm exec turbo run lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm exec turbo run api:check --filter="@abinest/plugin-sdk-*"` and `pnpm format:check`, and verify all pass
- [x] 5.2 In a scratch copy of the repository, add a `warnDeprecated` call to `users.search` in the worker context and launch a test plugin that calls it twice, is reloaded and calls it again. Verify the host logs one warning, then discard the copy

## 6. Changeset, docs and issues

- [x] 6.1 Add `.changeset/warn-deprecated-plugin-calls.md` with `@abinest/api` and `@abinest/panel` as `minor`. Say where the warnings appear, how often, that no function is deprecated yet, and that there is no database migration. Verify with `pnpm changeset status`
- [x] 6.2 Run the `check-docs-impact` skill on the final diff, against the `next` branch of `abinest/docs`. No existing page describes deprecation. The new compatibility page of abinest/docs#32 has to say that the API log and the browser console name deprecated functions a plugin calls. Draft a comment for that issue and post it only after the user approves. Verify the pull request description links abinest/docs#32
- [x] 6.3 Draft an update to the body of #154: deprecating a context function includes the `warnDeprecated` call, and no check notices when it is missing. Edit the issue only after the user approves

## 7. Pull request

- [ ] 7.1 Commit the remaining work, push the branch, and open a pull request against `main`. Write the title and description in English
