# Design

## Context

`PluginHost.start` does `import(dist/index.js?t=Date.now())` on the API main thread, parses the default export, builds a `PluginAppCtx`, and calls `start`. `routes.register` / `commands.register` call the Nest-injected registries directly and throw `AppException` synchronously on duplicates, `public` non-GET, bad paths, and bad command names. The registries store the plugin's `handle` function and `PluginGatewayController` / `PluginMessageCommandListener` invoke it in-process. See proposal.md for motivation.

Constraints:

- `@abinest/plugin-sdk-server` is the plugin author's surface and stays unchanged and free of worker or birpc knowledge.
- A function cannot cross a worker boundary, so handlers stay in the worker and the host stores proxies.
- A worker is a **failure** boundary, not a security boundary (same process, full `fs`/`env`/`child_process`).
- birpc 4.2.0: transport-agnostic (`post`/`on`), default serializer is identity (structured clone through `MessagePort` keeps `Date`), `$close(err?)` rejects all pending calls, timeout is **per instance** (`timeout: -1` disables), `eventNames` marks fire-and-forget calls.

## Goals / Non-Goals

**Goals:**

- One worker per running plugin; crash, OOM, `process.exit`, and event-loop block affect only that plugin.
- Plugin author code and SDK types unchanged; hello plugin unchanged.
- Atomic registration with the existing validation rules and error codes.
- Host-owned limits with defaults, no manifest fields.
- Leave a clean `terminate` + respawn seam for the later hot-reload change.

**Non-Goals:**

- Hot reload, automatic restart, worker pools.
- Security sandboxing, permission model, child-process transport.
- Changing registry validation rules, gateway auth, or persona behavior.

## Decisions

### D1. Worker code lives in `apps/api`, not the SDK

`apps/api/src/plugins/worker/` holds the worker entry and the protocol (birpc function types and Zod schemas for what crosses the boundary). `plugin-supervisor.ts` holds the host side. The SDK only keeps `definePlugin` / `parsePluginDefinition` / types. The worker entry may import only `node:worker_threads`, `birpc`, `zod`, `@abinest/plugin-sdk-server`, and the protocol file. No Nest, Prisma, `AppConfigService`. Everything the worker needs arrives in `workerData` (`pluginId`, `version`, `root`, `entry`, `db`).

*Alternative:* put the runtime in the SDK so authors could unit-test under it. Rejected: it couples the author package to host transport and adds a birpc dependency for every plugin.

### D2. birpc for RPC, supervisor written by hand

```
HostFns   (worker -> host)                WorkerFns  (host -> worker)
  log(level, message)        [event]        start(): Registrations
  sendMessage({roomId,body}): unknown       stop(): void
                                            invoke(handlerId, payload): unknown
                                            ping(): "pong"
```

Host and worker each call `createBirpc` with `post: port.postMessage`, `on: port.on('message')`, `off`, and `timeout: -1`. Per-call deadlines (start/stop/invoke/ping differ) are enforced by the supervisor with a timer race; birpc's single instance-wide timeout cannot express them. On worker death the supervisor calls `rpc.$close(err)` so every pending call rejects.

*Alternatives:* hand-rolled request-id RPC (reinvents id map, error transport); comlink (no timeouts, proxy lifetime issues, slower maintenance); piscina/tinypool (stateless pool, no worker-to-host calls).

### D3. Atomic registration (buffer, then commit)

```mermaid
sequenceDiagram
    participant S as PluginsService
    participant H as PluginHost
    participant P as PluginSupervisor
    participant W as Worker (plugin)
    participant R as Route/Command registries

    S->>H: start(id, version, root, db)
    H->>P: spawn(id, workerData, resourceLimits)
    P->>W: new Worker(entry)
    W-->>P: ready (module loaded, definition parsed)
    P->>W: rpc.start() [startTimeout]
    Note over W: definition.start(ctx)<br/>routes.register / commands.register<br/>only write to a local buffer<br/>and a handlerId -> fn map
    W-->>P: Registrations (Zod-validated)
    P->>R: register all (existing rules)
    alt any register throws
        P->>R: removeAll(id)
        P->>W: terminate()
        P-->>H: start rejected
    else all ok
        P-->>H: running
    end
```

- The worker ctx has `allowRegister`; it flips to false when `start` returns, so late registration throws inside the worker.
- Registered `handle` is a proxy: `(req) => supervisor.invoke(handlerId, req)`. Registries, gateway, and listener keep their current call shape.
- Handler ids are monotonic integers per worker, so duplicate `method+path` still reaches the registry and is rejected there with the same `CONFLICT` as today.

*Alternative:* `register()` returns a Promise (breaking for authors, floating-promise hazard). Rejected in exploration.

### D4. Lifecycle and failure handling

```mermaid
stateDiagram-v2
    [*] --> spawning
    spawning --> starting: worker ready
    spawning --> dead: spawn error / load error
    starting --> running: start ok + registrations committed
    starting --> dead: start throws / invalid regs / start timeout
    running --> stopping: host.stop()
    stopping --> dead: stop done or stop timeout, then terminate
    running --> dead: worker error / exit / OOM / ping misses
    dead --> [*]
```

Entering `dead` always does the same cleanup, in one function: clear ping timer, `routes.removeAll` + `commands.removeAll`, `rpc.$close`, `worker.terminate()` (idempotent), set `running` false. `enabled` is never touched by the supervisor. No respawn from `dead`; `PluginHost.start` for the same id creates a fresh supervisor (the seam hot reload will reuse).

`PluginHost.isRunning` returns true only for `running`. `PluginHost.stop` on `dead` is a no-op.

### D5. Timeouts, liveness, memory

| Concern | Mechanism | On breach |
|---|---|---|
| `start` | race with `PLUGIN_START_TIMEOUT_MS` | start rejects, `dead` |
| `stop` | race with `PLUGIN_STOP_TIMEOUT_MS` | log, `dead` |
| route `invoke` | race with `PLUGIN_INVOKE_TIMEOUT_MS` | `AppException(PLUGIN_TIMEOUT)` (504), worker kept; late result dropped |
| command `invoke` | same race | log only |
| event-loop block | `ping` every `PLUGIN_PING_INTERVAL_MS`, each ping raced against the interval | after `PLUGIN_PING_MAX_MISSES` misses: `dead` |
| heap | `resourceLimits.maxOldGenerationSizeMb` | worker `error`/`exit` event: `dead` |

Invoke timeout alone never kills: a handler awaiting slow I/O still answers pings. Only a blocked loop does. Ping uses `unref`'d timers so they never hold the API process open. `PLUGIN_TIMEOUT` is added to `ErrorCode` with status 504 before use (api rule).

### D6. Errors and values across the boundary

- Results use structured clone (identity serializer). A non-cloneable result makes the replying side's `post` throw `DataCloneError`; by default birpc rethrows and sends **no** reply, which would leave the caller waiting for its deadline (confirmed by spike). Both birpc ends therefore set `onGeneralError` to log and return `true` **only for reply-side failures** (called with a `functionName`), which makes birpc reply with the error, so the caller sees a rejection and the host returns `500`. The same hook also fires on the calling side when a remote reply carries an error (no `functionName`); returning `true` there swallows the rejection and resolves the call with `undefined`, so the handler must return `false` in that case (found while testing). `Date` results and thrown `Error`s cross intact, and `$close(err)` rejects pending calls (all confirmed by spike).
- Host maps any worker rejection (other than its own timeout) to the existing generic `500` path; messages are logged server-side with `traceId` as today and never copied into `detail`.
- `log` is an event (no reply). `sendMessage` awaits the host result; its `AppException` is reduced to `{name, message}` on the way back.
- The host validates the `Registrations` payload with a Zod schema at the boundary before touching registries.

### D7. Config

Six `PLUGIN_*` fields in `env.schema.ts` (`z.coerce.number().int().positive().default(...)`), exposed through one `AppConfigService.pluginWorker` getter returning a typed object, documented in `.env.example`. `PluginHost` receives it by DI. Only `maxOldGenerationSizeMb` is applied at `new Worker`; timers live on the host.

### D8. Worker entry resolution

`birpc` is ESM-only, so the supervisor loads it with a lazy `import()` inside `spawn` to stay importable from the jest (CommonJS) suites that mock the host; the worker entry imports it statically. The supervisor resolves `worker/plugin-worker.entry` next to itself using its own extension (`.js` under `nest build`/`start`, `.ts` under `ts-node` in `test:plugin-host`). For `.ts` it passes `execArgv: ["-r", "ts-node/register"]` with `TS_NODE_TRANSPILE_ONLY=1`, and in both cases overrides inherited `execArgv` so `--test` and `--inspect` flags from the parent do not leak into the worker. Confirmed by spike: a `.ts` worker started from `node -r ts-node/register --test` with `execArgv: ["-r","ts-node/register"]` and `env.TS_NODE_TRANSPILE_ONLY=1` loads and sees no `--test` in its `process.execArgv`.

### D9. Loading and schema creation live in `PluginHost`; install rows and personas stay in `PluginsService`

`PluginHost` exposes `discover()`, `find(pluginId)`, and one public `launch(plugin): Promise<boolean>`. `launch` never throws. It checks the entry first, so a plugin that cannot start never gets a schema created. It then runs `CREATE SCHEMA` when `storage` is true, starts the worker with the scoped db url, and logs and returns `false` on any failure. A private `startSupervisor` holds the throwing start.

Schema DDL reaches the host through a `PLUGIN_DDL` injection token. `PluginHostModule` binds the token to `PrismaService.$executeRawUnsafe`, so the host class itself has no Prisma dependency and its tests run without the generated client. This reverses the earlier draft of D9, which kept DDL in the service. `PluginsService` keeps install upsert, `enabled` updates, persona users, and the list, and no longer depends on `AppConfigService`. Enabling a plugin whose manifest is unreadable leaves it not running instead of starting it with version `0.0.0`.

## Risks / Trade-offs

- [Not a security boundary] A plugin can still read env/files or run commands. → Stated in proposal and spec scope; sandbox is a separate future change; protocol is transport-agnostic so a child-process transport can replace `Worker` later.
- [Memory per plugin] Each worker carries its own V8 isolate and a plugin with `storage` opens its own pg pool. → Acceptable for first-party plugins; limit is visible via `PLUGIN_WORKER_MAX_OLD_GEN_MB`; revisit with a plugin count.
- [Fire-and-forget loss] A crash during a command drops that command silently. → Already best effort; failure is logged.
- [Late work after timeout] A timed-out handler keeps running in the worker and may still write to the DB. → Same as today's in-process behavior; only the HTTP response is cut.
- [Ping false positives] Heavy but legitimate synchronous CPU work can miss 3 pings (15 s default). → Limits are configurable; plugins should chunk CPU work.
- [Worker entry packaging] A `.js` path that is wrong in one runtime breaks all plugins there. → Spike + a test in `test:plugin-host` plus a build-output check task.
- [birpc coupling] Behavior of `$close` and error cloning depends on birpc 4.x. → Covered by supervisor tests (death rejects pending; throw is cloned).

## Migration Plan

No database, contract shape, HTTP route, or plugin source change. Deploy as one API release with `dist/src/plugins/worker/plugin-worker.entry.js` included in the build output. New env vars are optional. Rollback: revert the release; plugins return to in-process loading with no data to undo.

## Open Questions

- Whether to expose the worker state (`dead` reason) in the admin list later. Deferred; not needed by current specs.
