# plugin-rooms Specification

## Purpose

Lets a plugin declare a room type whose whole body it renders, so project admins can place plugin-owned surfaces such as boards or dashboards in a workspace next to chat and announcement rooms.

## Requirements

### Requirement: RoomKind includes PLUGIN
The Prisma enum `RoomKind` MUST gain the value `PLUGIN` after `GROUP`. No other enum value MUST change or be removed. The contracts room kind schema MUST accept `PLUGIN` everywhere it accepts a room kind in a response.

#### Scenario: Enum has the new value
- **WHEN** the Prisma schema for this change is generated
- **THEN** `RoomKind` is `ANNOUNCEMENT`, `CHAT`, `PRIVATE`, `GROUP`, `PLUGIN`

### Requirement: Room stores the plugin room identity
The Prisma `Room` model MUST gain `pluginId` (`String?`, `@db.VarChar(64)`) and `pluginRoomType` (`String?`, `@db.VarChar(32)`), both with no default, and an index on `pluginId`. Neither MUST be unique or relate to `PluginInstall`. A `PLUGIN` room MUST have both set and a non-null `workspaceId`; every other kind MUST have both null. No other `Room` field, relation, index or cascade MUST change.

#### Scenario: Schema has the new columns
- **WHEN** the Prisma schema for this change is generated
- **THEN** `Room` has nullable `pluginId` and `pluginRoomType` with those lengths, an index on `pluginId`, and no new relation

#### Scenario: Chat room has no plugin identity
- **WHEN** a membership admin creates a `CHAT` room
- **THEN** its `pluginId` and `pluginRoomType` are null

#### Scenario: Uninstall does not cascade
- **WHEN** the `plugin_installs` row of `board-plugin` is deleted
- **THEN** every room whose `pluginId` is `board-plugin` still exists

### Requirement: Plugin room migration is create-only with no backfill
The enum value, the two columns and the index MUST be added only through the API create-only migration script, and the migration MUST NOT be hand-edited. The migration MUST NOT contain data SQL. Existing rooms MUST keep null `pluginId` and `pluginRoomType`.

#### Scenario: Existing rooms untouched
- **WHEN** the migration is applied to a database that already has rooms
- **THEN** no existing room changes kind and every existing room has null `pluginId` and `pluginRoomType`

### Requirement: Plugin registers room types at start
A plugin MUST register room types only during `start` through `app.rooms.registerType({ type })`. `type` MUST match `^[a-z][a-z0-9-]{0,31}$`. One plugin MUST NOT register the same `type` twice; an invalid or duplicate type MUST fail that `start`. Two plugins MAY register the same `type`. `stop` MUST drop that plugin's room types.

#### Scenario: Board plugin registers a type
- **WHEN** `board-plugin` registers type `board` during `start` and returns
- **THEN** the pair `board-plugin`/`board` is a registered room type while the plugin runs

#### Scenario: Invalid type fails start
- **WHEN** a plugin registers type `Board` or `board_1`
- **THEN** that plugin is not running and none of its routes, commands or room types are registered

#### Scenario: Duplicate type fails start
- **WHEN** a plugin registers type `board` twice during one `start`
- **THEN** that plugin is not running

#### Scenario: Same type in two plugins
- **WHEN** `board-plugin` and `kanban-plugin` each register type `board`
- **THEN** both plugins run and both pairs are registered

#### Scenario: Late registration fails
- **WHEN** a handler calls `app.rooms.registerType` after `start` has returned
- **THEN** the call throws in the worker and no room type is added

### Requirement: Signed-in users list available room types
`GET /api/v1/plugins/room-types` MUST return `200` `{ data }` to any signed-in `USER` or `ADMIN`. Each item MUST have `pluginId` and `type`. The list MUST contain exactly the room types registered by running plugins, ordered by `pluginId` and then `type`. A missing session MUST receive `401`.

#### Scenario: Running plugin type is listed
- **WHEN** `board-plugin` is running with type `board` and a `USER` calls the endpoint
- **THEN** `data` contains `{ pluginId: "board-plugin", type: "board" }`

#### Scenario: Stopped plugin type is absent
- **WHEN** `board-plugin` is disabled or its worker has failed
- **THEN** `data` contains no item with `pluginId` `board-plugin`

#### Scenario: Anonymous listing rejected
- **WHEN** the endpoint is called without a valid session
- **THEN** the system responds with `401`

### Requirement: ErrorCode includes PLUGIN_ROOM_TYPE_UNAVAILABLE
`ErrorCode` MUST include `PLUGIN_ROOM_TYPE_UNAVAILABLE` with HTTP status `409`. It MUST be used when a create names a `pluginId` and `pluginRoomType` pair that no running plugin has registered.

#### Scenario: Stable code
- **WHEN** a client reads the contracts `ErrorCode`
- **THEN** `PLUGIN_ROOM_TYPE_UNAVAILABLE` is present

### Requirement: Plugin room visibility follows the plugin install
A `PLUGIN` room MUST be visible only when a `plugin_installs` row exists for its `pluginId` with `enabled` true, in addition to project membership. A hidden plugin room MUST be absent from the directory and search, and room reads, realtime subscription and room-scoped plugin routes MUST treat it as `404` `ROOM_NOT_FOUND`.

#### Scenario: Disabled plugin hides its rooms
- **WHEN** an admin disables `board-plugin` and a project member reads the directory
- **THEN** no room with `pluginId` `board-plugin` is listed

#### Scenario: Hidden room read
- **WHEN** a project member reads a room of a disabled plugin by id
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

#### Scenario: Re-enable shows the rooms again
- **WHEN** the admin enables `board-plugin` again
- **THEN** its rooms are listed again with their earlier name, slug and archive state

### Requirement: An enabled plugin that is not running keeps its rooms
A `PLUGIN` room whose plugin install is enabled MUST stay visible when the plugin's worker is not running, failed to start or crashed. Only the creation of new rooms of its types MUST depend on the plugin running.

#### Scenario: Crashed plugin keeps rooms listed
- **WHEN** `board-plugin` is enabled and its worker has failed
- **THEN** its rooms are still listed in the directory and readable by project members

### Requirement: Uninstall keeps plugin rooms
Uninstalling a plugin, with or without `purgeData`, MUST NOT delete, archive or alter its rooms or their participants. They MUST stay hidden while no install row exists and MUST become visible again once the plugin is installed and enabled.

#### Scenario: Uninstall hides the rooms
- **WHEN** an admin uninstalls `board-plugin` with `purgeData=true`
- **THEN** its rooms still exist and are absent from every member's directory

#### Scenario: Reinstall brings them back
- **WHEN** `board-plugin` is installed again and is enabled
- **THEN** its earlier rooms are listed again

### Requirement: Plugin rooms have no message stream
For a `PLUGIN` room, listing messages, posting a message and starting a call MUST be rejected with `409` and `ROOM_KIND_INVALID`. A plugin `messages.send` or `embeds.create` targeting a `PLUGIN` room MUST be rejected. No `Message` row MUST ever belong to a `PLUGIN` room.

#### Scenario: Posting into a plugin room
- **WHEN** a project member posts a message to a visible `PLUGIN` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID` and stores nothing

#### Scenario: Listing messages of a plugin room
- **WHEN** a project member lists the messages of a visible `PLUGIN` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID`

### Requirement: Room payloads identify the plugin room type
Every room item in `GET /rooms/:id`, the directory and room search results MUST include `plugin` as `{ id, type }` for a `PLUGIN` room and `null` for every other kind. A `PLUGIN` room read MUST return an empty `participants` list and `customName` null.

#### Scenario: Plugin room read
- **WHEN** a project member reads a visible room of type `board` from `board-plugin`
- **THEN** the response has kind `PLUGIN`, `plugin` `{ id: "board-plugin", type: "board" }` and empty `participants`

#### Scenario: Chat room read
- **WHEN** a project member reads a `CHAT` room
- **THEN** the response has `plugin` null

### Requirement: Panel plugins register room renderers
During `setup` a panel plugin MAY call `ctx.rooms.registerRenderer({ type, label, icon, component })`. `type` MUST match the room type grammar and `label` MUST be a key in the plugin's catalog. One plugin MUST NOT register two renderers for one `type`. A renderer MUST apply only to rooms whose `plugin.id` is the registering plugin and whose `plugin.type` is that `type`.

#### Scenario: Renderer is keyed by plugin and type
- **WHEN** `board-plugin` and `kanban-plugin` each register a renderer for type `board`
- **THEN** a room with `plugin.id` `board-plugin` uses only the `board-plugin` renderer

#### Scenario: Duplicate type discards the plugin's registrations
- **WHEN** a plugin registers two renderers for type `board` during one `setup`
- **THEN** none of that plugin's registrations are kept

### Requirement: The room view mounts the plugin body
For a `PLUGIN` room whose renderer is loaded, the room view MUST keep the host header and render the renderer's component as the whole body, with no message list or composer. The component MUST receive `roomId`, `roomType`, `archived` and `query`, and MUST get new props when the user switches rooms.

#### Scenario: Board room opens
- **WHEN** a member opens a `board` room of a loaded `board-plugin`
- **THEN** the header shows the room name and header actions, and the body is the board component with that room's `roomId`, `roomType` `board`, `archived` false and `query` `{}`

#### Scenario: Room switch updates props
- **WHEN** the user switches from board room A to board room B
- **THEN** the board component's `roomId` prop is room B's id

### Requirement: An unavailable plugin room shows a placeholder
When a visible `PLUGIN` room has no loaded renderer for its plugin and type, because the plugin is not running, its panel entry failed to load or it registers no such renderer, the room view MUST keep the host header and show a "this plugin is currently unavailable" body. A renderer that throws while rendering MUST show the same body.

#### Scenario: Crashed plugin room
- **WHEN** a member opens a room of an enabled `board-plugin` whose worker has failed
- **THEN** the header renders and the body says the plugin is currently unavailable

#### Scenario: Renderer throws
- **WHEN** the board component throws during render
- **THEN** the body shows the unavailable placeholder and the rest of the panel keeps working

### Requirement: Plugin room renderer receives the URL query
The `query` prop of a plugin room renderer MUST hold the query of the room URL, as an object of string values, after the filtering rules of this spec. It MUST be `{}` when the URL has no query or no key survives filtering.

#### Scenario: Deep link to an issue
- **WHEN** a member opens `/rooms/<boardRoom>?issue=42` and the room is a `board` room of a loaded `board-plugin`
- **THEN** the board component receives `query` `{ issue: "42" }`

#### Scenario: Two keys
- **WHEN** a member opens `/rooms/<boardRoom>?issue=42&session=abc`
- **THEN** the board component receives `query` `{ issue: "42", session: "abc" }`

#### Scenario: Value is passed decoded and as text
- **WHEN** a member opens `/rooms/<boardRoom>?filter=a%20b%3Cc%3E`
- **THEN** the board component receives `query` `{ filter: "a b<c>" }` and the host renders nothing from it

### Requirement: A query change keeps the plugin room component
When only the query of the open plugin room changes, the room view MUST update the renderer's `query` prop in place and MUST NOT start the component again. Opening another room MUST start the component again with that room's query.

#### Scenario: Selecting another issue
- **WHEN** the URL changes from `/rooms/<boardRoom>?issue=42` to `/rooms/<boardRoom>?issue=43`
- **THEN** the same board component instance receives `query` `{ issue: "43" }`

#### Scenario: Query cleared
- **WHEN** the URL changes from `/rooms/<boardRoom>?issue=42` to `/rooms/<boardRoom>`
- **THEN** the same board component instance receives `query` `{}`

#### Scenario: Back button restores the earlier query
- **WHEN** a member moved from `?issue=42` to `?issue=43` in a new history entry and presses the browser back button
- **THEN** the board component receives `query` `{ issue: "42" }`

### Requirement: Room query keys and values are filtered
The host MUST keep only keys that match `^[a-z][a-z0-9-]{0,31}$` and whose value is a string of at most 256 characters. A repeated key MUST use its first value. A key without a value MUST be dropped. At most the first 8 surviving keys, in URL order, MUST be kept. Dropped keys MUST NOT change the URL.

#### Scenario: Invalid key dropped
- **WHEN** a member opens `/rooms/<boardRoom>?Issue=1&issue_id=2&issue=3`
- **THEN** the board component receives `query` `{ issue: "3" }` and the URL is unchanged

#### Scenario: Repeated key
- **WHEN** a member opens `/rooms/<boardRoom>?tag=a&tag=b`
- **THEN** the board component receives `query` `{ tag: "a" }`

#### Scenario: Key without a value
- **WHEN** a member opens `/rooms/<boardRoom>?open&issue=42`
- **THEN** the board component receives `query` `{ issue: "42" }`

#### Scenario: Value too long
- **WHEN** a member opens a board room URL whose `note` value has 257 characters
- **THEN** the board component's `query` has no `note` key

#### Scenario: Too many keys
- **WHEN** a member opens a board room URL with ten valid keys `a1` to `a10`
- **THEN** the board component receives only `a1` to `a8`

### Requirement: Only plugin rooms use the room query
For an `ANNOUNCEMENT`, `CHAT`, `PRIVATE` or `GROUP` room, the room view MUST ignore the URL query and MUST behave as if the URL had none. The query MUST NOT be passed to `room.header.actions` slot components or the unavailable placeholder.

#### Scenario: Chat room with a query
- **WHEN** a member opens `/rooms/<chatRoom>?issue=42`
- **THEN** the chat room renders its messages and composer as it does without the query

#### Scenario: Unavailable plugin room with a query
- **WHEN** a member opens `/rooms/<boardRoom>?issue=42` while `board-plugin` is enabled but its worker has failed
- **THEN** the body shows the unavailable placeholder

### Requirement: Room query survives sign-in
A signed-out visitor who opens a plugin room URL with a query MUST reach that room with the same query after signing in.

#### Scenario: Deep link before sign-in
- **WHEN** a signed-out visitor opens `/rooms/<boardRoom>?issue=42` and signs in
- **THEN** the panel opens `/rooms/<boardRoom>?issue=42` and the board component receives `query` `{ issue: "42" }`
