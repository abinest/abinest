# plugin-panel-ui Specification

## Purpose

Lets a running plugin contribute Vue components to named panel slots at runtime, without rebuilding the panel, and lets those components call the plugin's own backend through a scoped client.

## Requirements

### Requirement: Panel entries are listed to signed-in users
`GET /api/v1/plugins/ui` MUST return `200` `{ data }` to any signed-in `USER` or `ADMIN`. Each item MUST have `pluginId`, `version`, `script` (URL of that plugin's `ui.js`) and `style` (URL of its `ui.css`, or null when that file is missing). The list MUST include only plugins that are running, whose manifest sets `ui` true and whose `dist/ui.js` exists. Items MUST be ordered by `pluginId`. A missing session MUST receive `401`.

#### Scenario: Running UI plugin is listed
- **WHEN** hello is running with `ui` true and `dist/ui.js` and `dist/ui.css` exist, and a `USER` calls `GET /api/v1/plugins/ui`
- **THEN** `data` contains one item with `pluginId` `hello`, its manifest `version`, a `script` URL and a non-null `style` URL

#### Scenario: Stopped plugin is not listed
- **WHEN** hello has `ui` true but is disabled or its worker has failed
- **THEN** `GET /api/v1/plugins/ui` does not list hello

#### Scenario: Plugin without ui is not listed
- **WHEN** a running plugin's manifest omits `ui` or sets it false
- **THEN** that plugin is not listed even if `dist/ui.js` exists

#### Scenario: Missing script is not listed
- **WHEN** a running plugin sets `ui` true and `dist/ui.js` does not exist
- **THEN** that plugin is not listed

#### Scenario: Anonymous listing rejected
- **WHEN** `GET /api/v1/plugins/ui` has no valid session
- **THEN** the system responds with `401`

### Requirement: Listed asset URLs change with the plugin version
The `script` and `style` URLs MUST be same-origin paths under `/api/v1/plugins/<pluginId>/`. They MUST include the manifest `version`, so that a plugin with a new version gets new URLs.

#### Scenario: Version bump changes the URL
- **WHEN** hello's manifest version changes from `0.0.1` to `0.0.2` and hello is restarted
- **THEN** the listed `script` URL differs from the one listed for `0.0.1`

### Requirement: Panel entry assets are served from the plugin root
`GET /api/v1/plugins/:pluginId/ui.js` and `GET /api/v1/plugins/:pluginId/ui.css` MUST return that plugin's `dist/ui.js` as JavaScript and `dist/ui.css` as CSS to a signed-in user, with `Cache-Control: no-cache`. They MUST return `404` `PLUGIN_NOT_FOUND` when the plugin is not running, does not set `ui` true, or the file is missing. A missing session MUST receive `401`. No other plugin file MUST be served.

#### Scenario: Script is served
- **WHEN** a signed-in user requests `/api/v1/plugins/hello/ui.js` while hello is listed
- **THEN** the response is `200` with a JavaScript content type and the bytes of hello's `dist/ui.js`

#### Scenario: Stopped plugin asset is not served
- **WHEN** a signed-in user requests `/api/v1/plugins/hello/ui.js` while hello is disabled
- **THEN** the response is `404` with code `PLUGIN_NOT_FOUND`

#### Scenario: Other files are not reachable
- **WHEN** a signed-in user requests `/api/v1/plugins/hello/index.js` or `/api/v1/plugins/hello/plugin.json`
- **THEN** no plugin file content is returned

### Requirement: Panel loads plugin entries after sign-in
Once per page load, after the session user is known, the panel MUST fetch the panel entry list and load every listed entry. For each entry it MUST attach the `style` stylesheet when it is non-null, then import the `script` as an ES module. The panel MUST NOT fetch the list or load entries while signed out.

#### Scenario: Entry is loaded after login
- **WHEN** a user signs in and hello is listed
- **THEN** the panel imports hello's `script` and attaches its `style`

#### Scenario: Login page loads nothing
- **WHEN** the login page is shown without a session
- **THEN** the panel does not request `GET /api/v1/plugins/ui`

### Requirement: Host shares Vue and Naive UI with plugin entries
Before importing any plugin entry, the panel MUST expose its own `vue` and `naive-ui` module namespaces and their versions on `window.__ABINEST__`. A plugin component MUST render inside the host Vue app, so the host's Naive UI theme, locale and light/dark mode apply to it.

#### Scenario: Plugin component follows the host theme
- **WHEN** the panel is in dark mode and a plugin component renders a Naive UI button
- **THEN** the button uses the host's dark theme

### Requirement: Panel entry default export
A panel entry's default export MUST be a `definePanelPlugin` object with a required `setup(ctx)` function, which may return a promise. Other keys MUST NOT be accepted. An entry with a missing or invalid default export MUST be skipped.

#### Scenario: Invalid export is skipped
- **WHEN** a listed entry's default export has no `setup` function
- **THEN** the panel registers nothing for that plugin and continues loading the others

### Requirement: Plugins register slot components during setup
`ctx.slots.register(slotId, component)`, `ctx.composer.registerAction`, `ctx.embeds.registerRenderer`, `ctx.rooms.registerRenderer` and `ctx.i18n.register` MUST be available only while `setup` runs. Registrations MUST be committed for that plugin only after `setup` settles successfully, all together. If `setup` throws or rejects, uses an unknown slot id, makes an invalid composer action, embed renderer, room renderer or catalog registration, or registers outside `setup`, none of that plugin's registrations MUST be kept.

#### Scenario: Registration is committed after setup
- **WHEN** hello's `setup` registers a component for `room.header.actions` and returns
- **THEN** that component is available to the room header actions slot

#### Scenario: Unknown slot discards all registrations
- **WHEN** a plugin's `setup` registers one valid slot and one unknown slot id
- **THEN** no component of that plugin is rendered in any slot

#### Scenario: Late registration fails
- **WHEN** a plugin calls `ctx.slots.register` after its `setup` has settled
- **THEN** the call throws and nothing is registered

#### Scenario: Invalid action discards the slot
- **WHEN** a plugin's `setup` registers a valid header slot component and an invalid composer action
- **THEN** neither the header component nor the action is kept

#### Scenario: Invalid room renderer discards the slot
- **WHEN** a plugin's `setup` registers a valid header slot component and a room renderer with type `Board`
- **THEN** neither the header component nor the room renderer is kept

#### Scenario: Late catalog registration fails
- **WHEN** a plugin calls `ctx.i18n.register` after its `setup` has settled
- **THEN** the call throws and no catalog is merged

### Requirement: Room header actions slot
The room view header actions MUST render every component registered for `room.header.actions`, ordered by `pluginId`, before the host's own header actions. Each component MUST receive props `roomId` (string), `roomKind` (`ANNOUNCEMENT`, `CHAT`, `PRIVATE`, `GROUP` or `PLUGIN`) and `archived` (boolean) for the shown room. The slot MUST also render in a `PLUGIN` room, whether its body is the plugin component or the unavailable placeholder. A component MUST get new props when the user switches rooms.

#### Scenario: Hello button appears in a room header
- **WHEN** hello is loaded and the user opens a `CHAT` room
- **THEN** the header actions show hello's component before the mute button, with that room's `roomId`, `roomKind` `CHAT` and `archived` false

#### Scenario: Header actions in a plugin room
- **WHEN** hello is loaded and the user opens a `board` room of `board-plugin`
- **THEN** the header actions show hello's component with `roomKind` `PLUGIN`

#### Scenario: Room switch updates props
- **WHEN** the user switches from room A to room B
- **THEN** the plugin component's `roomId` prop is room B's id

#### Scenario: No plugin, no extra content
- **WHEN** no plugin registers for `room.header.actions`
- **THEN** the room header actions render exactly as they did before this change

### Requirement: Slot components can read their plugin context
A component the host mounts for a plugin (a slot component or an embed renderer) and its descendants MUST be able to read the context of the plugin that registered it (`pluginId`, `version`, `api`, and the translate function and active locale) through the panel SDK. Two plugins' components MUST each see their own context.

#### Scenario: Component reads its own plugin id
- **WHEN** hello's header component reads the plugin context
- **THEN** `pluginId` is `hello`

#### Scenario: Renderer reads its own plugin id
- **WHEN** plugin `poll-plugin`'s embed renderer reads the plugin context
- **THEN** `pluginId` is `poll-plugin` and `api` targets `/api/v1/ext/poll-plugin`

### Requirement: Panel warns once about a call to a deprecated context function
When a panel plugin calls a deprecated function of its context, or of an object the context gave it, the panel MUST write one warning to the browser console. It MUST name the plugin and the function and carry the deprecation guidance. It MUST be written at most once per plugin and function until the page is loaded again. The call MUST behave as it would without the warning. A call to a function that is not deprecated MUST NOT produce a warning.

#### Scenario: First call is written
- **WHEN** `avatarUrl` is deprecated with the guidance ``0.4.0 Use `avatar`.`` and a component of plugin `hello` calls it
- **THEN** the console shows one warning that names `hello` and `avatarUrl` and contains the guidance, and the call returns its normal result

#### Scenario: Re-render does not repeat the warning
- **WHEN** the component of `hello` renders again and calls `avatarUrl` each time
- **THEN** the console still shows one warning for `hello` and `avatarUrl`

#### Scenario: Each plugin is warned separately
- **WHEN** `hello` and `other` both call the deprecated `avatarUrl`
- **THEN** the console shows one warning for each of them

#### Scenario: Function of an object from the context
- **WHEN** `on` of a realtime channel is deprecated and `hello` calls it on two channels
- **THEN** the console shows one warning for `hello` and that function

#### Scenario: Supported function does not warn
- **WHEN** a panel plugin calls only functions that are not deprecated
- **THEN** the console shows no deprecation warning for that plugin

### Requirement: Plugin api client is scoped to the plugin backend
`ctx.api` MUST offer `get`, `post`, `put`, `patch` and `delete` for paths relative to `/api/v1/ext/<pluginId>`. Requests MUST carry the session cookies and the panel's CSRF header. `get` MUST accept query params. A call MUST resolve with the parsed JSON body on `2xx` and reject with an error carrying the HTTP status, the problem `code` and, when present, the problem `pluginCode` otherwise. A path that does not start with `/` or that contains `..` MUST reject without sending a request.

#### Scenario: Get with query
- **WHEN** hello calls `api.get("/calls", { roomId: "r1" })`
- **THEN** the panel sends `GET /api/v1/ext/hello/calls?roomId=r1` with the session cookies and resolves with the response body

#### Scenario: Error status rejects
- **WHEN** a plugin route responds `504` with code `PLUGIN_TIMEOUT`
- **THEN** the call rejects with status `504` and code `PLUGIN_TIMEOUT`

#### Scenario: Plugin code reaches the caller
- **WHEN** a plugin route responds `409` with code `PLUGIN_REJECTED` and `pluginCode` `POLL_CLOSED`
- **THEN** the call rejects with status `409`, code `PLUGIN_REJECTED` and `pluginCode` `POLL_CLOSED`

#### Scenario: Escaping path rejected
- **WHEN** a plugin calls `api.get("/../users")`
- **THEN** the call rejects and no request is sent

### Requirement: Plugin load failure is isolated
A failed list request, a failed stylesheet or script load, an invalid export, or a `setup` that throws, rejects or does not settle within 10 seconds MUST only skip the affected plugin(s). The panel MUST log the failure to the browser console and stay usable, and other plugins MUST still load.

#### Scenario: One broken entry
- **WHEN** plugin A's `setup` throws and plugin B's `setup` succeeds
- **THEN** B's components render, A's do not, and the panel works normally

#### Scenario: List request fails
- **WHEN** `GET /api/v1/plugins/ui` fails
- **THEN** the panel renders with no plugin components and shows no blocking error

### Requirement: Plugin render failure is isolated
If a slot component throws during setup, render or a lifecycle hook, the panel MUST stop rendering that component, log the error to the console, and keep rendering the other components in that slot and the host page.

#### Scenario: Throwing component is dropped
- **WHEN** a plugin component throws while rendering in the room header
- **THEN** the room header and the other header actions still render

### Requirement: Disabled plugin UI goes away on the next page load
The panel MUST NOT unload an already loaded plugin entry while the page stays open. After the page is loaded again, a plugin that is no longer listed MUST render no components.

#### Scenario: Disable then reload
- **WHEN** an admin disables hello and a user reloads the panel
- **THEN** no hello component renders in the room header

### Requirement: Panel SDK package
`@abinest/plugin-sdk-panel` MUST export `definePanelPlugin`, the plugin context accessor for components, the plugin translation accessor, and types for the slot ids, slot props, composer actions and their `onActivate` argument, embed renderers and their props, room renderers and their props, locale catalogs, plugin context and `api` client. Its room kind type MUST include `PLUGIN`. It MUST declare `vue` and `naive-ui` as peer dependencies with the ranges the panel uses, and it MUST NOT bundle either. It MUST NOT depend on or bundle `vue-i18n`.

#### Scenario: Plugin author typechecks slot props
- **WHEN** a plugin registers a component for `room.header.actions` whose props do not accept `roomId: string`
- **THEN** typechecking the plugin fails

#### Scenario: Plugin author typechecks renderer props
- **WHEN** a plugin registers an embed renderer whose props do not accept `embedId: string`
- **THEN** typechecking the plugin fails

#### Scenario: Plugin author typechecks room renderer props
- **WHEN** a plugin registers a room renderer whose component props do not accept `roomId: string`
- **THEN** typechecking the plugin fails

### Requirement: Plugin runtime context exposes the signed-in user
The plugin runtime context MUST offer `me()`. Slot components, embed renderers, room renderers and their descendants read it through the panel SDK, and a composer action's `onActivate` argument carries it. Every call MUST read the panel's current session, not a value captured at load or setup time. The setup context MUST NOT offer `me`.

#### Scenario: Component reads the signed-in user
- **WHEN** Ada is signed in and hello's header component calls `me()`
- **THEN** the result has Ada's `id`

#### Scenario: Composer action reads the signed-in user
- **WHEN** Ada activates a plugin's composer action
- **THEN** `me()` on the `onActivate` argument returns Ada's user

#### Scenario: Another user signs in on the same tab
- **WHEN** Ada signs out and Grace signs in on the same tab without reloading, and a plugin component calls `me()`
- **THEN** the result has Grace's `id`

#### Scenario: Setup has no current user
- **WHEN** a plugin reads `me` on the context passed to `setup`
- **THEN** typechecking the plugin fails

### Requirement: Signed-in user shape
`me()` MUST return `{ id, email, name, avatarUpdatedAt, role }` for the signed-in user. `name` MUST be a string or `null`. `avatarUpdatedAt` MUST be an ISO 8601 string or `null`. `role` MUST be the user's platform role, `USER` or `ADMIN`. The result MUST NOT contain any other field.

#### Scenario: Regular user without an avatar
- **WHEN** user `u1` with email `ada@example.com`, name `Ada`, no avatar and platform role `USER` is signed in and a plugin calls `me()`
- **THEN** the result is `{ id: "u1", email: "ada@example.com", name: "Ada", avatarUpdatedAt: null, role: "USER" }`

#### Scenario: Platform admin
- **WHEN** a platform admin is signed in and a plugin calls `me()`
- **THEN** the result has `role` `ADMIN`

#### Scenario: Self-only fields are not exposed
- **WHEN** the signed-in user's password expires on a known date and a plugin calls `me()`
- **THEN** the result has no `passwordExpiresAt`, `availability` or `emailVerificationPending` field

### Requirement: Current user is reactive and read-only
A Vue computed, watcher or render that calls `me()` MUST run again when the signed-in user or any field of the result changes. Each call MUST return a new object, and changing a returned object MUST NOT change the panel's session or the result of later calls.

#### Scenario: Profile change reaches a plugin component
- **WHEN** a plugin component renders `me()?.name` and the member changes their name in their profile
- **THEN** the component renders the new name without a page reload

#### Scenario: Plugin changes a returned object
- **WHEN** a plugin sets `name` on an object returned by `me()` to `Mallory`
- **THEN** the panel's user menu still shows the member's own name and the next `me()` call returns it

### Requirement: Current user is null after the session ends
`me()` MUST return `null` while the panel has no signed-in user, including after a request returns `401` and before the page moves to the login screen. Plugin components that are still mounted then MUST keep rendering.

#### Scenario: Session expires while a plugin component is open
- **WHEN** a plugin component is open, a request returns `401` and the component calls `me()` before the next navigation
- **THEN** `me()` returns `null` and the room header still renders

### Requirement: Plugin runtime context builds avatar URLs
The plugin runtime context MUST offer `avatarUrl(user, size)`, which takes any `{ id, avatarUpdatedAt }` and `size` `thumb` or `sm`. It MUST return `null` when `avatarUpdatedAt` is `null`. Otherwise it MUST return the same-origin URL that serves that user's avatar at that size to a signed-in member, and the URL MUST change when `avatarUpdatedAt` changes.

#### Scenario: Avatar of the signed-in user
- **WHEN** the signed-in user has an avatar and a plugin calls `avatarUrl(me(), "sm")`
- **THEN** the result is a URL that loads that user's `sm` avatar with the session cookies

#### Scenario: Avatar of a user resolved on the server
- **WHEN** a plugin's server returns a user from `users.get` with a non-null `avatarUpdatedAt`, and the plugin component calls `avatarUrl(user, "thumb")`
- **THEN** the result is a URL that loads that user's `thumb` avatar

#### Scenario: User without an avatar
- **WHEN** a plugin calls `avatarUrl` for a user whose `avatarUpdatedAt` is `null`
- **THEN** the result is `null`

#### Scenario: Replaced avatar gets a new URL
- **WHEN** a user replaces their avatar and a plugin calls `avatarUrl` with the new `avatarUpdatedAt`
- **THEN** the result differs from the URL built with the previous `avatarUpdatedAt`

### Requirement: Panel SDK exports the signed-in user types
`@abinest/plugin-sdk-panel` MUST export types for the signed-in user and for avatar sizes. Its runtime context type MUST declare `me()` as returning that user or `null`.

#### Scenario: Plugin author must handle a missing user
- **WHEN** a plugin reads `me().id` without checking for `null`
- **THEN** typechecking the plugin fails

### Requirement: Plugin runtime context opens rooms
The plugin runtime context MUST offer `navigation.openRoom(roomId, options)`. Slot components, embed renderers, room renderers and their descendants read it through the panel SDK, and a composer action's `onActivate` argument carries it. The setup context MUST NOT offer `navigation`.

#### Scenario: Embed card opens a plugin room
- **WHEN** a member clicks `board-plugin`'s issue embed card in a chat room and the renderer calls `openRoom(boardRoomId, { query: { issue: "42" } })`
- **THEN** the panel shows `/rooms/<boardRoomId>?issue=42` and the board component receives `query` `{ issue: "42" }`

#### Scenario: Composer action opens a room
- **WHEN** a plugin's `onActivate` calls `navigation.openRoom(roomId)` on its argument
- **THEN** the panel shows that room

#### Scenario: Setup has no navigation
- **WHEN** a plugin reads `navigation` on the context passed to `setup`
- **THEN** typechecking the plugin fails

### Requirement: openRoom accepts any room id
`openRoom` MUST navigate to the given room whatever its kind or owning plugin. It MUST NOT check access before navigating; the room view MUST apply its usual access rules, so a room the member cannot see MUST show the room view's not-found state.

#### Scenario: Another plugin's room
- **WHEN** `kanban-plugin` calls `openRoom` with the id of a `board-plugin` room the member can see
- **THEN** the panel shows that room and its board component

#### Scenario: Chat room
- **WHEN** a plugin calls `openRoom` with the id of a chat room the member belongs to
- **THEN** the panel shows that chat room

#### Scenario: Room the member cannot see
- **WHEN** a plugin calls `openRoom` with the id of a room in a project the member is not in
- **THEN** the panel shows that room URL with the room view's `ROOM_NOT_FOUND` message

### Requirement: openRoom sets the whole room query
The resulting URL query MUST be exactly `options.query`, or empty when it is omitted. Keys of the current URL query MUST NOT be kept. Calling `openRoom` for the open room with a different query MUST only change the query.

#### Scenario: Plugin changes one key
- **WHEN** the URL is `/rooms/<boardRoom>?issue=42&session=abc` and the board component calls `openRoom(boardRoom, { query: { issue: "43" } })`
- **THEN** the URL becomes `/rooms/<boardRoom>?issue=43`

#### Scenario: No query option
- **WHEN** the URL is `/rooms/<boardRoom>?issue=42` and the board component calls `openRoom(boardRoom)`
- **THEN** the URL becomes `/rooms/<boardRoom>` and the board component receives `query` `{}`

### Requirement: openRoom adds a history entry unless asked to replace
`openRoom` MUST add a browser history entry by default. With `replace: true` it MUST replace the current entry instead.

#### Scenario: Default adds an entry
- **WHEN** the board component calls `openRoom(boardRoom, { query: { issue: "43" } })` from `?issue=42` and the member presses back
- **THEN** the URL is `/rooms/<boardRoom>?issue=42`

#### Scenario: Replace keeps the history length
- **WHEN** the board component calls `openRoom(boardRoom, { query: { filter: "bug" }, replace: true })` from `?filter=bu` and the member presses back
- **THEN** the URL is the page that was open before `?filter=bu`

### Requirement: openRoom rejects invalid input
`openRoom` MUST throw, without navigating, when `roomId` is not a non-empty string, when a query key does not match `^[a-z][a-z0-9-]{0,31}$`, when a query value is not a string or has more than 256 characters, or when the query has more than 8 keys.

#### Scenario: Invalid key
- **WHEN** a plugin calls `openRoom(boardRoom, { query: { Issue: "42" } })`
- **THEN** the call throws and the URL does not change

#### Scenario: Number value
- **WHEN** a plugin calls `openRoom` with `query` `{ issue: 42 }` through an untyped call
- **THEN** the call throws and the URL does not change

#### Scenario: Empty room id
- **WHEN** a plugin calls `openRoom("")`
- **THEN** the call throws and the URL does not change

### Requirement: Panel SDK exports the room query and navigation types
`@abinest/plugin-sdk-panel` MUST export a type for a room query (read-only string record), for `openRoom` options and for the navigation API. Its room renderer props type MUST include `query`, and its runtime context type MUST declare `navigation`.

#### Scenario: Renderer reads the query
- **WHEN** a plugin room component declares the `query` prop with the exported room query type
- **THEN** it typechecks as a room renderer component

#### Scenario: Renderer without the query prop
- **WHEN** a plugin room component declares only `roomId`
- **THEN** it still typechecks as a room renderer component

#### Scenario: Non-string query value
- **WHEN** a plugin passes `{ query: { issue: 42 } }` to `openRoom`
- **THEN** typechecking the plugin fails
