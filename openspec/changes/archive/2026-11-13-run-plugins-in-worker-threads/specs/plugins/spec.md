## ADDED Requirements

### Requirement: Each running plugin has its own worker thread
The host MUST load and run each plugin in its own `worker_threads` worker. The plugin's `start`, `stop`, route `handle`, and command `handle` MUST execute in that worker and MUST NOT execute on the API main thread. The host MUST NOT `import()` a plugin entry on the main thread. A plugin MUST NOT share a worker with another plugin.

#### Scenario: Handler runs off the main thread
- **WHEN** hello is running and a session GET reaches `/api/v1/ext/hello/ping`
- **THEN** the hello `handle` runs in hello's worker and the API main thread only awaits its result

#### Scenario: Two plugins, two workers
- **WHEN** two enabled plugins are running
- **THEN** each has a separate worker and terminating one leaves the other running

### Requirement: Worker plugin context keeps the author-facing shape
The context passed to `start` in a worker MUST expose the same members as before: `pluginId`, `version`, `root`, `db`, `log`, `routes.register`, `commands.register`, and `messages.send`. `log` calls MUST reach the host log with the `[plugin:<id>]` prefix. `messages.send` MUST resolve with the host's result or reject with the host's error. `routes.register` and `commands.register` MUST remain synchronous from the plugin's point of view.

#### Scenario: Log reaches the host
- **WHEN** a plugin calls `app.log.info("hi")` in its worker
- **THEN** the host logs `[plugin:<id>] hi` at info level

#### Scenario: Send resolves through the host
- **WHEN** a plugin awaits `app.messages.send` for an allowed room
- **THEN** the message is persisted as the persona author and the awaited value is the host's result

### Requirement: Registrations are committed atomically after start
Routes and commands registered during `start` MUST be collected in the worker and sent to the host only after `start` returns. The host MUST validate every collected registration with the existing path, auth, duplicate, and command-name rules and MUST commit them all or none. If any is invalid or conflicts, `start` MUST fail, no route or command of that plugin MUST be registered, and the worker MUST be terminated. A registration made outside `start` MUST fail.

#### Scenario: One bad route rejects all
- **WHEN** a plugin registers `GET /ok` and then `POST /x` with `auth` `public` during `start`
- **THEN** the plugin is not running and neither `/ok` nor `/x` is served

#### Scenario: Valid set is committed together
- **WHEN** hello `start` registers `GET /ping`, `GET /calls`, and command `hello` and returns
- **THEN** all three are served only after the plugin is running

#### Scenario: Late registration fails
- **WHEN** a handler calls `app.routes.register` after `start` has returned
- **THEN** the call throws in the worker and no route is added

### Requirement: Plugin failure is isolated to its worker
A worker error, out-of-memory exit, `process.exit` call, or unhandled rejection MUST NOT stop the API process. The host MUST then mark that plugin not running, remove its routes and commands, reject its pending calls, and leave `enabled` unchanged. The host MUST NOT restart the worker automatically. A later enable via PATCH, or an API process start, MAY start it again.

#### Scenario: Plugin calls process.exit
- **WHEN** a running plugin handler calls `process.exit(1)`
- **THEN** the API stays up, the plugin shows `running` false, `enabled` is unchanged, and its routes are no longer served

#### Scenario: No automatic restart
- **WHEN** a plugin worker has died
- **THEN** the host does not start a new worker until an admin PATCHes `enabled` true after false or the API process starts

### Requirement: Worker memory is limited
The host MUST start each worker with a maximum old-generation heap of `PLUGIN_WORKER_MAX_OLD_GEN_MB` megabytes (default 256). A worker that exceeds it MUST be treated as a failed worker under the plugin-failure rule.

#### Scenario: Heap limit exceeded
- **WHEN** a plugin handler allocates beyond the configured limit
- **THEN** only that plugin's worker exits and the API stays up

### Requirement: Route calls time out without killing the worker
A route `handle` that does not settle within `PLUGIN_INVOKE_TIMEOUT_MS` (default 10000) MUST make the gateway respond `504` `problem+json` with code `PLUGIN_TIMEOUT` and a safe `detail`. The host MUST NOT terminate the worker for that timeout alone. A late result MUST be discarded. `ErrorCode` in `@abinest/contracts` MUST include `PLUGIN_TIMEOUT` mapped to HTTP `504`.

#### Scenario: Slow handler
- **WHEN** a session GET runs a handler that never settles
- **THEN** the client receives `504` with code `PLUGIN_TIMEOUT` after the timeout and the plugin stays running

#### Scenario: Late result discarded
- **WHEN** a handler settles after its call timed out
- **THEN** no second response is sent and the plugin keeps serving

### Requirement: Liveness ping terminates a blocked worker
While a plugin is running, the host MUST ping its worker every `PLUGIN_PING_INTERVAL_MS` (default 5000). After `PLUGIN_PING_MAX_MISSES` (default 3) consecutive unanswered pings the host MUST terminate the worker and apply the plugin-failure rule. A worker that answers pings while a handler awaits I/O MUST NOT be terminated.

#### Scenario: Synchronous infinite loop
- **WHEN** a handler spins in a synchronous loop and pings go unanswered for the allowed misses
- **THEN** the worker is terminated, the plugin is not running, and the API stays responsive

#### Scenario: Slow I/O is not a hang
- **WHEN** a handler awaits a slow database call and the worker still answers pings
- **THEN** the worker is not terminated

### Requirement: Command handler failure is contained
A slash-command `handle` that throws, rejects, exceeds `PLUGIN_INVOKE_TIMEOUT_MS`, or runs after its worker died MUST be logged by the host and MUST NOT fail the message that triggered it, MUST NOT stop the API, and MUST NOT affect other commands.

#### Scenario: Throwing command
- **WHEN** a user sends `/hello` and the handler throws
- **THEN** the user's message remains persisted, the error is logged, and the API stays up

### Requirement: Worker results must be cloneable
A route or command `handle` result MUST cross the worker boundary by structured clone. A result that cannot be cloned MUST be treated as an uncaught throw: route responses become `500` `problem+json` without leaking the message. Values such as `Date` MUST arrive as `Date` objects before JSON serialization.

#### Scenario: Function in result
- **WHEN** a route `handle` returns an object containing a function
- **THEN** the client receives `500` `problem+json` and the plugin stays running

#### Scenario: Date survives the boundary
- **WHEN** hello `GET /calls` returns rows with `createdAt` as `Date`
- **THEN** the JSON response contains each `createdAt` as an ISO-8601 string

### Requirement: Plugin worker settings are host config
The API environment MUST accept optional positive-integer `PLUGIN_START_TIMEOUT_MS` (default 30000), `PLUGIN_STOP_TIMEOUT_MS` (5000), `PLUGIN_INVOKE_TIMEOUT_MS` (10000), `PLUGIN_PING_INTERVAL_MS` (5000), `PLUGIN_PING_MAX_MISSES` (3), and `PLUGIN_WORKER_MAX_OLD_GEN_MB` (256). An invalid value MUST fail boot validation. These values MUST NOT be read from `plugin.json`.

#### Scenario: Defaults apply
- **WHEN** none of the `PLUGIN_*` variables are set
- **THEN** the host uses the default values above

#### Scenario: Invalid value rejected
- **WHEN** `PLUGIN_INVOKE_TIMEOUT_MS` is `0` or not a number
- **THEN** API boot fails env validation

## MODIFIED Requirements

### Requirement: Entry and definePlugin export
The loadable entry MUST be `dist/index.js` relative to the plugin root. Its default export MUST be a `definePlugin` object whose `start` function is required and whose `stop` function is optional. No other definePlugin keys MUST be accepted. The entry MUST be loaded inside the plugin's worker.

#### Scenario: Hello default export
- **WHEN** the plugin's worker loads `/plugins/hello/dist/index.js`
- **THEN** the default export has `start` and may omit `stop`

### Requirement: Boot starts enabled plugins
After upsert, the host MUST start a worker and call `start` for each install whose `enabled` is true and whose `dist/index.js` exists. A missing entry, invalid export, thrown `start`, or `start` exceeding `PLUGIN_START_TIMEOUT_MS` MUST leave the API up, MUST leave `enabled` unchanged, MUST terminate that worker, and MUST NOT serve routes for that plugin.

#### Scenario: Enabled plugin starts
- **WHEN** boot finds `hello` enabled with a valid `dist/index.js`
- **THEN** that plugin's `start` runs once in a new worker of this process

#### Scenario: Failed start does not crash the API
- **WHEN** `hello` is enabled and `start` throws
- **THEN** the API still listens and `GET /api/v1/ext/hello/ping` is not served by that plugin

#### Scenario: Start times out
- **WHEN** `hello` `start` does not settle within `PLUGIN_START_TIMEOUT_MS`
- **THEN** its worker is terminated, `running` is false, and the API stays up

### Requirement: Admin lists plugin installs
An authenticated platform `ADMIN` MUST list installs through `GET /api/v1/plugins`. The response MUST be `{ data }` where each item includes `pluginId`, `enabled`, `running`, and `version`. `running` MUST be true only while that plugin's `start` has succeeded, its worker is alive, and `stop` has not since been called. `version` MUST be the on-disk manifest version when readable, otherwise null. The list MUST NOT use cursor pagination. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`. A missing session MUST receive `401`.

#### Scenario: Admin sees hello
- **WHEN** an admin lists plugins after a successful hello start
- **THEN** `data` includes `pluginId` `hello`, `enabled` true, `running` true, and version `0.0.1`

#### Scenario: Dead worker is not running
- **WHEN** hello's worker has exited unexpectedly
- **THEN** the listing shows `enabled` true and `running` false

#### Scenario: User forbidden
- **WHEN** an authenticated `USER` requests `GET /api/v1/plugins`
- **THEN** the system responds with `403` and `AUTH_INSUFFICIENT_ROLE`

### Requirement: Handler JSON response
A successful `handle` return value MUST be sent as `200` JSON. `null` or `undefined` MUST be sent as `{}`. An uncaught throw, or a rejection from the worker, MUST become `500` `problem+json` without leaking the throw message in `detail`. A call that times out MUST follow the route-timeout rule instead.

#### Scenario: Empty body
- **WHEN** `handle` returns `undefined`
- **THEN** the client receives `200` and a JSON object `{}`

#### Scenario: Throw does not leak
- **WHEN** a route `handle` throws `Error("secret")`
- **THEN** the client receives `500` `problem+json` whose `detail` does not contain `secret`

### Requirement: Stop clears routes
When the host stops a plugin it MUST call optional `stop` in the worker, MUST remove that plugin's registered routes and commands, MUST ignore a thrown `stop` after logging so the API stays up, and MUST terminate the worker afterwards. A `stop` that does not settle within `PLUGIN_STOP_TIMEOUT_MS` MUST be logged and the worker terminated anyway.

#### Scenario: Stop then ping
- **WHEN** hello is stopped after registering `GET /ping`
- **THEN** `GET /api/v1/ext/hello/ping` is not handled by hello and its worker no longer exists

#### Scenario: Stop hangs
- **WHEN** a plugin `stop` never settles
- **THEN** after `PLUGIN_STOP_TIMEOUT_MS` the worker is terminated and the host reports the plugin not running
