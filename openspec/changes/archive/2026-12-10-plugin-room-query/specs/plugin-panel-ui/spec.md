# Spec Delta

## ADDED Requirements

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
