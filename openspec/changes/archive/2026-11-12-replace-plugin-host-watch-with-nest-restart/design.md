# Design

## Context

See proposal.md for motivation. Requirements live in `specs/plugins/spec.md`.

`PluginHost` watches each enabled plugin `dist/` with `node:fs.watch`, debounces 50ms, then `stop` + `start` with `db.migrate` false. `PluginsService` gates that on `nodeEnv === "development"` and closes watchers on disable / module destroy. `nest start --watch` tracks `apps/api/src` plus mail templates, not `PLUGINS_DIR`. `@abinest/cli` `abinest watch` already rebuilds `src` → `dist/index.js`. Root `pnpm dev` does not run `@abinest/plugin-hello`. No Prisma change. Panel unchanged.

## Goals / Non-Goals

**Goals:**

- Remove in-process plugin recycle from the host.
- Keep `abinest watch` as a dumb rebuild.
- Keep admin PATCH enable/disable in-process (`start` still cache-busts the ESM import).

**Non-Goals:**

- Restarting the Nest process when plugin `src` or `dist` changes.
- Nest CLI `assets` copy of plugin files.
- Loading plugin `src` in development (entry stays `dist/index.js`).
- A custom watch wrapper, stamp file, `node --watch-path`, or host `fs.watch` / chokidar.
- Adding `@abinest/plugin-hello` to root `pnpm dev`.
- EventEmitter / DiscoveryService plugin wiring.
- New env vars.

## Decisions

### Host loses watch entirely

Delete `watchPlugin`, `unwatchPlugin`, `closeWatchers`, `isWatching`, `PluginWatch`, `scheduleReload`, `reloadWatched`, and `watchIfDevelopment`. `onModuleDestroy` no longer closes watchers. Disable still `stop`s. Cache-bust `import(url + '?t=' + Date.now())` stays for PATCH enable.

A replaced `dist/index.js` in a live process keeps the previous handle until the API process starts again (manual restart, or a later DX change). Tests that asserted development watch / in-process recycle / `migrate: false` on dist change go away or become "host does not start on dist change". Boot and PATCH tests stay.

### No plugin watch in API scripts

API `dev` / `start:debug` stay `nest start --debug 127.0.0.1:9229 --watch`. Production `start` / `start:prod` stay `node dist/src/main.js`. None of these watch `PLUGINS_DIR`.

Plugin-triggered Nest restart (`--watch-path`, nest assets, chokidar supervisor, stamp file) is deferred to a later change.

### `abinest watch` stays build-only

No host notify. Root `pnpm dev` stays `--filter=@abinest/api --filter=@abinest/panel`. External authors still run `abinest watch` in their plugin root.

### Boot start is the only start path

No special `migrate: false` recycle. `startIfPossible` already passes `migrate: storage`. Failed `start` keeps the same isolation as boot (API up, `enabled` unchanged).

## Risks / Trade-offs

- **[Trade-off]** Saving hello `src` in development does not reload the running API. Accepted: DX restart is a later change; this change only removes host watch.
- **[Trade-off]** Authors who want a fresh plugin handle must restart the API process themselves (or wait for the follow-up). Accepted.

## Migration Plan

No schema or data change. Deploy is host watch deletion. Production `node dist/src/main.js` never watched. Rollback: revert the host/service deletion; existing dist and `plugin_installs` stay valid.

## Open Questions

None.

## Manual verification

With the API running: replace hello `dist/index.js` without restarting; `GET /api/v1/ext/hello/ping` still uses the previous handle. Stop and start the API process; the new dist is loaded. Browser sign-off is not implementation work.
