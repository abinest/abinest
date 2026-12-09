# Spec Delta

## MODIFIED Requirements

### Requirement: Registrations are committed atomically after start
Routes, commands, and room types registered during `start` MUST be collected in the worker and sent to the host only after `start` returns. The host MUST validate every collected registration with the existing path, auth, duplicate, command-name, and room-type rules and MUST commit them all or none. If any is invalid or conflicts, `start` MUST fail, no route, command, or room type of that plugin MUST be registered, and the worker MUST be terminated. A registration made outside `start` MUST fail.

#### Scenario: One bad route rejects all
- **WHEN** a plugin registers `GET /ok` and then `POST /x` with `auth` `public` during `start`
- **THEN** the plugin is not running and neither `/ok` nor `/x` is served

#### Scenario: Valid set is committed together
- **WHEN** hello `start` registers `GET /ping`, `GET /calls`, and command `hello` and returns
- **THEN** all three are served only after the plugin is running

#### Scenario: Bad room type rejects routes too
- **WHEN** a plugin registers `GET /ok` and room type `Board` during `start`
- **THEN** the plugin is not running, `/ok` is not served, and it has no room type

#### Scenario: Late registration fails
- **WHEN** a handler calls `app.routes.register` after `start` has returned
- **THEN** the call throws in the worker and no route is added

### Requirement: Room scope authorizes the target room
For a `room` route, a caller who cannot see the room under the room-read visibility rules MUST receive `404` and `ROOM_NOT_FOUND`. A former group participant MUST count as unable to see the room, even though they may read its retained history. A `PLUGIN` room hidden under the `plugin-rooms` visibility rule MUST count as unable to see the room. A room kind outside `roomKinds` MUST be rejected with `409` and `ROOM_KIND_INVALID`; `roomKinds` MAY include `PLUGIN`. The host MUST NOT limit a route to `PLUGIN` rooms of the calling plugin. For any method other than `GET`, an archived room MUST be rejected with `409` and `ROOM_ARCHIVED`. Otherwise `handle` MUST receive `req.room` with the room `id`, `kind`, `archived`, and `plugin`, which is `{ id, type }` for a `PLUGIN` room and `null` for every other kind.

#### Scenario: Visible chat room
- **WHEN** a participant posts `{ "roomId": "r1" }` to a `room` route with `roomKinds` `["CHAT", "GROUP"]` and `r1` is a non-archived `CHAT` room
- **THEN** `handle` runs with `req.room` `{ id: "r1", kind: "CHAT", archived: false, plugin: null }`

#### Scenario: Own plugin room
- **WHEN** a project member posts `{ "roomId": "r5" }` to a `board-plugin` route with `roomKinds` `["PLUGIN"]` and `r5` is a visible `board` room of `board-plugin`
- **THEN** `handle` runs with `req.room` `{ id: "r5", kind: "PLUGIN", archived: false, plugin: { id: "board-plugin", type: "board" } }`

#### Scenario: Another plugin's room is passed through
- **WHEN** a project member calls a `hello` route with `roomKinds` `["PLUGIN"]` for visible room `r5` of `board-plugin`
- **THEN** `handle` runs with `req.room.plugin` `{ id: "board-plugin", type: "board" }`

#### Scenario: Hidden plugin room
- **WHEN** a project member calls a `room` route for a room of a disabled plugin
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and `handle` does not run

#### Scenario: Hidden room
- **WHEN** a signed-in user who cannot see room `r2` posts `{ "roomId": "r2" }` to a `room` route
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and `handle` does not run

#### Scenario: Disallowed kind
- **WHEN** a participant of `PRIVATE` room `r3` posts to a `room` route with `roomKinds` `["CHAT"]`
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID`

#### Scenario: Archived room write
- **WHEN** a member posts to a `room` route for an archived room they can see
- **THEN** the system responds with `409` and `ROOM_ARCHIVED`

#### Scenario: Former participant on a room route
- **WHEN** a former group participant calls a `room` route for that group with `GET`
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and `handle` does not run
