# Design

## Context

- Plugin panel bundles get only `vue` and `naive-ui` from the host (`packages/cli/src/panel-shared-deps.ts`, `window.__ABINEST__` in `apps/panel/src/plugins/panel-plugins/host.ts`). They cannot import `vue-router`, and a copy of it would not be bound to the panel's router anyway.
- `RoomView.vue` reads only `route.params` (`roomId`, `messageId`). The `rooms` route has no query today, so a `PLUGIN` room's query can belong to the plugin.
- `PluginRoomBody.vue` renders the renderer through `PluginBoundary` keyed by `roomId` and passes `componentProps`. A change to those props updates the mounted component; only a new `roomId` remounts it.
- The plugin loader builds each runtime context once from injected dependencies (`PanelPluginLoaderDeps` in `apps/panel/src/lib/panel-plugin-loader.ts`) and `host.ts` wires them to app singletons. Composer activations spread that context, so anything added there reaches `onActivate`.
- The auth guard redirects with `to.fullPath` and `safeRedirect` accepts any same-origin path, so a query already survives sign-in.

## Goals / Non-Goals

**Goals:**
- One parser shared by the room view and `openRoom`, so what a plugin may write is exactly what it can read back.
- `openRoom` logic testable without the app router.

**Non-Goals:**
- Exposing the route, the router or route change events to plugins.
- Server-side link building.

## Decisions

```mermaid
flowchart LR
  url["URL /rooms/:roomId?issue=42"]
  router["panel router (route.query)"]
  parse["lib/room-query: parseRoomQuery"]
  view["RoomView: pluginQuery (PLUGIN rooms only)"]
  body["PluginRoomBody: componentProps { roomId, roomType, archived, query }"]
  comp["plugin room component (props.query)"]
  nav["lib/panel-plugin-navigation: openRoom -> assertRoomQuery"]
  host["host.ts: navigate(location, replace) -> router.push / replace"]
  loader["panel-plugin-loader: runtime ctx { ..., navigation }"]
  callers["slot / embed / room components, composer onActivate"]

  url --> router --> parse --> view --> body --> comp
  callers -->|navigation.openRoom| nav
  loader --> callers
  nav --> host --> router
```

### The query is a prop, not a context API

The room view parses `route.query` and passes the result as a `query` prop to the room renderer only. A prop is already scoped to one room and reactive, it is replaced on a room switch with no extra rules, and embeds or header slots cannot read a query that was not meant for them.

Alternative: `ctx.route()` or a reactive `ctx.query` on the runtime context. Every slot and embed component would then see the query of whatever room is open, and the host would have to define what it means outside a room.

### One module for the key and value rules

`apps/panel/src/lib/room-query.ts` holds the key grammar, the 256-character value limit, the 8-key limit, `parseRoomQuery(rawQuery)` for the room view (drops what does not fit, never throws) and `assertRoomQuery(query)` for `openRoom` (throws on the first violation). The key grammar is the same as room types, so plugin authors learn one rule. The SDK states the rules in its doc comments but does not enforce them; the host is the only enforcer.

Alternative: different rules for read and write. A plugin could then write a link it cannot read back.

### The parsed query keeps its identity while nothing changes

`route.query` gets a new object on every navigation. The room view keeps the previous parsed object when the new one has the same keys and values, and freezes what it passes. A plugin `watch(() => props.query, ...)` then runs only on a real change, and a plugin cannot change the object other code holds.

### `openRoom` is built from an injected `navigate`

`apps/panel/src/lib/panel-plugin-navigation.ts` exports `createPluginNavigation(navigate)`, which validates `roomId` and the query and then calls `navigate({ name: "rooms", params: { roomId }, query }, replace)`. The loader takes the resulting `openRoom` as a dependency and puts `navigation: { openRoom }` into every runtime context. `host.ts` passes a `navigate` that calls `router.push` or `router.replace` and does not await it. `openRoom` returns `void`: a guard redirect or a duplicate navigation is the router's business, not the plugin's.

Alternative: return the router promise. It would expose navigation failure types that the SDK does not declare and that plugins cannot act on.

### `openRoom` does not check the room

It does not look up the room's kind or owner before navigating. The room view already shows `ROOM_NOT_FOUND` for rooms the member cannot see, and a plugin could already reach any room with a plain link at the cost of a page reload. A check would need a request or a cache lookup before every navigation and would protect nothing.

### The query replaces, never merges

`openRoom` writes exactly `options.query`. A plugin that wants to change one key spreads its current `props.query`. Merging would make removing a key need a second convention, such as `undefined` values.

## Risks / Trade-offs

- [A query value is chosen by whoever shares the link] → The host passes it only as text and never renders it. The SDK doc comment and the docs page say that the plugin backend must check access to whatever the value names.
- [A value that contains `://` fails `safeRedirect`, so such a deep link opened while signed out lands on the dashboard after sign-in] → Plugins put ids in the query, not URLs. The docs page mentions it.
- [Adding `query` to `PanelRoomRendererProps` could be read as breaking] → Renderer components are checked with `PanelRoomRendererProps extends ComponentPropsOf<C>`, so components that declare fewer props still type-check. A type test covers it.
- [A future host feature may want a query key on the `rooms` route] → It would apply to non-`PLUGIN` rooms, which ignore the query today. A host key on `PLUGIN` rooms would need its own reserved prefix, which the key grammar leaves free (`_` and uppercase are invalid plugin keys).

## Migration Plan

Additive panel and SDK change. No API, data or route table change. Rollback is a revert. Plugins built against the new SDK that call `navigation.openRoom` fail at runtime on an older panel, so the changeset is a minor bump of `@abinest/plugin-sdk-panel`.

## Manual verification

- Open a plugin room with `?issue=42`: the body shows the issue, and the header and directory highlight look the same as without the query.
- Select another item inside the plugin room: the URL changes, the body does not flash or reload, and back and forward step through the selections.
- Click a plugin embed card in a chat room: the plugin room opens at the item and the directory highlights it.
- Open a chat room with a stray `?issue=42`: the chat looks and works as usual.
- Sign out, open a plugin room URL with a query, sign in: the same item opens.
