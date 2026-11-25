# Tasks

## 1. Plugin bundler watch

- [x] 1.1 Extract shared esbuild options from `buildPlugin` and add `watchPlugin` using `esbuild.context().watch()` with the same folder/`id` check, ESM `dist/index.js` emit, and `@abinest/plugin-sdk-server` external. Verify a unit test starts watch on a fixture, rewrites `src/index.ts`, and sees `dist/index.js` update while the watch stays open; mismatch folder/`id` still exits without a misleading bundle.
- [x] 1.2 Accept `abinest watch` in the bin (keep `build`). Verify `--help`/unknown command still prints `usage: abinest build|watch` (or equivalent) and `watch` is the only new command.

## 2. Host fresh import

- [x] 2.1 Change `PluginHost.start` so a non-running plugin drops any `loaded` entry and imports `dist/index.js` with a cache-bust query. `start` while running stays a no-op. Verify a unit test: start, stop, replace `dist/index.js` with a different handle return, start again, registry lookup returns the new handle without creating a second process.

## 3. Development recycle watch

- [x] 3.1 Add host helpers to watch an enabled plugin root with `node:fs.watch` (debounce, only `dist/index.js` create/change), `stop` then `start` on fire, unwatch on disable, and close watchers on destroy. Do not watch in callers unless they opt in. Verify unit tests: replacing dist while watching reloads routes; a dist change while unwatched/disabled does not `start`; a throwing `start` after a change leaves the host up with no routes for that plugin.

## 4. API wiring

- [x] 4.1 After boot reconcile, when `nodeEnv === "development"`, watch each enabled plugin under `pluginsDir`; on PATCH enable start watching, on PATCH disable unwatch and `stop`. Do not watch when `nodeEnv` is `test` or `production`. Verify API plugin tests still pass with the default test env (no leftover watchers) and a development-gated unit test starts a watch only when `nodeEnv` is `development`.
- [x] 4.2 Add `dev` script `abinest watch` on `plugins/hello`. Update `apps/api/.env.example` so `PLUGINS_DIR` is described as the parent of plugin folders and as the local override that replaces first-party `/plugins`. Verify hello `package.json` has that script and the example comment names parent-not-root. Do not add hello to root `pnpm dev` filters.

## 5. Touched-package checks

- [x] 5.1 Run lint, typecheck, tests, and builds for `@abinest/cli`, `@abinest/plugin-sdk-server`, `@abinest/plugin-hello`, and `@abinest/api`. Verify they pass for this change.

## Workflow follow-up

- Archive `add-plugin-server-sdk` before this change so `openspec/specs/plugins` exists; this delta's MODIFIED requirement needs that main spec.
