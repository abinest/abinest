# Tasks

## 1. Spikes and dependency

- [x] 1.1 Add `birpc` to `apps/api` with `pnpm --filter @abinest/api add birpc` (no hand-edited version) and verify `pnpm install` succeeds and `apps/api/package.json` lists it.
- [x] 1.2 Spike (throwaway, scratchpad, not committed): spawn a worker from `.ts` under `node -r ts-node/register --test` with `execArgv` overridden to `["-r","ts-node/register"]` and `TS_NODE_TRANSPILE_ONLY=1`, and verify it loads without inheriting `--test`. Record the working recipe in design.md D8.
- [x] 1.3 Spike: with two `createBirpc` ends over a `MessageChannel` and `timeout: -1`, verify `$close(err)` rejects pending calls, a `Date` result keeps its type, a function result rejects on the replying side, and an `Error` thrown by a callee arrives as an `Error`. Record any surprise in design.md D2/D6.

## 2. Contracts and config

- [x] 2.1 Add `PLUGIN_TIMEOUT` to `errorCodeSchema` (Plugin domain) and `DEFAULT_STATUS_BY_CODE` as `504` in `packages/contracts/src/errors/error-code.ts`; verify `pnpm --filter @abinest/contracts typecheck test` passes and `defaultStatusForCode("PLUGIN_TIMEOUT")` is 504 in a spec.
- [x] 2.2 Add `en` and `tr` panel locale entries for `PLUGIN_TIMEOUT` next to the other error codes only if `pnpm --filter @abinest/panel typecheck` requires or the neighboring codes carry them; verify panel typecheck passes.
- [x] 2.3 Add the six `PLUGIN_*` fields to `apps/api/src/config/env.schema.ts` (`z.coerce.number().int().positive().default(...)`) and a typed `pluginWorker` getter on `AppConfigService`; verify env-schema specs cover defaults and rejection of `0` and non-numeric values.
- [x] 2.4 Document the variables as commented examples in `apps/api/.env.example` with their defaults; verify the file lists all six names.

## 3. Worker protocol and runtime

- [x] 3.1 Create `apps/api/src/plugins/worker/plugin-worker.protocol.ts` with the `HostFns` / `WorkerFns` types and Zod schemas for `workerData`, `Registrations`, and the `invoke` payload; verify with a unit spec that valid and invalid payloads parse as expected.
- [x] 3.2 Create `apps/api/src/plugins/worker/plugin-worker.entry.ts`: import the entry, `parsePluginDefinition`, build the ctx (`log`/`sendMessage` over birpc, buffering `routes.register` / `commands.register`, `allowRegister` flag), expose `start` / `stop` / `invoke` / `ping`. Verify the entry imports only `node:worker_threads`, `birpc`, `zod`, `@abinest/plugin-sdk-server`, and the protocol file (add an ESLint `no-restricted-imports` override for `plugins/worker/**` and run `pnpm exec turbo run lint --filter=@abinest/api`).
- [x] 3.3 Verify the worker end-to-end through the supervisor tests in group 4; no separate worker-only test harness.

## 4. Supervisor and host

- [x] 4.1 Implement `plugin-supervisor.ts`: spawn with `resourceLimits.maxOldGenerationSizeMb`, entry resolution per design D8, birpc setup with `timeout: -1`, per-call deadline helper, lifecycle states, single `dead` cleanup path (timers, registries, `$close`, `terminate`). Verify with `plugin-host.test.ts` cases for spawn failure and clean stop.
- [x] 4.2 Implement atomic commit: Zod-validate `Registrations`, register proxies in `PluginRouteRegistry` / `PluginCommandRegistry`, `removeAll` + terminate on any failure. Verify tests: one bad route rejects all, duplicate path rejects, duplicate command across plugins rejects, late registration throws in the worker.
- [x] 4.3 Implement `invoke` proxies and error mapping: route timeout becomes `AppException(PLUGIN_TIMEOUT)` without killing the worker, late result dropped, other rejections stay generic. Verify tests: slow handler gives `PLUGIN_TIMEOUT` and plugin stays running; non-cloneable result rejects; thrown message is not exposed.
- [x] 4.4 Implement liveness ping (`unref`'d timers, miss counter) and worker `error` / `exit` handling. Verify tests: synchronous infinite loop is terminated after the configured misses while the test process stays responsive; slow async handler is not terminated; `process.exit` in a handler marks the plugin not running with registrations cleared.
- [x] 4.5 Replace `PluginHost.start` / `stop` / `isRunning` internals with the supervisor, drop `import()` and the `?t=` cache-bust, inject `AppConfigService` settings (module wiring in `plugin-host.module.ts`). Verify `plugin-host.test.ts` is rewritten for workers (no `globalThis` probes; observe via RPC and registries) and `pnpm --filter @abinest/api test:plugin-host` passes.
- [x] 4.6 Contain command failures in `PluginMessageCommandListener` (log, never fail the message); verify `plugin-message-command.listener.spec.ts` covers throw, timeout, and dead-worker cases.
- [x] 4.7 Confirm `PluginsService` behavior is unchanged for failed `start` (API up, `enabled` unchanged, no routes) and that `running` is false after a worker death; verify `plugins.service.spec.ts` and `plugins.http.spec.ts` pass and add a case for the `504` response.

## 5. Build and integration checks

- [x] 5.1 Run `pnpm --filter @abinest/api build` and verify `dist/src/plugins/worker/plugin-worker.entry.js` exists and a worker spawned from the built output loads (smoke script in the scratchpad, not committed).
- [ ] 5.2 Build `plugins/hello` (`pnpm --filter @abinest/plugin-hello build`), start the API, and verify hello starts in a worker: `GET /api/v1/ext/hello/ping` returns the caller `userId`, `GET /api/v1/ext/hello/calls` returns `createdAt` strings, and `/hello` still persists a call and sends the persona message.
- [x] 5.3 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/api --filter=@abinest/contracts` and verify all pass.
- [x] 5.4 Update `ARCHITECTURE.md` (or the plugin section of the API rules/docs if that is where plugin loading is described) to state that plugins run in per-plugin workers as a failure boundary, not a security boundary; verify with `grep -n "worker" ARCHITECTURE.md`.

## Workflow follow-up

- Archive the change after review and sync `plugins` delta specs into `openspec/specs/plugins/spec.md`.
- Separate change: hot reload (terminate and respawn a plugin worker when `dist/index.js` changes).
