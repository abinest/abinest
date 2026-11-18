# Proposal

## Why

Today plugins are loaded into the API process with `import()`; the `handle` functions run directly in Nest's event loop. A plugin's synchronous loop freezes the API, a memory leak takes the API down with an OOM, and `process.exit()` or an uncaught error can kill the whole process. Before the number of plugins and the capability list grow, now is the time to put fault isolation in the host: one `worker_threads` worker per plugin separates a plugin's crash and hang from the API.

This change provides **fault isolation**, not a security boundary: the worker runs in the same process and `fs`, `process.env` and `child_process` access continue. Hot reload is the subject of a separate change; this change paves its way by setting up a worker per plugin but adds no reload.

## What Changes

- `PluginHost` stops loading a plugin with `import()`; it starts a separate `worker_threads` worker for each running plugin. The plugin `dist/index.js` is loaded inside the worker, and `start`/`stop` and all `handle` calls run in the worker.
- The communication between the host and the worker is two-way RPC over **birpc**: the host calls `start`/`stop`/`invoke`/`ping`; the worker calls `log` and `messages.send`.
- Route and command registrations are **buffered** in the worker during `start`; when `start` returns successfully, the host validates them all atomically and writes them to the registries. If a single registration is invalid (duplicate, `public` non-GET, invalid path, invalid command name), none is registered, `start` counts as failed and the worker is terminated. The `@abinest/plugin-sdk-server` surface and the `PluginAppCtx` the plugin author sees do not change.
- The `handle` in the registries is now a proxy routed to the worker. The gateway and command listener call shape stays the same.
- A worker death (error, OOM, `process.exit`, deadlock) makes only that plugin `running: false`: registrations are cleared, pending calls are rejected, `enabled` does not change, there is **no automatic restart**.
- A route `invoke` timeout returns `504` `PLUGIN_TIMEOUT` and does not kill the worker. A worker whose event loop is locked up is terminated when the periodic liveness ping goes unanswered.
- `stop`: `stop` is called on the worker (with a timeout), then the worker is `terminate()`d in every case. The `?t=Date.now()` cache-bust hack is removed.
- `PLUGIN_*` env variables are added to the host config (start/stop/invoke timeouts, ping interval and miss limit, worker `maxOldGenerationSizeMb`), all with defaults.
- `ErrorCode.PLUGIN_TIMEOUT` (504) is added to contracts.
- The worker entry, protocol types and supervisor live under `apps/api/src/plugins/`; no worker or birpc knowledge enters the SDK. The worker entry does not import Nest/Prisma/config; config is passed with `workerData`.
- `plugin-host.test.ts` is rewritten to actually start the worker.

The database does not change: no Prisma model, migration or data work. Panel and Bruno are not affected (the HTTP surface is the same; `PLUGIN_TIMEOUT` is only a new error response).

Out of scope: hot reload / worker respawn, an automatic restart policy, a security sandbox or permission model, child process / network transport, a worker pool.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `plugins`: Plugins run in a worker thread per plugin, not with `import()` in the API process. Registration becomes atomic; worker crash, OOM, timeout and liveness behavior and `PLUGIN_TIMEOUT` are added; the new `PLUGIN_*` host config is defined.

## Impact

- `apps/api/src/plugins`: `plugin-host.ts` (delegates to the supervisor), a new supervisor, worker entry and protocol files, `plugin-gateway.controller.ts` and `plugin-message-command.listener.ts` (timeout/error mapping), `plugin-host.test.ts` and the relevant specs.
- `apps/api/src/config`: `env.schema.ts`, `app-config.service.ts`, `.env.example`.
- `packages/contracts`: `ErrorCode.PLUGIN_TIMEOUT` and the HTTP status mapping.
- Dependency: `birpc` (only `apps/api`), with `pnpm add`.
- Build/test: the worker entry must be findable in the `nest build` output and under `test:plugin-host` (ts-node).
- `@abinest/plugin-sdk-server`, `@abinest/cli`, `plugins/hello`, panel, Bruno, Prisma: do not change.
