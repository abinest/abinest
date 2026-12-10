# Proposal

## Why

A plugin room renders its whole body, but it cannot address anything inside it. A board plugin cannot give a link to one issue (`/rooms/<roomId>?issue=42`), a meeting plugin cannot open one session (`?session=abc`), and an embed card in a chat room cannot open the plugin room at that item. Plugin bundles cannot import `vue-router` (the host shares only `vue` and `naive-ui`), so they can neither read the URL query nor change it without a full page reload.

## What Changes

- A room renderer receives a new `query` prop: the URL query of its room as a read-only `Record<string, string>`. It updates in place when the query changes, so the component is not started again; switching to another room still starts it again.
- The host keeps only keys that match the room type grammar (`^[a-z][a-z0-9-]{0,31}$`) with a string value of at most 256 characters, takes the first value of a repeated key, drops keys without a value, and keeps at most the first 8 keys. It never rewrites the URL.
- The plugin runtime context gains `navigation.openRoom(roomId, { query?, replace? })`. It opens any room by id with the given query, as a new history entry by default or replacing the current one with `replace: true`. The query replaces the room's whole query; it is not merged. Invalid input throws and does not navigate. Access is still checked by the room view when the room opens.
- Slot components, embed renderers, room renderers and composer activations all get `navigation`; the setup context does not.
- `@abinest/plugin-sdk-panel` exports `PanelRoomQuery` and `PanelPluginNavigation` and adds `query` to `PanelRoomRendererProps`.
- Only `PLUGIN` rooms pass the query on. Chat, private, group and announcement rooms ignore it.
- Not in scope: links from server-side plugin code (notifications, message text), path-based sub-routes inside a plugin room, multi-value keys, and restricting `openRoom` to the calling plugin's own rooms.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugin-rooms`: the room view passes the room's URL query to the plugin room renderer, with the filtering rules above.
- `plugin-panel-ui`: the plugin runtime context offers `navigation.openRoom`, and the SDK package exports the query and navigation types.

## Impact

- `packages/plugin-sdk-panel`: new `PanelRoomQuery`, `PanelPluginNavigation` and `PanelRoomOpenOptions` types, `query` on `PanelRoomRendererProps`, `navigation` on `PanelPluginRuntimeCtx`, type tests. Adding a required prop to `PanelRoomRendererProps` is additive for components: one that declares fewer props still type-checks. Needs a minor changeset.
- `apps/panel`: a room query parser in `src/lib/`, `RoomView.vue` and `PluginRoomBody.vue` pass `query`, the plugin loader takes an `openRoom` dependency and `host.ts` wires it to the app router.
- No API, contract, database, manifest or route table change. Deep links already survive sign-in because the auth guard redirects with `fullPath`.
- Docs (`abinest/docs`): the panel plugin docs must describe the `query` prop, its limits, `navigation.openRoom`, and that a query value is untrusted input whose access the plugin backend must check.
