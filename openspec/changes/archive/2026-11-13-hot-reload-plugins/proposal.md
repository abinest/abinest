# Proposal

## Why

While developing a plugin, you have to restart the API by hand after every `dist/index.js` change. The `run-plugins-in-worker-threads` change put the plugin in its own worker: a new worker opens with a clean module registry, and the old `import()` cache problem and the `?t=` hack are gone. So `terminate` + restart has become cheap and safe, and the technical obstacle in front of hot reload is gone. Now is the time to shorten the development loop.

## What Changes

- On the API side, a new `PluginWatcher` (chokidar) watches the `dist/index.js` and `plugin.json` files of every discovered plugin. On a change it is debounced per plugin and calls `PluginsService.reload(pluginId)`.
- `PluginsService.reload` runs serially per plugin: if not `enabled` it does nothing; otherwise it stops the current worker, re-reads the manifest from disk, updates the persona and starts the new worker. Extra events pending during a reload are merged into a single next reload.
- On reload, `db.migrate` is always passed **false**. If `storage` is true, the plugin schema is still guaranteed with `CREATE SCHEMA IF NOT EXISTS`, but the plugin does not run a migration inside `start`. To apply a new migration you have to restart the API or turn the plugin off and on with PATCH (these paths keep using `migrate: true`).
- The watcher is **on by default** only in development: the new `PLUGINS_WATCH` env (boolean) defaults to true when `NODE_ENV === "development"` and false for `production` and `test`; an explicitly given value takes precedence in every environment. When off, `chokidar` is never loaded.
- If a broken build fails the reload, the plugin stays `running: false`, `enabled` does not change, and the error is logged; the next file change retries. The old version is not kept (stop-then-start).
- `pnpm dev` does not change: only the API and panel run. A developer who wants to watch the plugin source runs `pnpm dev` (`abinest watch`) in the relevant plugin folder; `abinest watch` only rewrites `dist` and sends no signal to the host.
- `chokidar` (v4+) is added as an `apps/api` dependency with `pnpm add`.

The database does not change: no Prisma model, migration or data work. The HTTP surface, panel and Bruno are not affected.

Out of scope: a seamless (blue/green) swap, preserving in-flight requests during reload, keeping the last running version on a broken build, detecting added/removed plugin folders, an admin API for reload, `abinest watch` sending a notification to the host.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `plugins`: The "Host does not recycle plugins on dist change" and "API scripts do not watch plugin files" requirements are reversed (watch and reload on in dev, off in prod/test); the `db.migrate` false rule on reload is added to the "Plugin schema is created then migrated before start" requirement; the `PLUGINS_WATCH` config is defined.

## Impact

- `apps/api/src/plugins`: new `plugin-watcher.ts`, `plugin-host.ts` (the migrate option for `launch`), `plugins.service.ts` (`reload`), `plugins.module.ts`/`plugin-host.module.ts` wiring, the relevant specs and `plugin-host.test.ts`.
- `apps/api/src/config`: `env.schema.ts` (`PLUGINS_WATCH`), `app-config.service.ts`, `.env.example`.
- Dependency: `chokidar` (only `apps/api`).
- `ARCHITECTURE.md`: a hot reload note (the "Hot reload ayrı iş" phrase is updated).
- Dependent change: `run-plugins-in-worker-threads` (not yet archived). Its "no automatic restart" rule is about automatic restart after a crash; a reload triggered by a file change does not break this rule.
- `@abinest/plugin-sdk-server`, `@abinest/cli`, `plugins/hello`, panel, Bruno, Prisma: do not change.
