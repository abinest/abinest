# Spec Delta

## MODIFIED Requirements

### Requirement: Handler JSON response
A successful `handle` return value MUST be sent as `200` JSON. `null` or `undefined` MUST be sent as `{}`. A plugin HTTP error MUST follow the plugin HTTP error rule. Any other uncaught throw, or a rejection from the worker, MUST become `500` `problem+json` without leaking the throw message in `detail`. A call that times out MUST follow the route-timeout rule instead.

#### Scenario: Empty body
- **WHEN** `handle` returns `undefined`
- **THEN** the client receives `200` and a JSON object `{}`

#### Scenario: Throw does not leak
- **WHEN** a route `handle` throws `Error("secret")`
- **THEN** the client receives `500` `problem+json` whose `detail` does not contain `secret`

### Requirement: Worker plugin context keeps the author-facing shape
The context passed to `start` in a worker MUST expose `pluginId`, `version`, `root`, `db`, `log`, `routes.register`, `commands.register`, `messages.send`, `embeds.create` and `embeds.publish`. `log` calls MUST reach the host log with the `[plugin:<id>]` prefix. `messages.send`, `embeds.create` and `embeds.publish` MUST resolve with the host's result or reject with the host's error. `routes.register` and `commands.register` MUST remain synchronous from the plugin's point of view.

#### Scenario: Log reaches the host
- **WHEN** a plugin calls `app.log.info("hi")` in its worker
- **THEN** the host logs `[plugin:<id>] hi` at info level

#### Scenario: Send resolves through the host
- **WHEN** a plugin awaits `app.messages.send` for an allowed room
- **THEN** the message is persisted as the persona author and the awaited value is the host's result

#### Scenario: Embed create resolves through the host
- **WHEN** a plugin awaits `app.embeds.create` for a visible non-archived `CHAT` room
- **THEN** the awaited value holds the new embed `id`

#### Scenario: Publish rejects through the host
- **WHEN** a plugin awaits `app.embeds.publish` for a `kind` and `ref` it never created
- **THEN** the awaited call rejects and no event is delivered

## ADDED Requirements

### Requirement: Routes may declare a scope
A route MAY set `scope` to `room` or `embed`, and MAY then set `roomKinds` to a non-empty list of distinct room kinds. A scoped route MUST use `auth` `session`. `roomKinds` without `scope`, an unknown scope, an empty or invalid `roomKinds`, or a scoped `public` route MUST fail `start` under the atomic registration rule.

#### Scenario: Scoped public route fails start
- **WHEN** a plugin registers `GET /x` with `auth` `public` and `scope` `room`
- **THEN** the plugin is not running and `/x` is not served

#### Scenario: Room kinds without scope fails start
- **WHEN** a plugin registers `POST /x` with `roomKinds` `["CHAT"]` and no `scope`
- **THEN** the plugin is not running

### Requirement: Scoped routes read the target id from the request
A scoped route MUST read its target id (`roomId` for `room`, `embedId` for `embed`) from the query string for `GET` and `DELETE` and from the JSON body otherwise. A missing, non-string or empty target id MUST be rejected with `422` and `VALIDATION_FAILED` before `handle` runs. The session check MUST run before the target id is read.

#### Scenario: Missing room id
- **WHEN** a signed-in user posts `{}` to a route with `scope` `room`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and `handle` does not run

#### Scenario: Anonymous scoped call
- **WHEN** a request without a session calls a scoped route
- **THEN** the system responds with `401` and `handle` does not run

### Requirement: Room scope authorizes the target room
For a `room` route, a caller who cannot see the room under the room-read visibility rules MUST receive `404` and `ROOM_NOT_FOUND`. A room kind outside `roomKinds` MUST be rejected with `409` and `ROOM_KIND_INVALID`. For any method other than `GET`, an archived room MUST be rejected with `409` and `ROOM_ARCHIVED`. Otherwise `handle` MUST receive `req.room` with the room `id`, `kind` and `archived`.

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

### Requirement: Embed scope authorizes the target embed
For an `embed` route, an unknown embed id, or an embed whose `pluginId` is not the route's plugin, MUST produce `404` and `EMBED_NOT_FOUND`. A caller who cannot see the embed's room MUST receive `404` and `ROOM_NOT_FOUND`. Room kind and archived checks MUST follow the room scope rule. Otherwise `handle` MUST receive `req.room` and `req.embed` with `id`, `kind` and `ref`. The host MUST NOT call the plugin to make this decision.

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

### Requirement: Unscoped routes get no room or embed
A route without `scope` MUST behave as before this change, and its `handle` MUST receive `req.room` and `req.embed` as null. A `room` route MUST receive `req.embed` as null.

#### Scenario: Hello ping is unscoped
- **WHEN** a signed-in user calls hello's `GET /ping`
- **THEN** `handle` runs with `req.room` and `req.embed` null

### Requirement: Plugin handlers reject with a plugin HTTP error
The server SDK MUST export `PluginHttpError` built from a `status` in `400`, `403`, `404`, `409` or `422` and a `code` matching `^[A-Z][A-Z0-9_]{0,63}$`; other values MUST throw on construction. When a route `handle` throws one, the gateway MUST respond with that status and `problem+json` whose `code` is `PLUGIN_REJECTED` and whose `pluginCode` is the plugin's code, with a `detail` that does not contain plugin text.

#### Scenario: Poll closed
- **WHEN** a route `handle` throws `new PluginHttpError(409, "POLL_CLOSED")`
- **THEN** the client receives `409` `problem+json` with `code` `PLUGIN_REJECTED` and `pluginCode` `POLL_CLOSED`

#### Scenario: Invalid status
- **WHEN** a handler constructs `new PluginHttpError(500, "X")`
- **THEN** the construction throws and the client receives `500` `problem+json` without `pluginCode`

#### Scenario: Command throw is only logged
- **WHEN** a slash-command `handle` throws a `PluginHttpError`
- **THEN** the host logs it under the command-failure rule and the triggering message remains

### Requirement: ErrorCode includes PLUGIN_REJECTED
`ErrorCode` in `@abinest/contracts` MUST include `PLUGIN_REJECTED` with a default HTTP status of `400`. The problem detail schema MUST accept an optional `pluginCode` string member.

#### Scenario: Contract parses a plugin rejection
- **WHEN** a client parses `{ status: 409, code: "PLUGIN_REJECTED", pluginCode: "POLL_CLOSED", ... }` with the problem detail schema
- **THEN** parsing succeeds and `pluginCode` is `POLL_CLOSED`

### Requirement: Server SDK escapes plain text for a message body
The server SDK MUST export a function that turns plain text into a message body that renders as that exact text under the message renderer. The result MUST hold no inline token, markdown construct or HTML, and a plugin send of it MUST create no `MessageMention` row and invoke no command.

#### Scenario: Token-shaped text stays text
- **WHEN** a plugin sends the escaped form of `<mention:everyone> **hi**`
- **THEN** the stream shows the text `<mention:everyone> **hi**`, no mention row is stored and no one is notified
