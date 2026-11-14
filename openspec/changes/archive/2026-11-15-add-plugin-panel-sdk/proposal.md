# Proposal

## Why

Plugins can only add server behavior today: HTTP routes, slash commands and persona messages. They cannot show anything in the panel. A plugin that needs UI must patch `apps/panel` and ship a new panel image, which breaks the drop-in model the server side already follows: a folder under `/plugins` that an admin turns on or off without a restart. This change adds the first piece of panel-side plugin infrastructure. A running plugin can inject one Vue component into one host slot, loaded at runtime, and that component can call the plugin's own backend.

## What Changes

- New published package `@abinest/plugin-sdk-panel`. It provides `definePanelPlugin`, the typed slot map (one slot for now: `room.header.actions`), `usePluginContext()` for components, and the plugin-scoped `api` client type. `vue` and `naive-ui` are peer dependencies.
- `plugin.json` accepts an optional `ui` boolean. When it is true, the plugin ships a panel entry at the fixed path `dist/ui.js`, with an optional `dist/ui.css`.
- `abinest build` and `abinest watch` also build `src/ui.ts` to `dist/ui.js` (and `dist/ui.css`) when the manifest sets `ui: true`. They use Vite library mode with Vue SFC support. Imports of `vue` and `naive-ui` resolve to the host's shared instances instead of being bundled. The server entry build is unchanged.
- API: new session endpoint `GET /api/v1/plugins/ui` lists the panel entries of plugins that are running and declare `ui`. New session endpoints serve those plugins' `ui.js` and `ui.css`.
- Panel: after sign-in, the panel exposes shared `vue` and `naive-ui` on `window.__ABINEST__`, loads every listed plugin entry with dynamic `import()`, and runs each plugin's `setup`. The panel renders the registered components through a `PluginSlot` in the room header actions, with error isolation. A plugin that fails to load or render does not break the panel.
- The plugin context gives each plugin an `api` client bound to `/api/v1/ext/<pluginId>`. It reuses the panel's cookie and CSRF transport.
- Hello plugin: `GET /calls` accepts an optional `roomId` query filter. Hello ships `HelloRoomButton.vue`, a header button with a popover listing that room's recent `/hello` calls. This is the end-to-end proof.
- Trust model: plugin panel code is first-party. It runs in the panel origin with the signed-in user's session. It is not a security boundary.

Out of scope: additional slots, plugin routes or pages in the panel, live unregister when a plugin is disabled (the UI disappears on the next page load), HMR for plugin UI, sharing other host libraries (vue-i18n, vue-query, router), and runtime enforcement of host/plugin Vue compatibility beyond peer ranges.

## Capabilities

### New Capabilities
- `plugin-panel-ui`: Runtime loading of plugin panel entries into the panel. Covers the panel entry listing and asset endpoints, shared host dependencies, the panel SDK contract (`definePanelPlugin`, slots, plugin context, scoped `api`), slot rendering, and error isolation.

### Modified Capabilities
- `plugins`: The manifest gains optional `ui`. `abinest build`/`watch` build the panel entry. Hello's `GET /calls` gains a `roomId` filter, and hello ships a panel entry for the room header.
- `package-distribution`: The published package set grows from six to seven with `@abinest/plugin-sdk-panel`.

## Impact

- **Packages:** new `packages/plugin-sdk-panel`. `packages/plugin-sdk-server` (manifest schema). `packages/cli` gains `vite` and `@vitejs/plugin-vue` dependencies. `packages/contracts` gains the plugin UI list schema. All are published, so a changeset is required.
- **API:** `apps/api/src/plugins` gets a new non-admin controller and static asset serving from plugin roots.
- **Panel:** `apps/panel` gets a plugin loader, a registry, the shared dependency global, the `PluginSlot` component, and an edit to the room header actions in `RoomView.vue`. Panel bundle note: `naive-ui` is exposed through a lazily loaded chunk, so plugins do not defeat tree-shaking for users without plugin UI.
- **Hello plugin:** new `src/ui.ts`, `HelloRoomButton.vue`, `ui: true` in its manifest, a `zod` dependency for query parsing, and `vue-tsc` typecheck.
- **Database:** none. `HelloCall.roomId` is already indexed. No Prisma model, migration or backfill changes.
- **Related change:** `decouple-package-versions-plugin-compat` owns the general plugin/host compatibility rule. This change only declares peer ranges.
