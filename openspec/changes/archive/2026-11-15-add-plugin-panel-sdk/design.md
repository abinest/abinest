# Design

## Context

See proposal.md (Why). The current state that shapes the approach:

- **Plugins are drop-in and runtime-managed.** The host discovers `/plugins/<id>`, runs each plugin in its own worker, and lets an admin enable or disable it without a restart. `PluginHost.isRunning(id)` is the source of truth for "running".
- **The panel is a static Vite build.** It is served by nginx in production and by the Vite dev server in development. Both proxy `/api` to the API, so the panel and the API share one origin.
- **Auth uses HttpOnly cookies plus a CSRF header.** The shared axios instance (`apps/panel/src/api/http.ts`) adds the header. A same-origin ES module `import()` sends the cookies automatically.
- **`@abinest/cli` builds the server entry with esbuild.** The bundle runs on the Node platform with `packages: "external"`. esbuild has no Vue SFC support.
- **The room header actions slot is always filled.** `RoomView.vue` fills `RoomHeader`'s `#actions` slot with the mute button inside an `NFlex`, so the header's `$slots.actions` visibility condition does not need to change.
- **`PluginsController` is `@Roles("ADMIN")` at class level.** Endpoints for regular users need their own controller.
- **Plugin route handlers cannot choose a 4xx status.** A throw always becomes `500`. Hello's query validation follows that rule. The spec says so explicitly.

## Goals / Non-Goals

**Goals:**
- Load plugin panel code at runtime from the API, with no panel rebuild.
- Give plugin components a single shared Vue and Naive UI instance, so reactivity, `provide`/`inject` and theming work across the host/plugin boundary.
- Let plugin authors write Vue SFCs with scoped styles.
- Contain plugin failures: a broken plugin never blanks the panel.

**Non-Goals:**
- No sandboxing. Plugin panel code is trusted first-party code with full access to the page and the session, the same trust level as the server worker, which is also not a security boundary.
- No i18n sharing. Hello's strings are English only. vue-i18n, vue-query and the router stay host-private.
- No runtime Vue version negotiation. The peer ranges in `@abinest/plugin-sdk-panel` carry compatibility. Enforcing them belongs to `decouple-package-versions-plugin-compat`.

## Decisions

### Runtime flow

```mermaid
sequenceDiagram
  autonumber
  participant L as AppLayout (panel)
  participant Ld as plugin loader (panel)
  participant API as PluginUiController (api)
  participant H as PluginHost (api)
  participant FS as /plugins/hello/dist
  participant R as slot registry (panel)
  participant RV as RoomView / PluginSlot
  participant GW as ext gateway -> hello worker

  L->>Ld: loadPanelPlugins() once per page load
  Ld->>API: GET /api/v1/plugins/ui
  API->>H: running plugins with manifest.ui
  API->>FS: stat ui.js / ui.css
  API-->>Ld: { data: [{ pluginId, version, script, style }] }
  Ld->>Ld: window.__ABINEST__ = { vue, naiveUi, versions } (naive-ui chunk loaded lazily)
  Ld->>API: <link> GET /api/v1/plugins/hello/ui.css?v=0.0.1
  Ld->>API: import() GET /api/v1/plugins/hello/ui.js?v=0.0.1
  API->>FS: read dist/ui.js
  Ld->>Ld: validate default export, run setup(ctx) (10 s timeout)
  Ld->>R: commit buffered registrations (all or none)
  RV->>R: entries for "room.header.actions" (reactive)
  RV->>RV: PluginBoundary provides ctx, catches errors, renders HelloRoomButton { roomId, roomKind, archived }
  RV->>GW: ctx.api.get("/calls", { roomId }) -> GET /api/v1/ext/hello/calls?roomId=...
  GW-->>RV: { data: HelloCall[] }
```

### D1. Assets are served by the API, not by nginx or the panel build
`PluginUiController` (no class-level role, so the global session guard applies) exposes three routes:
- `GET plugins/ui`
- `GET plugins/:pluginId/ui.js`
- `GET plugins/:pluginId/ui.css`

The asset routes check `host.isRunning(id)`, then the discovered manifest's `ui`, then read only the fixed files `dist/ui.js` and `dist/ui.css` under `host.find(id).root`. There is no path parameter, so nothing else in the plugin root can be reached. The listing builds the URLs as `/api/v1/plugins/<id>/ui.js?v=<version>`, and the responses send `Cache-Control: no-cache`. The listing schema (`pluginUiEntrySchema`, `pluginUiListSchema`) lives in `@abinest/contracts`. Unavailable assets reuse `PLUGIN_NOT_FOUND`.

*Alternatives:* An nginx `alias` to a shared plugins volume would need the panel container to mount `/plugins` and would bypass the running/enabled check. Copying UI into the panel at build time was rejected during exploration because it breaks drop-in.

### D2. Shared dependencies through a `window.__ABINEST__` shim
The CLI replaces every `vue` and `naive-ui` import in the panel entry, including imports inside bundled dependencies such as `@lucide/vue` and the imports that `@vitejs/plugin-vue` generates, with a virtual module:

```js
const m = globalThis.__ABINEST__.vue;
export const ref = m.ref; export const h = m.h; /* ...every export */
```

The export names are generated at build time. The CLI loads the plugin's installed `vue` and `naive-ui` (resolved from the plugin root with `createRequire`) and enumerates their keys. If enumeration fails, the build fails with a clear message. Imports of `vue/*` and `@vue/*` fail the build, because they would load a second runtime.

On the host side, the loader sets `vue` from a static `import * as Vue from "vue"`. It sets `naiveUi` from `await import("naive-ui")`, which runs only when the list is non-empty. That keeps the full Naive UI namespace in a lazily loaded chunk, so users without plugin UI pay nothing. Rollup dedupes modules the panel already uses. Versions come from `Vue.version` and from Naive UI's `version` export.

*Alternatives:* An import map is cleaner, but it needs stable unhashed URLs for host chunks and a separate "shared" build. Passing `vue` into `setup(ctx)` rules out SFCs and normal imports.

### D3. Vite library mode for the panel entry, esbuild stays for the server entry
`abinest build` keeps the esbuild server build. When `ui` is true, it also runs the Vite `build()` API with `@vitejs/plugin-vue`, the shared-dependency plugin (`enforce: "pre"`), `build.lib` (entry `src/ui.ts`, format `es`, `fileName: "ui"`, `cssFileName: "ui"`), `emptyOutDir: false` (`dist/` also holds the server output), `define` for `process.env.NODE_ENV`, `__VUE_OPTIONS_API__` and `__VUE_PROD_DEVTOOLS__`, and `configFile: false`, so a plugin cannot change these rules. A stale `dist/ui.css` is removed before the build. `abinest watch` runs the same config with `build.watch` next to the esbuild context, and both are disposed on SIGINT/SIGTERM.

`vite` and `@vitejs/plugin-vue` become `@abinest/cli` dependencies. The SFC compiler comes from the plugin's own `vue` (a peer of `@vitejs/plugin-vue`), so the compiler version equals the plugin's `vue` version.

*Alternative:* An esbuild Vue plugin would mean doing scoped CSS extraction and HMR-unrelated SFC edge cases by hand.

### D4. Loader, registry and timing (panel)
- `apps/panel/src/plugins/panel-plugins/` holds the loader, the registry and `PluginSlot`/`PluginBoundary`.
- `AppLayout` (mounted only for signed-in routes) calls `loadPanelPlugins()`. A module-level promise makes it run once per page load.
- The registry is a module-level `shallowReactive` map from slot id to `{ pluginId, component, ctx }[]`, kept sorted by `pluginId`. A header that renders before loading finishes updates when the entries arrive.
- `setup(ctx)` receives a fresh registration buffer. `ctx.slots.register` validates the slot id against the known list and pushes to the buffer. After `setup` settles within 10 s, the buffer is committed and the context is sealed: later `register` calls throw. On failure, the buffer is dropped.
- Stylesheet load failure skips that plugin before its script is imported.

### D5. Context injection without a host/SDK import cycle
`PluginBoundary` calls `provide(Symbol.for("abinest.plugin-context"), ctx)` and `usePluginContext()` in the SDK injects the same key. `Symbol.for` lets the host and every plugin bundle (each carrying its own copy of the small SDK) agree on the key without importing each other. Because `inject` comes from the shared Vue instance, `provide`/`inject` works across the boundary.

`PluginBoundary` uses `onErrorCaptured`: it logs `[plugin:<id>]`, flips a `failed` flag that renders nothing, and returns `false` to stop propagation. Plugin components are rendered via `h(component, props)` with props from `RoomView` (`room.id`, `room.kind`, `room.archivedAt != null`).

### D6. Scoped `api` client
The host builds `ctx.api` per plugin on top of the existing axios instance, so cookies and CSRF behave exactly as for host calls, with the base `/ext/<pluginId>` relative to `API_BASE_URL`. Paths are validated (they must start with `/` and contain no `..`) before any request is sent. Errors go through `normalizeError` and are rethrown as `PluginApiError { status, code }`. The SDK declares only the interface. The SDK does not import axios.

### D7. SDK package shape
`packages/plugin-sdk-panel` is an ESM TypeScript package built with `tsc`, with `vue` and `naive-ui` as peers (`^3.5.0`, `^2.45.0`), plus devDependencies for typechecking. It exports `definePanelPlugin`, `usePluginContext`, `PanelSlotId`, `PanelSlotProps`, `PanelPluginCtx`, `PluginApi` and `PluginApiError`. The host and the SDK share the slot list by the host importing the SDK's types and the `PANEL_SLOT_IDS` constant (`workspace:*`), so the panel cannot drift from the published contract.

### D8. Hello
- `plugin.json` gets `"ui": true`.
- `/calls` parses `req.query` with `z.object({ roomId: z.string().min(1).max(64).optional() })` and throws on failure. `zod` is added as a direct dependency.
- `src/ui.ts` registers `HelloRoomButton.vue`: an `NPopover` (click trigger) on a quaternary circle `NButton` with an `aria-label` and a lucide icon. On open and on `roomId` change, it fetches through `ctx.api` and shows `NList`/`NEmpty`/`NText type="error"`, with times via `Intl.DateTimeFormat`.
- Typecheck adds `vue-tsc` on a `tsconfig.ui.json` (DOM lib, bundler resolution). The server `tsconfig.json` excludes `src/ui.ts` and `*.vue`.
- ESLint gains the Vue flat config, mirroring the panel's.

## Risks / Trade-offs

- [The SFC compiler output depends on Vue runtime internals, so a plugin built against a newer Vue may break on an older host.] → The SDK peer range is `^3.5.0`, matching the panel. The host publishes `versions` on `window.__ABINEST__` for later enforcement in `decouple-package-versions-plugin-compat`.
- [Enumerating `naive-ui` exports in Node may touch browser globals.] → Naive UI supports SSR, so a Node import is expected to work. If it does not, the CLI fails the build with a clear message, and the fallback is a checked-in export list generated from the panel's installed version.
- [Full trust: a plugin can read the DOM, call any host API as the user, and mutate `window.__ABINEST__`.] → Accepted for first-party plugins. The design and docs state it explicitly.
- [Plugin UI is English-only and has no shared query cache.] → Accepted for the first slot. Sharing i18n and query is future work.
- [Disabling a plugin leaves its UI visible in open tabs until reload.] → Accepted per spec. The backend calls of a stopped plugin return errors that the component already handles.
- [Panel bundle growth.] → The `naive-ui` namespace is lazy and loads only when a plugin with UI is listed. The `vue` namespace import adds little, because the panel already uses most of the runtime.

## Migration Plan

No database change. Deploy the API and panel together. Older plugins without `ui` are unaffected. Rollback: revert, or set `ui` false in a plugin's manifest to hide its panel entry. Publishing the new package and the changed `@abinest/cli`, `@abinest/plugin-sdk-server` and `@abinest/contracts` requires a changeset.

## Manual verification

- Sign in with hello running: the hello button appears before the mute button in a `CHAT` room header, in light and dark themes.
- Post `/hello world`, open the popover: the call is listed. Switch rooms: the list follows the room.
- Disable hello as admin and reload: the button is gone. Re-enable and reload: it is back.
- Break `setup` in a local build: the panel still works, and the console shows a `[plugin:hello]` error.
