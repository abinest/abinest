# Design: add-plugin-server-sdk

## Context

See proposal.md for motivation. Schema, HTTP, and lifecycle requirements live in `specs/plugins/spec.md`.

`openspec list --specs` has no `plugins` capability. Prisma has no plugin models. The API already uses global `CsrfGuard` / `SessionGuard` / `RolesGuard`, URI versioning, `/api` prefix, and RFC 7807 errors. Storage/mail are env-gated; this host is always imported (no extra credentials).

Working tree may contain leftover `packages/plugin-*` sources and `bruno/plugins` requests from a previous process/RPC design. This change replaces them; it does not extend them.

Prisma Client `upsert` / `findMany` / `update` cover install rows. No raw SQL.

## Goals / Non-Goals

**Goals:**

- Two workspace packages plus `/plugins/hello` as the end-to-end proof.
- One Nest gateway controller registered at boot; plugin routes live in an in-memory map.
- Persist enablement only; compute `running` in process memory.

**Non-Goals:**

- Designing later `ctx` domains (messages, KV, `provide`).
- Hot-reload of plugin source (ESM cache bust).
- Discovering a new folder without an API process start (boot upsert only).

## Decisions

### Implementation overview

```mermaid
flowchart TD
  Boot[API bootstrap] --> Scan["scan PLUGINS_DIR"]
  Scan --> Parse["read plugin.json Zod strict"]
  Parse -->|invalid or folder != id| Skip[log and skip]
  Parse -->|valid| Upsert["prisma.pluginInstall.upsert"]
  Upsert --> Enabled{"enabled and dist exists?"}
  Enabled -->|yes| Import["import dist/index.js"]
  Import --> Start["definition.start AppCtx"]
  Start --> Map["RouteRegistry.set pluginId method path"]
  Enabled -->|no| Idle[leave stopped]
  Start -->|throw| Fail[leave not running API stays up]
```

```mermaid
sequenceDiagram
  participant Client
  participant Nest as Nest pipeline
  participant Gw as PluginGateway
  participant Auth as SessionService
  participant Reg as RouteRegistry
  participant Plugin as handle

  Client->>Nest: GET /api/v1/ext/hello/ping
  Nest->>Nest: prefix version CSRF exception filter
  Nest->>Gw: Public gateway
  Gw->>Reg: lookup hello GET /ping
  alt missing route
    Gw-->>Client: 404 NOT_FOUND
  else auth session
    Gw->>Auth: authenticate sid cookie
    Auth-->>Gw: AuthUser
    Gw->>Plugin: ReqCtx auth.user query body
    Plugin-->>Gw: payload
    Gw-->>Client: 200 JSON
  end
```

```mermaid
sequenceDiagram
  participant Admin
  participant Api as PluginsController
  participant Db as plugin_installs
  participant Host as PluginHost
  participant Plugin

  Admin->>Api: PATCH /api/v1/plugins/hello enabled
  Api->>Db: update enabled
  alt enabled true and not running
    Api->>Host: start
    Host->>Plugin: start AppCtx
  else enabled false and running
    Api->>Host: stop
    Host->>Plugin: optional stop
    Host->>Host: delete routes for hello
  end
  Api-->>Admin: pluginId enabled running version
```

### In-process host, serializable ctx

Same Node process as Nest. Plugin authors depend on `@abinest/plugin-sdk-server` and receive `AppCtx` / `ReqCtx` only. Nest, Prisma, and `apps/api` stay out of plugin source. Child process and `vm` sandbox were rejected: first-party `/plugins`, no publish, capability list still growing. `ctx` values stay JSON-shaped so a later process split does not rewrite authors.

### Gateway map, not LazyModuleLoader

`PluginGatewayController` is `@Public()`, `@Controller("ext")`, catch-all under `:pluginId`. Global `SessionGuard` would force every plugin route to be session-authenticated and would block `auth: "public"` GET. The dispatcher looks up the map, then calls `SessionService.authenticate` when `auth` is `session`. CSRF still runs because `CsrfGuard` does not honor `@Public()`. Dynamic Express `app.get` after `listen` would skip that pipeline.

### Packages

| Package | Name | Role |
|---|---|---|
| `packages/plugin-sdk-server` | `@abinest/plugin-sdk-server` | `definePlugin`, manifest Zod, AppCtx/ReqCtx types, host load/start/stop/registry |
| `packages/plugin-cli` | `@abinest/plugin-cli` | bin `plugin-cli`, command `build` |
| `plugins/hello` | `@abinest/plugin-hello` | private fixture |

No `@abinest/plugin-contracts`. Admin HTTP DTOs live in `@abinest/contracts`. Manifest Zod stays in the SDK so CLI and host share it without pulling Nest.

If leftover `packages/plugin-cli`, `packages/plugin-sdk-server`, or `packages/plugin-contracts` exist, delete or rewrite them to this surface. Replace leftover `bruno/plugins/*` with list/patch/hello-ping examples.

`pnpm-workspace.yaml` adds `plugins/*`.

### CLI build

`plugin-cli build` (cwd = plugin root): parse `plugin.json`, assert folder name equals `id`, bundle `src/index.ts` to ESM `dist/index.js` with esbuild. Mark `@abinest/plugin-sdk-server` external. esbuild is already in the repo `onlyBuiltDependencies` list. `publish` is out of scope.

### AppCtx / ReqCtx (v1)

AppCtx: `pluginId`, `version`, `log.info|warn|error(message: string)`, `routes.register`.  
ReqCtx: `auth.user` (`AuthUser \| null`), `query` (`unknown`), `body` (`unknown`).  
Register: `method`, `path`, `auth` default `"session"`, `handle`. Public only on GET. Static paths. Handler result → 200 JSON.

`definePlugin` is a typed identity that `.strict()`-rejects extra keys.

Loaded module is kept in memory. Disable calls `stop` and clears that plugin's routes. Enable calls `start` on the same export without re-importing (ESM cache). Authors must tolerate `start` after `stop` in one process.

### Persistence

`PluginInstall` as specified. Host uses `prisma.pluginInstall.upsert` on boot (`pluginId`), `findMany` on list, `update` on PATCH. `running` is `Map` membership, not a column. List `version` is read from disk `plugin.json` when present.

`PLUGINS_DIR` optional env, default `path.resolve(process.cwd(), "../../plugins")` (API cwd is `apps/api`). Tests point it at a fixture.

No `PLUGIN_ENABLED` flag; `AppModule` always imports `PluginsModule`.

### Admin HTTP

`PluginsController` `@Roles("ADMIN")`: `GET /plugins`, `PATCH /plugins/:pluginId`. Contracts: list `{ data: PluginInstallItem[] }` without cursor; item `{ pluginId, enabled, running, version: string | null }`; patch `{ enabled: boolean }` `.strict()`. Error `PLUGIN_NOT_FOUND`.

### Hello plugin

`/plugins/hello/plugin.json` `{ "id": "hello", "version": "0.0.1" }`. `start` registers session `GET /ping` returning `{ userId: req.auth.user.userId }`.

## Risks / Trade-offs

- **[Risk]** A plugin can block the event loop or throw in ways that skip our catch if it is native code. → Mitigation: first-party only; failed `start`/`stop` isolated; no sandbox theater.
- **[Risk]** Re-enable uses the cached ESM module, so module-level side effects can leak. → Mitigation: document start-after-stop; host always clears routes.
- **[Risk]** New folders on disk are invisible until the next API start. → Mitigation: accepted; runtime PATCH is enable/disable of known rows.
- **[Trade-off]** Public GET requires `@Public()` gateway, so session is re-applied in the dispatcher instead of `SessionGuard`. CSRF still applies to mutations.

## Migration Plan

1. Create-only Prisma migration `add_plugin_installs`. Do not apply it in this change.
2. Deploy API with empty `plugin_installs`; boot upserts `/plugins/*` as enabled and starts hello when dist exists.
3. Rollback: revert the release; table can remain unused. No data backfill to reverse.

## Open Questions

None that change specs or tasks.

## Manual verification

Panel is unchanged. After migrate deploy, an operator can `plugin-cli build` in `plugins/hello`, start the API, log in, `GET /api/v1/ext/hello/ping`, then PATCH disable and confirm ping stops. Bruno documents those calls; browser sign-off is not implementation work.
