# Design: add-plugin-dev-hot-reload

## Context

See proposal.md for motivation. Requirements live in `specs/plugins/spec.md`.

`openspec/specs/` has no archived `plugins` capability yet; the in-flight `add-plugin-server-sdk` change is the current contract. That host imports `dist/index.js` once, keeps the export in a `loaded` Map, and re-`start`s the same object on enable. `@abinest/cli` only has `abinest build`. `PLUGINS_DIR` already overrides the scan root (default `cwd/../../plugins`). Nest `--watch` tracks `apps/api/src` plus mail assets, not `PLUGINS_DIR`.

No Prisma change. Panel unchanged.

## Goals / Non-Goals

**Goals:**

- Fresh ESM import on every `start`.
- Development-only recycle when an enabled plugin's `dist/index.js` changes, without killing the API process.
- `abinest watch` as the author-side rebuild.

**Non-Goals:**

- Nest CLI / `watchAssets` integration.
- Following directory symlinks during scan.
- Discovering a new plugin folder without process start.
- A second plugins directory alongside the default (override replaces the root).

## Decisions

### Recycle in the host, rebuild in the bundler

```mermaid
flowchart TD
  Src["plugin src/index.ts"] --> Cli["abinest watch"]
  Cli --> Dist["PLUGINS_DIR/id/dist/index.js"]
  Dist --> Watch["dev fs.watch on plugin root"]
  Watch --> Debounce["debounce"]
  Debounce --> Stop["host.stop pluginId"]
  Stop --> Import["import dist/index.js?t=mtime"]
  Import --> Start["definition.start AppCtx"]
  Start --> Routes["RouteRegistry for pluginId"]
```

```mermaid
sequenceDiagram
  participant Author
  participant Cli as abinest watch
  participant Dist as dist/index.js
  participant Host as PluginHost
  participant Gw as PluginGateway

  Author->>Cli: save src
  Cli->>Dist: esbuild rebuild
  Host->>Host: watch event debounce
  Host->>Host: stop then start
  Author->>Gw: GET /api/v1/ext/id/path
  Gw->>Host: registry lookup
  Host-->>Gw: new handle
```

Nest process restart was rejected: `PLUGINS_DIR` is a runtime path, Nest watch is static `sourceRoot`, and a restart is the wrong reaction. Loading `src` in development was rejected: entry stays `dist/index.js`.

### Fresh import on every start

`PluginHost.start` MUST drop any `loaded` entry for that id, then `import(fileURL + '?t=' + Date.now())` (or equivalent query). `start` while already running stays a no-op. Recycle is `stop` then `start`. Admin enable therefore picks up a replaced dist without a watcher.

Alternative considered: re-import only when mtime changes. Extra state for little gain; enable is rare.

### Watch gated on `NODE_ENV=development`

`AppConfigService.nodeEnv === "development"` starts watches after boot reconcile and when PATCH enables. Production and `test` do not. `!isProduction` would start watchers in test.

Watch the plugin root (not only an existing file) so a later `dist/index.js` create still fires. Ignore other paths. Debounce short enough to skip partial esbuild writes. Disabled plugins: unwatch, do not `start`. Failed `start` after a change: same isolation as boot; keep watching so the next good dist retries.

`node:fs.watch` — no chokidar. Close watchers on disable and module destroy.

### abinest watch

Share the existing esbuild options (`bundle`, ESM, `node22`, `@abinest/plugin-sdk-server` external, folder/`id` check). `abinest build` stays one-shot. `abinest watch` uses `esbuild.context().watch()`. Failed rebuild does not write a misleading bundle; host sees no dist change and keeps the last good module.

`plugins/hello` `dev` script: `abinest watch`. Root `pnpm dev` stays `--filter=@abinest/api --filter=@abinest/panel`. External authors run watch in their folder; API only needs `PLUGINS_DIR` pointing at that parent.

### `PLUGINS_DIR` as the local escape hatch

Unset: first-party `/plugins`. Set: that absolute/relative parent replaces the default for scan, start, and watch. Document in `apps/api/.env.example` that the value is the parent of plugin folders (`id/` children), not a plugin root. No new env.

An out-of-repo plugin still needs `@abinest/plugin-sdk-server` (and the CLI) resolvable from its own tree (`file:` to the monorepo packages). The host import runs in the plugin file's package scope because the SDK is external.

## Risks / Trade-offs

- **[Risk]** Plugin `stop` is optional; timers or listeners leak across recycle. → Mitigation: first-party / local trusted plugins; document start-after-stop; host still clears routes.
- **[Risk]** `fs.watch` can double-fire or miss on some network mounts. → Mitigation: debounce; development-only; authors can PATCH enable as a fallback because `start` re-imports.
- **[Risk]** Query-string imports accumulate in the ESM cache. → Mitigation: acceptable in a long-lived dev process; production does not watch.
- **[Trade-off]** Override `PLUGINS_DIR` hides in-repo `hello` for that process. Accepted: one scan root.

## Migration Plan

No schema or data change. Deploy is additive CLI + host behavior. Rollback: revert the release; existing dist and `plugin_installs` stay valid.

## Open Questions

None that change specs or tasks.

## Manual verification

After `abinest watch` in a plugin root and API `NODE_ENV=development`: change the ping handler body, wait for dist rebuild, `GET /api/v1/ext/<id>/ping` returns the new JSON without restarting the API. Point `PLUGINS_DIR` at another parent and confirm in-repo hello is absent from `GET /api/v1/plugins`. Browser sign-off is not implementation work.
