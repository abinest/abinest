# plugin-host-reads Specification

## Purpose

Lets a running plugin read users, projects, rooms and the people in them through the host, so it can resolve stored user ids, offer person pickers and list who belongs to a room, without direct access to host tables.

## Requirements

### Requirement: Plugin context exposes read-only host lookups
The server SDK start context MUST provide `users.get`, `users.search`, `projects.get`, `projects.members`, `rooms.get` and `rooms.participants`, next to the existing `rooms.registerType`. Each call MUST resolve with the host's result or reject with the host's error. Where a requirement names an error code, the rejection's message MUST be exactly that code. A lookup MUST NOT create, update or delete any stored data, and MUST NOT emit any realtime event.

#### Scenario: Lookup resolves through the host
- **WHEN** a running plugin awaits `app.users.get(["u1"])` and user `u1` exists
- **THEN** the awaited value holds that user's result

#### Scenario: Lookup changes nothing
- **WHEN** a plugin calls any lookup
- **THEN** no row changes and no realtime event is emitted

### Requirement: Lookups read as the plugin, not as a user
A lookup MUST NOT depend on a signed-in user. It MUST give the same result from `start`, a route `handle`, a command `handle` or a background task of the plugin. It MUST apply only the limits in this capability: the `PRIVATE` room exclusion and the hidden plugin room rule.

#### Scenario: Lookup during start
- **WHEN** a plugin calls `app.projects.get("p1")` inside `start` and project `p1` exists
- **THEN** the call resolves with project `p1`

#### Scenario: Project the caller is not in
- **WHEN** a route `handle` called by user A looks up project `p2`, and user A is not a member of `p2`
- **THEN** the call resolves with project `p2`

### Requirement: User result shape
A user result MUST be `{ id, email, name, avatarUpdatedAt, bot }`. `name` MUST be a string or `null`. `avatarUpdatedAt` MUST be an ISO 8601 string or `null`. `bot` MUST be `true` exactly when the user's platform role is `BOT`. A user result MUST NOT contain the password hash, platform role, availability, presence or any other field.

#### Scenario: Regular user
- **WHEN** a plugin resolves user `u1` with email `ada@example.com`, name `Ada`, no avatar and platform role `USER`
- **THEN** the result is `{ id: "u1", email: "ada@example.com", name: "Ada", avatarUpdatedAt: null, bot: false }`

#### Scenario: Persona user
- **WHEN** a plugin resolves a persona user whose platform role is `BOT`
- **THEN** the result has `bot` `true`

### Requirement: Plugin resolves users by id
`users.get(ids)` MUST take an array of 1 to 100 non-empty string ids. It MUST resolve with the user results for the ids that exist, in the order the ids were given, with each user at most once. An id that matches no user MUST be left out without rejecting the call. An empty array, more than 100 ids or a non-string id MUST reject the call.

#### Scenario: Batch with an unknown id
- **WHEN** a plugin calls `users.get(["u2", "missing", "u1", "u2"])` and `u1` and `u2` exist
- **THEN** the call resolves with the results for `u2` then `u1`

#### Scenario: Too many ids
- **WHEN** a plugin calls `users.get` with 101 ids
- **THEN** the call rejects

### Requirement: Plugin searches users
`users.search(query)` MUST take a string that, once trimmed, has 2 to 120 characters, and any other value MUST reject the call. When the trimmed query equals a user id, the result MUST hold only that user. Otherwise it MUST hold users whose name or email contains the query case-insensitively, at most 20, ordered by name with null names last, then email, then id. Persona users MUST be included.

#### Scenario: Name match
- **WHEN** a plugin searches `ada` and three users have `ada` in their name or email
- **THEN** the call resolves with those three users in name, email, id order

#### Scenario: Email match
- **WHEN** a plugin searches `@example.org`
- **THEN** the result holds the users whose email contains `@example.org`

#### Scenario: Exact id
- **WHEN** a plugin searches with the id of user `u1`
- **THEN** the result holds only `u1`

#### Scenario: Short query
- **WHEN** a plugin searches ` a `
- **THEN** the call rejects

### Requirement: Plugin reads a project
`projects.get(projectId)` MUST resolve with `{ id, name, slug, description }`, where `description` is a string or `null`, when the project exists, and with `null` when it does not. A non-string or empty `projectId` MUST reject the call.

#### Scenario: Existing project
- **WHEN** a plugin calls `projects.get("p1")` for project `Acme` with slug `acme` and no description
- **THEN** the call resolves with `{ id: "p1", name: "Acme", slug: "acme", description: null }`

#### Scenario: Missing project
- **WHEN** a plugin calls `projects.get` with an id that matches no project
- **THEN** the call resolves with `null`

### Requirement: Plugin lists project members
`projects.members(projectId, page?)` MUST resolve with a page of member results, each a user result plus the membership `role` (`ADMIN` or `MEMBER`). It MUST include every user with a membership in that project, ordered by membership creation time and then membership id. A project that does not exist MUST reject the call with `PROJECT_NOT_FOUND`.

#### Scenario: Members in join order
- **WHEN** project `p1` has admin `u1`, who created it, and member `u2`, who joined later
- **THEN** `projects.members("p1")` resolves with `u1` as `ADMIN` then `u2` as `MEMBER`

#### Scenario: Unknown project
- **WHEN** a plugin lists members of a project id that matches no project
- **THEN** the call rejects with `PROJECT_NOT_FOUND`

### Requirement: Member lists are cursor pages
`projects.members` and `rooms.participants` MUST accept an optional `{ cursor?, limit? }`. `limit` MUST be an integer from 1 to 100 and MUST default to 50. Each call MUST resolve with `{ data, nextCursor, hasMore }`. `nextCursor` MUST be an opaque string that identifies the membership or participant record of the last returned item, not its user id, and passing it back MUST return the items that follow it. An invalid `limit` or an empty cursor MUST reject the call.

#### Scenario: Two pages
- **WHEN** a project has 70 members and a plugin lists them with no page and then with the returned `nextCursor`
- **THEN** the first call holds 50 members with `hasMore` true, and the second holds the other 20 with `hasMore` false and `nextCursor` null

#### Scenario: Limit too large
- **WHEN** a plugin lists members with `limit` 101
- **THEN** the call rejects

### Requirement: Plugin reads a room
`rooms.get(roomId)` MUST resolve with `{ id, kind, name, archived, projectId, plugin }`. `name` MUST be a string or `null`. `projectId` MUST be the id of the project the room's workspace belongs to, or `null` when the room belongs to no project. `plugin` MUST be `{ id, type }` for a `PLUGIN` room and `null` for every other kind. An archived room MUST resolve with `archived` true.

#### Scenario: Chat room
- **WHEN** a plugin reads non-archived `CHAT` room `r1` named `general` in a workspace of project `p1`
- **THEN** the call resolves with `{ id: "r1", kind: "CHAT", name: "general", archived: false, projectId: "p1", plugin: null }`

#### Scenario: Group room
- **WHEN** a plugin reads an unnamed `GROUP` room `g1`
- **THEN** the call resolves with `name` `null` and `projectId` `null`

#### Scenario: Plugin room
- **WHEN** a plugin reads a visible `board` room `r5` of `board-plugin`
- **THEN** the call resolves with `kind` `PLUGIN` and `plugin` `{ id: "board-plugin", type: "board" }`

### Requirement: Lookups do not reach private rooms or hidden plugin rooms
`rooms.get` MUST resolve with `null`, and `rooms.participants` MUST reject with `ROOM_NOT_FOUND`, when no room has that id, when the room kind is `PRIVATE`, or when it is a `PLUGIN` room hidden under the `plugin-rooms` visibility rule. The result MUST NOT reveal which of these cases applies. A non-string or empty `roomId` MUST reject both calls.

#### Scenario: Private room
- **WHEN** a plugin reads `PRIVATE` room `d1`
- **THEN** `rooms.get` resolves with `null` and `rooms.participants` rejects with `ROOM_NOT_FOUND`

#### Scenario: Room of a disabled plugin
- **WHEN** a plugin reads a `PLUGIN` room whose plugin install is disabled
- **THEN** `rooms.get` resolves with `null` and `rooms.participants` rejects with `ROOM_NOT_FOUND`

#### Scenario: Unknown room
- **WHEN** a plugin reads a room id that matches no room
- **THEN** `rooms.get` resolves with `null`

### Requirement: Room participants are the people who can see the room
`rooms.participants(roomId, page?)` MUST resolve with a page of user results. For a `GROUP` room it MUST hold the participants who have not left, ordered by when they joined and then participant id. For a `CHAT`, `ANNOUNCEMENT` or `PLUGIN` room it MUST hold the members of the room's project in the `projects.members` order, without `role`. An archived room MUST NOT reject the call.

#### Scenario: Group with a departed participant
- **WHEN** group `g1` has participants `u1`, `u2` and `u3`, and `u2` has left
- **THEN** `rooms.participants("g1")` resolves with `u1` then `u3`

#### Scenario: Workspace room
- **WHEN** a plugin lists participants of `CHAT` room `r1` in project `p1`
- **THEN** the result holds the users of `projects.members("p1")` in the same order

#### Scenario: Archived room
- **WHEN** a plugin lists participants of an archived `CHAT` room
- **THEN** the call resolves with the project's members
