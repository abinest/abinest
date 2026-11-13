# Design

## Context

- `PluginsService.onModuleInit` discovers plugins, upserts install rows, ensures personas and calls `host.launch(plugin)`. `setEnabled` calls `host.stop` / `host.launch`. `PluginHost.launch` checks the entry, runs `CREATE SCHEMA IF NOT EXISTS` when `storage` is true, and starts a `PluginSupervisor` with `db.migrate = manifest.storage === true`. `host.find` re-reads `plugin.json` from disk on every call.
- `PluginSupervisor` owns one worker. A new `PluginHost.launch` creates a fresh supervisor and a fresh `Worker`, so a new worker sees the current `dist/index.js` with no module cache to bust. This is the seam `run-plugins-in-worker-threads` left for this change.
- The plugin SDK `runPrismaMigration` is a no-op when `app.db.migrate` is false, so passing false is enough to skip migrations; no SDK or plugin change.
- `abinest watch` (esbuild) already rebuilds `dist/index.js` and, by spec, never signals the host. `nest start --watch` only watches `apps/api`, so plugin output does not restart the API.
- Root `pnpm dev` is `turbo run dev --filter=@abinest/api --filter=@abinest/panel`, so plugin `dev` scripts are not started. This stays as is.
- chokidar v4 has no glob support; paths must be given explicitly.

## Goals / Non-Goals

**Goals:**

- Saving a plugin build (or manifest) reloads only that plugin within about a second, with no API restart.
- On by default in development, off in production and test, overridable by one env var.
- Reload never applies migrations.
- Reuse existing `stop` / `find` / `ensurePersona` / `launch`; no change to the supervisor, registries, SDK or bundler.

**Non-Goals:**

- Blue/green swap, preserving in-flight requests, keeping the last working version on a broken build.
- Detecting plugin folders added or removed at runtime.
- Triggering `abinest watch` from the API, or starting plugin watchers from root `pnpm dev`.
- Admin API or panel UI for reload.

## Decisions

### D1. Watch `dist/index.js` and `plugin.json`, not `src`

The bundler already turns `src` into `dist`. Watching `dist` means one build, no timing guess, and keeps the "bundler does not notify the host" rule. The watcher is given the explicit paths `<root>/dist/index.js` and `<root>/plugin.json` for each plugin from `host.discover()`, because chokidar v4 has no globs and a `pluginsDir` watch would walk `node_modules`. chokidar watches by parent directory, so a file that does not exist yet (first build) is picked up when it appears. Plugin folders created after boot are not discovered (non-goal).

*Alternative:* watch `src` and run esbuild inside the API. Rejected: duplicates the bundler and couples the host to it.

### D2. Reload orchestration lives in `PluginsService.reload`; the watcher only emits

`PluginWatcher` (new provider in the plugins module) turns file events into `service.reload(pluginId)`. The service already owns `enabled` and personas, and `PluginHost` stays free of Prisma. Reload steps:

```
reload(id):
  row = prisma.pluginInstall.findUnique(id)
  if !row or !row.enabled -> return
  host.stop(id)
  plugin = host.find(id)          // manifest re-read from disk
  if !plugin -> log, return       // unreadable manifest leaves plugin down
  if !ensurePersona(...) -> return
  host.launch(plugin, { migrate: false })
```

`host.launch` gets an options argument `{ migrate?: boolean }`. Default stays "migrate when `storage` is true" (boot and enable). With `migrate: false` the schema DDL still runs (idempotent, covers `storage` flipping to true) but `db.migrate` passed to the worker is false. If `storage` flips to true on reload and tables are missing, the developer disables and enables the plugin or restarts the API; this is accepted dev behavior and documented.

### D3. Per-plugin debounce and serialization

```mermaid
sequenceDiagram
    participant FS as dist/index.js + plugin.json
    participant W as PluginWatcher (chokidar)
    participant Q as per-plugin state (timer, running, dirty)
    participant S as PluginsService.reload
    participant H as PluginHost
    participant SV as PluginSupervisor (old / new)
    participant DB as PrismaService

    FS->>W: change / add event
    W->>Q: schedule(pluginId) - reset debounce timer
    Note over Q: timer fires after quiet period
    Q->>Q: running? mark dirty and wait : mark running
    Q->>S: reload(pluginId)
    S->>DB: find install row
    alt row missing or enabled = false
        S-->>Q: no-op
    else enabled
        S->>H: stop(pluginId)
        H->>SV: old.stop() (rpc.stop, then terminate)
        S->>H: find(pluginId) - re-read plugin.json
        S->>DB: ensurePersona (create / rename)
        S->>H: launch(plugin, migrate false)
        H->>H: access(dist/index.js), CREATE SCHEMA IF NOT EXISTS
        H->>SV: new PluginSupervisor, start() with db.migrate = false
        SV-->>H: registrations committed, running
        H-->>S: true / false (logged on false)
    end
    S-->>Q: done
    Q->>Q: dirty? clear dirty, schedule again
```

State per plugin is `{ timer, running, dirty }` in the watcher. A change during a reload sets `dirty`; when the reload ends, one more reload is scheduled. The debounce is a constant (300 ms), not configurable: esbuild writes the file once per build and the quiet window only absorbs editor/bundler bursts and partial writes. The watcher never throws into chokidar; errors from `reload` are caught and logged with the plugin id.

### D4. Stop-then-start with a short gap

Registries reject duplicate `method+path` and command names, so a second worker cannot register next to the old one. A swap would need an atomic "replace" in the registries. For development the 100-300 ms gap (routes answer 404, in-flight calls rejected by `$close` as 500) is accepted. A failed new start leaves the plugin down; the next save retries, because `reload` does not depend on the old supervisor's state (a worker that already died is reloaded the same way; `host.stop` on a missing supervisor still clears registries).

### D5. Config and gating

`PLUGINS_WATCH`: `z.preprocess(emptyToUndefined, ...)` boolean (accepting `true`/`false` strings like the other feature flags), optional in the schema. `AppConfigService.pluginsWatch` resolves it: explicit value wins, otherwise `NODE_ENV === "development"`. The watcher is created in a provider factory that returns a no-op when the flag is false and loads `chokidar` with a dynamic `import()` only when true, so production and test never load it and no file handles are opened in unit tests. Follows the API rule: config only through `AppConfigService`.

The watcher starts after `PluginsService.onModuleInit` has launched plugins (it needs the discovered list) and closes in `onModuleDestroy` (`watcher.close()`, clear timers; a reload in flight is awaited with the existing stop timeouts).

### D6. Dev workflow stays two explicit processes

Root `pnpm dev` is unchanged (API + panel). A developer working on a plugin additionally runs `pnpm --filter @abinest/plugin-hello dev` (`abinest watch`). The loop is `src` save → esbuild → `dist/index.js` → chokidar → reload. No change to turbo, the bundler or plugin packages.

## Risks / Trade-offs

- [Partial reads] A reload could start from a half-written `dist/index.js`. → Debounce quiet window; a failed start is retried by the next event; esbuild writes whole files.
- [Migrations skipped on reload] A new migration in the plugin is not applied by reload and `hello_calls`-style tables can be missing or stale until disable/enable or API restart. → Intended (decision from exploration); documented in `.env.example` and `ARCHITECTURE.md`.
- [Gap during reload] Requests in the gap 404 or fail. → Dev only, accepted (D4).
- [Reload storm] A bundler that rewrites continuously would reload repeatedly. → Serialization (one running, one pending) bounds concurrent work.
- [Watcher left on by mistake] A deployment that sets `NODE_ENV=development` would watch plugin files. → Explicit `PLUGINS_WATCH=false` overrides; production defaults off.
- [Interaction with crash policy] Reload revives a dead plugin on file change. → Compatible: the "no automatic restart" requirement is about failures, not developer-triggered file changes.
- [chokidar v4 on macOS/Linux] Watching a file in a directory that does not exist yet (`dist/` before the first build) may not fire. → Also watch the plugin root's `dist` directory path; verified in the watcher test (task 3.2).

## Migration Plan

No database, contract or HTTP change. Add the dependency and env var; default behavior in production is unchanged. Rollback: revert, or set `PLUGINS_WATCH=false` to turn watching off without a deploy.

## Open Questions

- None blocking. Whether to watch for new plugin folders at runtime is deferred.
