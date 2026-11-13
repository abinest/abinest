# Tasks

## 1. Dependency and config

- [x] 1.1 Add chokidar (v4 or newer) to `apps/api` with `pnpm --filter @abinest/api add chokidar` (no hand-edited version) and verify `apps/api/package.json` lists it and `pnpm install` succeeds.
- [x] 1.2 Add optional `PLUGINS_WATCH` to `apps/api/src/config/env.schema.ts` (unset allowed, accepts `true`/`false` like the other boolean flags) and a `pluginsWatch` getter on `AppConfigService` that returns the explicit value, else `NODE_ENV === "development"`. Verify env-schema and config specs cover: unset in development is true, unset in production and test is false, explicit false wins in development, explicit true wins in production, invalid value is rejected.
- [x] 1.3 Document `PLUGINS_WATCH` (default behavior, how to turn it off, that reload skips migrations) as a commented example in `apps/api/.env.example`; verify the name appears in the file.

## 2. Reload in host and service

- [x] 2.1 Give `PluginHost.launch` an options argument `{ migrate?: boolean }`: default keeps `migrate = manifest.storage === true`; `migrate: false` still runs `CREATE SCHEMA IF NOT EXISTS` when `storage` is true but passes `db.migrate` false to the supervisor. Verify in `plugin-host.test.ts` that a launch with `migrate: false` reaches `start` with `db.migrate` false, schema DDL still runs, and a default launch still passes true.
- [x] 2.2 Add `PluginsService.reload(pluginId)` per design D2: no-op when the install row is missing or disabled; otherwise `host.stop`, `host.find`, `ensurePersona`, `host.launch(plugin, { migrate: false })`; a failed find, persona or launch is logged and leaves the plugin not running with `enabled` untouched. Verify in `plugins.service.spec.ts`: disabled is not started; enabled is stopped then launched with `migrate: false`; manifest persona rename updates the persona; failed launch keeps `enabled` true; dead plugin is reloaded; enable via `setEnabled` still launches with migrate default.

## 3. Watcher

- [x] 3.1 Implement `plugin-watcher.ts`: for each discovered plugin watch `<root>/dist/index.js` and `<root>/plugin.json` (explicit paths, no globs, no `node_modules` walk), per-plugin 300 ms debounce, per-plugin `{ running, dirty }` serialization per design D3, errors from `reload` caught and logged with the plugin id, `close()` clears timers and the chokidar instance. Verify with a unit spec using a temp plugins dir: one write triggers one reload; a burst triggers one; a change during a running reload triggers exactly one more; two plugins reload independently; `close()` stops further reloads.
- [x] 3.2 Verify with a temp-dir spec that creating `dist/index.js` after the watcher started (first build, `dist/` missing at start) triggers a reload; if chokidar does not report it, also watch the plugin's `dist` directory and re-verify.
- [x] 3.3 Wire the watcher in the plugins module with a provider factory: when `pluginsWatch` is false it returns a no-op and never imports `chokidar`; when true it loads chokidar with a dynamic `import()`, starts after `PluginsService.onModuleInit` has discovered plugins, and closes in `onModuleDestroy`. Verify with a spec that the false path does not import chokidar and does not open watchers, and run `pnpm exec turbo run lint typecheck test --filter=@abinest/api` to verify all pass.

## 4. Docs and end-to-end check

- [x] 4.1 Update `ARCHITECTURE.md` plugin runtime entry: replace "Hot reload ayrı iş" with the dev-only chokidar reload (watches `dist/index.js` and `plugin.json`, stop-then-start, no migrations on reload, `PLUGINS_WATCH`, root `pnpm dev` unchanged). Verify with `grep -n "PLUGINS_WATCH" ARCHITECTURE.md`.
- [ ] 4.2 Manual check with the API in development and hello built: start the API (`pnpm api:dev`), run `pnpm --filter @abinest/plugin-hello dev`, edit the `ping` response in `plugins/hello/src`, and verify `GET /api/v1/ext/hello/ping` returns the new response without an API restart and that the log shows one reload; then introduce a syntax error, verify hello shows `running: false` with `enabled: true` and the API stays up, fix it, and verify hello runs again.
- [ ] 4.3 Run with `PLUGINS_WATCH=false` and repeat the edit from 4.2; verify the old response is served until the API restarts.

## Workflow follow-up

- Archive this change after `run-plugins-in-worker-threads` is archived and its `plugins` delta specs are synced, so the MODIFIED requirements here apply to the up-to-date main spec.
