# Proposal

## Why

In development, the plugin host watches `dist/index.js` and does `stop` + `start` (`migrate: false`) without killing the process. This in-process recycle fights with the Nest boot graph and loads `fs.watch` onto the host. The watch leaves the host; dist is loaded only when the API process restarts. The restart DX that ties Nest to the plugin source is outside this change and will be handled in a separate piece of work.

## What Changes

- The development file watch, debounce, in-process recycle and `closeWatchers` in `PluginHost` and `PluginsService` are removed. The host does only boot reconcile and the admin PATCH `start`/`stop`.
- `abinest watch` only rebuilds `src` → ESM `dist/index.js`; it sends no signal, stamp or touch to the host.
- API `dev` / `start:debug` / production `start` do not watch plugin files. `nest start --watch` watches only `apps/api/src` (and the existing mail assets).
- **Hot reload does not migrate** is removed: the `migrate: false` recycle path is deleted. The next process start uses the boot rules (if `storage` is true, `db.migrate` is true).
- The database does not change. No HTTP, Prisma models, contracts or panel.

Out of scope: restarting the Nest process when plugin `src`/`dist` changes (`node --watch-path`, nest assets, a chokidar wrapper, a stamp). Adding `@abinest/plugin-hello` to the root `pnpm dev`.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `plugins`: The host does not watch dist and does not do an in-process recycle. `abinest watch` only produces the bundle.

## Impact

- `apps/api`: the host/service watch API and its tests.
- `packages/cli`: behavior does not change (build-only watch); no host notify is added.
- No panel, Bruno, Prisma or contracts.
