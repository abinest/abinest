# Design

## Context

The panel is a Vue 3 SPA with Naive UI. Admin-only screens use `meta.requiresRole: "ADMIN"` in the router and a destination in the admin group of `UserMenu.vue`. Server state goes through TanStack Query with keys in `api/query-keys.ts`; each API module parses responses with the shared Zod contracts (`users.api.ts` is the pattern). Writes follow `panel-feedback`: busy control, translated error in the page flow (`useErrorMessage`), success through `useMessage`. Destructive confirmation already exists as `NPopconfirm` in `ProjectDetailView.vue`. The panel's only pure-logic tests are Node test files under `test/**/*.spec.ts`.

The page talks to endpoints from two sources: list, install and PATCH exist today; update, uninstall, `install.source` and four error codes come from the `plugin-lifecycle` change. See `proposal.md` for scope.

Things the existing code does not give us: the panel locales contain no `errors.PLUGIN_*` entries at all, so a plugin error currently renders a missing-key string; the list response has no description or icon for a plugin, so cards carry only id, versions and state.

## Goals / Non-Goals

**Goals:**
- One screen that covers every admin plugin operation, driven entirely by the list response.
- State derivation in a pure, tested function so the template holds no business rules.
- A destructive path (dropping a plugin's database) that cannot be triggered by one click.

**Non-Goals:**
- Plugin descriptions, icons, screenshots or release notes (the registry list has none).
- Live loading/unloading of plugin panel entries after a write (entries load once per page load; the page shows a reload hint).
- Showing whether a plugin has a database to delete (the list does not expose it).
- Optimistic updates, polling, or bulk actions.

## Decisions

### D1. Layout and data flow

```mermaid
flowchart LR
    subgraph Panel
        R[router /plugins ADMIN] --> V[PluginsView.vue]
        V --> Q["useQuery(queryKeys.plugins.list)"]
        Q --> A[pluginsApi.list]
        V --> S["derivePluginState(item)"]
        S --> C[PluginCard rows]
        C -->|Install Update Enable Disable| M["useMutation per action"]
        C -->|Uninstall| D[PluginUninstallDialog]
        D --> M
        M --> API[pluginsApi.install/update/setEnabled/uninstall]
        M -->|onSuccess| INV[invalidate plugins.list]
        INV --> Q
    end
    A --> HTTP["/api/v1/plugins ..."]
    API --> HTTP
```

Files: `api/plugins.api.ts` (new; the existing `plugins-ui.api.ts` stays untouched), `lib/plugin-state.ts` (pure derive + semver compare), `views/plugins/PluginsView.vue`, `components/plugins/PluginCard.vue`, `components/plugins/PluginUninstallDialog.vue`, route and menu entries, locale keys.

### D2. A card list, not a data table
The Users screen uses `NDataTable` because it is filterable tabular data with pagination. Plugins are few, each with 1 to 4 actions and a state explanation, so a vertical list of Naive UI `NCard`s (or `NList` rows) reads better than table cells and stays usable on narrow screens (the panel targets desktop and narrow). No new visual language: default Naive UI components and themes only (`apps/panel/DESIGN.md`).

### D3. The state function is the contract with the API
`derivePluginState(item: PluginListItem, registryAvailable: boolean)` returns `{ state, actions: { install, update: { to } | null, toggle: "enable" | "disable" | null, uninstall } , notice }`. It encodes the priority table from the spec (Local before Failed before Disabled before Running; `registry.available` false removes Install and Update). Version comparison is a small numeric `major.minor.patch` compare (the contracts' `PLUGIN_VERSION_PATTERN` guarantees the shape); a string compare would rank `0.9.0` above `0.10.0`. Tested with Node's test runner.

### D4. Mutations: one hook per action, per-entry busy and error
Each action is a TanStack `useMutation` whose variables carry the `pluginId`. Busy and error state are tracked per `pluginId` (a `Map` in the view, or per-card state inside `PluginCard`) so one running update does not lock the page and an error sits under the entry that caused it (`panel-feedback`). On success: clear that entry's error, `message.success(...)`, invalidate `queryKeys.plugins.list`. Install/update additionally set a page-level `needsReload` flag that renders the reload hint; the flag lives in the view and resets with a page load, matching the loader's once-per-page-load behaviour.

A running Install or Update can take a while (download, checksum, migrate, start). The request uses the shared axios instance; no custom timeout is added in this change, and the busy state stays until the response. If the install request outlives a proxy timeout, the next list read shows the true state.

### D5. Uninstall dialog gates the destructive option
A modal (`NModal` with a card, since `NPopconfirm` cannot hold a checkbox and a text input) with: plugin name and consequences, an unchecked `NCheckbox` "Also delete the plugin's database", the extra warning text and a text input shown only when checked, and Cancel/Confirm. Confirm is disabled until `typed === pluginId` when the checkbox is on. The dialog keeps its own submit-error region, per `panel-feedback`. Because the list does not say whether a plugin has a database, the option is always offered for registry-installed plugins; the wording ("if the plugin has one") avoids a false claim. Adding a flag to the API would extend the `plugin-lifecycle` change; if wanted later it only removes the checkbox for plugins without a database.

Alternative considered: separate "Uninstall" and "Uninstall and delete database" buttons. Rejected; two destructive buttons side by side invite the wrong click, and the typed confirmation is needed only for the second.

### D6. Registry down is a notice, not an error
A `registry.available: false` response is a normal 200. The page shows a notice (`NAlert`, in the page flow) and drops Install/Update via `derivePluginState`. A failed list request (network, 5xx) is the only case that shows the error text and no entries.

### D7. Error messages
Add `errors.PLUGIN_*` for all eight existing codes plus the four from `plugin-lifecycle` to both locales. The new four are added once the contracts contain them; the locale keys are typed by hand (the `t(`errors.${code}`)` lookup is stringly typed), so the locale parity check in tasks guards against drift.

## Risks / Trade-offs

- [Order of delivery: the panel needs the lifecycle contracts and endpoints] → Tasks gate on `plugin-lifecycle` being merged (or built from the same branch); Install/Enable/Disable can be exercised against today's API, Update/Uninstall cannot.
- [Reload hint is easy to ignore, leaving the old plugin UI loaded] → Accepted; a plugin UI entry URL carries the version, so a reload always picks up the right file. A stale tab at worst talks to a newer backend until reloaded.
- [Typed confirmation of the plugin id is cumbersome for long ids] → Ids are at most 64 characters and the field accepts paste; this is the intended friction for an irreversible action.
- [Always offering "delete database" for plugins that have none] → The wording is conditional; a no-op purge succeeds (spec in `plugin-lifecycle`).
- [A long-running install holds a busy state with no progress] → Acceptable for v1; a pending state is shown, and a refresh re-reads the real state.

## Manual verification

Browser checks are done by a human after implementation (not agent tasks):
- As ADMIN, Plugins appears in the admin group and opens the page; as USER it does not.
- Light and dark themes both render states, notices and the dialog legibly; narrow width keeps actions reachable.
- Each state (Available, Incompatible, Running, Disabled, Failed to start, Local, registry down) shows the expected actions.
- Uninstall dialog: default keeps the database; ticking the option shows the warning and keeps Confirm disabled until the exact id is typed.
- Turkish and English both show every string and every plugin error message.
