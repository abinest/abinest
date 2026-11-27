## MODIFIED Requirements

### Requirement: Room scope authorizes the target room
For a `room` route, a caller who cannot see the room under the room-read visibility rules MUST receive `404` and `ROOM_NOT_FOUND`. A former group participant MUST count as unable to see the room, even though they may read its retained history. A room kind outside `roomKinds` MUST be rejected with `409` and `ROOM_KIND_INVALID`. For any method other than `GET`, an archived room MUST be rejected with `409` and `ROOM_ARCHIVED`. Otherwise `handle` MUST receive `req.room` with the room `id`, `kind` and `archived`.

#### Scenario: Visible chat room
- **WHEN** a participant posts `{ "roomId": "r1" }` to a `room` route with `roomKinds` `["CHAT", "GROUP"]` and `r1` is a non-archived `CHAT` room
- **THEN** `handle` runs with `req.room` `{ id: "r1", kind: "CHAT", archived: false }`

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

### Requirement: Embed scope authorizes the target embed
For an `embed` route, an unknown embed id, or an embed whose `pluginId` is not the route's plugin, MUST produce `404` and `EMBED_NOT_FOUND`. A caller who cannot see the embed's room MUST receive `404` and `ROOM_NOT_FOUND`. A former group participant of that room MUST be authorized only as the `group-membership-history` retained plugin card rules allow. Room kind and archived checks MUST follow the room scope rule. Otherwise `handle` MUST receive `req.room` and `req.embed` with `id`, `kind` and `ref`. The host MUST NOT call the plugin to make this decision.

#### Scenario: Own embed
- **WHEN** a participant of room `r1` posts `{ "embedId": "cm3x" }` to plugin `poll-plugin`'s `embed` route and `cm3x` is `poll-plugin`'s embed with kind `poll`, ref `p_81` in `r1`
- **THEN** `handle` runs with `req.embed.ref` `p_81` and `req.room.id` `r1`

#### Scenario: Other plugin's embed
- **WHEN** a caller targets an embed of plugin `vote-plugin` on plugin `poll-plugin`'s `embed` route
- **THEN** the system responds with `404` and `EMBED_NOT_FOUND` and `handle` does not run

#### Scenario: Embed in a hidden room
- **WHEN** a signed-in user targets a `poll-plugin` embed in a room they cannot see
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and `handle` does not run

#### Scenario: Archived room write
- **WHEN** a participant posts to an `embed` route for an embed whose room is archived
- **THEN** the system responds with `409` and `ROOM_ARCHIVED`

#### Scenario: Former participant reads a retained card
- **WHEN** a former group participant calls a `GET` `embed` route for a card in their retained history
- **THEN** `handle` runs with that `req.embed` and the group as `req.room`

#### Scenario: Former participant writes to a retained card
- **WHEN** that former participant posts to an `embed` route for the same card
- **THEN** the system responds with `409` and `ROOM_LEFT` and `handle` does not run
