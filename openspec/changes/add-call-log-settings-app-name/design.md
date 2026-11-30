# Design

## Context

See [proposal.md](proposal.md) for motivation and the delta specs for behaviour.

- `SystemSettingsService` keeps a per-process snapshot that consumers read synchronously, and emits `system-settings.changed` after a write. Mail and the plugin registry already react to that event.
- `AppConfigService.callsEnabled` means "LiveKit env is complete". The calls service, sweeper, webhook controller and signaling proxy all read it. The sweeper reads it once, at bootstrap.
- `LoggerAppModule` passes Pino **options** to `nestjs-pino`. `nestjs-pino` 4.6.1 then creates two unrelated instances: a private one for lines outside HTTP requests, and the one `pino-http` builds for requests, exposed as `PinoLogger.root`. Changing `PinoLogger.root.level` therefore misses bootstrap, sweeper and realtime lines.
- The panel disables `refetchOnWindowFocus` globally and caches the call config with an infinite stale time.
- The panel is served as static, precompressed files with no runtime configuration file.

## Goals / Non-Goals

**Goals:**

- One name per call condition in the code, so a reader cannot mistake "configured" for "enabled".
- One Pino instance whose level is the only thing that changes.

**Non-Goals:**

- Propagating settings between API replicas.
- A realtime event for setting changes.
- Injecting the application name into the served HTML.
- Showing the effective environment log level in the panel.

## Decisions

### Share one Pino instance and set its level

A small provider creates the base logger with `createLogger` and the environment level. `LoggerModule.forRootAsync` passes it as `pinoHttp.logger`, and a `LogLevelService` sets its `level` to `settings.get("diagnostics").logLevel ?? config.logLevel`, at `onApplicationBootstrap` (after every `onModuleInit`, so settings are loaded) and on the change event for `diagnostics`.

With a passed instance, `nestjs-pino` uses it directly outside requests, and `pino-http` derives a child from it. Children that never set their own level follow the parent, including loggers of in-flight requests. This was checked with a throwaway script against the installed `pino` 10.4.0 and `pino-http` 11, not inside a Nest application, so the task's test must run through the real module.

**Invariant:** the `pinoHttp` options next to `logger` must not contain `level` or any other key from `createPinoOptions`. A `level` there that differs from the instance's gives the child its own value and silently breaks propagation.

Alternative: set `PinoLogger.root.level` and the private out-of-context instance. The second one is not exported. A side effect of the chosen approach is that development runs one `pino-pretty` transport instead of two.

### Rename `callsEnabled` to `callsConfigured`

`AppConfigService.callsEnabled` becomes `callsConfigured`, so the compiler points at every reader. Only `CallsService` combines it with the setting:

- `enabled` = `config.callsConfigured && settings.get("calls").enabled`, in one function, `areCallsEnabled`, used by `CallsService.start` and by the public settings service.
- `configured`, used by `accept`, `decline`, `hangUp` and `listLive`.

The sweeper, webhook controller, signaling proxy and `LiveKitServerClient` guard use `configured` and need no settings dependency. The sweeper's single bootstrap check stays correct because the environment cannot change at runtime.

```mermaid
flowchart TD
    ENV["LIVEKIT_* env"] --> CONF["callsConfigured"]
    DB[("system_settings: calls")] --> SNAP["SystemSettingsService snapshot"]
    CONF --> EN{"enabled = configured AND calls.enabled"}
    SNAP --> EN
    EN --> START["POST /rooms/:roomId/calls"]
    EN --> CFG["GET /system/public: callsEnabled"]
    CFG --> BTN["Panel: room header call button"]
    CONF --> EXIST["accept, decline, hangup, GET /calls/live"]
    CONF --> BG["webhook, sweeper, /livekit proxy"]
    CONF --> RT["settings runtime.callsConfigured"]
    RT --> SW["Panel: calls switch"]
```

`accept` follows `configured` because a ringing call has already started (decided with the product owner). A start that passed the check just before the switch was saved may still ring; the window is one request, so no lock is added.

Alternative: end ringing calls when the switch is turned off. It needs a new server flow and surprises both people for a ring that lasts 30 seconds.

### One public settings endpoint behind a separate controller

`GET /system/public` returns `{ appName, callsEnabled }` and lives in its own `@Public()` controller, because `SystemController` and `SystemSettingsController` are `@Roles("ADMIN")` at class level and a public method inside them would be easy to widen by mistake. The controller only delegates to a `SystemPublicService`, which builds the response explicitly and never spreads a settings group. The contract schema is strict.

`callsEnabled` is the effective value, not the stored switch, so it reveals nothing about LiveKit beyond whether a call can be started.

Alternative: keep `GET /calls/config` behind a session. It hides one boolean from signed-out visitors at the cost of a second endpoint, schema and query for the same kind of value. Rejected after review.

### Panel reads the public settings with one query

`usePublicSettings()` is the only way the panel reads them. It wraps the one query for `GET /system/public` and returns `appName`, `callsEnabled` and `refresh`. `appName` is the response, else the name last stored in `localStorage` (`abinest.appName`), else `"abinest"`. `callsEnabled` is `false` until a response says otherwise and is not stored. Reads and writes of storage are wrapped in `try`/`catch`. `App.vue` sets `document.title`; the two signed-out layouts and the directory masthead render the name. The `common.appName` locale key is removed. `index.html` keeps `<title>abinest</title>` as the pre-script value.

Alternative: template the name into `index.html` on the API. It would give up the precompressed static files and add a second serving path.

### Refresh by focus, not by push

The public settings query sets `refetchOnWindowFocus: "always"`, overriding the global default. TanStack Query only watches `visibilitychange`, so the panel's focus listener also watches window `focus`. `useSettingsSave` invalidates the query after saving `general` or `calls`. `RoomCallButton` invalidates it when a start fails with `CALLS_DISABLED`. The API check is the enforcement, so a stale button is only cosmetic.

### Select value for the server default

`NSelect` treats `null` as "nothing selected", so the log level selector uses a sentinel option value that maps to `null` in the draft.

## Risks / Trade-offs

- [A later edit adds `level` to the `pinoHttp` options] → A module-level test changes the level and asserts both a request line and an out-of-request line; a one-line comment states the invariant.
- [`debug` or `trace` left on in production grows logs] → Clearing the setting restores the environment level. Redaction paths belong to the base instance and apply at every level.
- [With several API replicas, only the replica that took the write changes] → Same as every setting today. The shipped stack runs one replica.
- [A first-time visitor sees "abinest" briefly before a custom name] → Accepted; later visits use the stored name.


## Migration Plan

No migration. Defaults keep calls and logging as before. Rolling back leaves the `calls` and `diagnostics` rows unused, because older versions read only the groups they know.

## Manual verification

- Rename the instance, then check the sign-in page, join page, masthead and tab title in both locales.
- Turn calls off while a call is ringing, accept it, reload the signaling connection by toggling the network, and hang up.
- With LiveKit unset, check the disabled calls switch.
- Set the log level to `debug`, watch the API output, then clear it.
