# Tasks

## 1. Remove host in-process watch

- [x] 1.1 Delete `PluginHost` watch state and helpers (`watchPlugin`, `unwatchPlugin`, `closeWatchers`, `isWatching`, debounce reload, `migrate: false` recycle). Keep cache-bust import on `start`. Verify `plugin-host.test.ts` no longer watches dist; replacing `dist/index.js` without a new `start` keeps the previous handle; `start` after `stop` still loads the new dist.
- [x] 1.2 Remove `PluginsService` `watchIfDevelopment`, disable-path `unwatchPlugin`, and `onModuleDestroy` watcher cleanup. Verify `plugins.service.spec.ts` no longer expects `watchPlugin` on boot or enable in development, still `stop`s on disable, and default test env leaves no watchers.

## 2. API scripts stay free of plugin watch

- [x] 2.1 Leave API `dev` / `start:debug` as `nest start --debug 127.0.0.1:9229 --watch` and `start` / `start:prod` as `node dist/src/main.js`. Do not add `--watch-path`, a wrapper script, stamp file, or chokidar. Verify those package.json scripts do not reference `PLUGINS_DIR` or `plugins/hello`.

## 3. Bundler stays build-only

- [x] 3.1 Confirm `@app/plugin-bundler` `watchPlugin` / `abitrack watch` still only emit `dist/index.js` inside the plugin root (no stamp or host notify). Verify existing bundler watch tests still pass and the watch `onEnd` path writes nothing outside the fixture root.

## 4. Touched-package checks

- [x] 4.1 Run lint, typecheck, tests, and builds for `@app/api` and `@app/plugin-bundler`. Verify they pass for this change.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.
- Plugin-triggered Nest restart is a later change; do not fold it into this one.
