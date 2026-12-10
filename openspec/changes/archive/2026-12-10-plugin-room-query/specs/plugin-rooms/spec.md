# Spec Delta

## MODIFIED Requirements

### Requirement: The room view mounts the plugin body
For a `PLUGIN` room whose renderer is loaded, the room view MUST keep the host header and render the renderer's component as the whole body, with no message list or composer. The component MUST receive `roomId`, `roomType`, `archived` and `query`, and MUST get new props when the user switches rooms.

#### Scenario: Board room opens
- **WHEN** a member opens a `board` room of a loaded `board-plugin`
- **THEN** the header shows the room name and header actions, and the body is the board component with that room's `roomId`, `roomType` `board`, `archived` false and `query` `{}`

#### Scenario: Room switch updates props
- **WHEN** the user switches from board room A to board room B
- **THEN** the board component's `roomId` prop is room B's id

## ADDED Requirements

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
