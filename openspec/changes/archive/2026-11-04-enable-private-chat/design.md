# Design: Enable private chat

## Context

The data model and most room behavior already support two-member `PRIVATE` rooms, participant-specific `hiddenAt`, standard room messages, unread state, room-id-keyed panel outbox entries, and realtime directory invalidation. The missing product flow is user discovery and deliberate room activation from the panel.

Creating a visible room for both users at selection time would expose meaningless empty conversations to people who did not initiate them. Deferring room creation to the first message avoids that problem but requires a separate draft route, a peer-keyed outbox, queue migration, and a new atomic first-message API. This change instead creates or reuses the room at selection time and uses the existing participant hidden state asymmetrically: the initiator sees the empty room and the untouched peer does not.

The current database has no uniqueness constraint that expresses an unordered pair of participants. Existing private-room creation can therefore race and historical duplicate rooms may already exist. The design prevents new duplicates without a schema migration by locking the two user rows in canonical order before resolving or creating a room.

## Goals

- Let a signed-in user search other registered users and see whether a private room already exists.
- Create or restore a private room when a search result is selected.
- Hide a newly created empty room from the untouched peer until they deliberately open it or a message is sent.
- Reuse the standard room route, message endpoint, and room-id-keyed outbox.
- Prevent new duplicate rooms under concurrent and opposite-direction opens.
- Order Direct rooms by latest room activity.
- Suppress private-room mention discovery in the panel without changing backend mention semantics.
- Reuse the current Prisma schema and avoid data backfills.

## Non-goals

- Merging or deleting historical duplicate private rooms.
- Adding a database uniqueness constraint, migration, or new room lifecycle field.
- Creating a `/dm/:userId` draft route or peer-keyed outbox.
- Introducing a private-only first-message endpoint.
- Removing backend support for mentions in private messages.
- Adding pagination, contact requests, blocking, presence, or organization scoping to user search.
- Automatically deleting empty private rooms.

## Decisions

### 1. One read-only endpoint combines user search and room context

`GET /rooms/private?search=<value>` replaces separate candidate and peer-lookup endpoints. The query is trimmed and validated at 2 to 120 characters. An exact user-id match takes precedence; otherwise name and email use case-insensitive containment. The caller is excluded and results are capped at 20.

Each item has this shape:

```ts
type PrivateUserSearchItem = {
  user: {
    id: string;
    email: string;
    name: string | null;
    avatarUpdatedAt: string | null;
  };
  room: Room | null;
};
```

The service first selects the bounded user set, then loads matching private rooms for those user ids in one additional query and maps them in memory. It must not execute one room query per result. Matching a room requires kind `PRIVATE`, exactly two participants, and an unordered participant-id set equal to caller plus result user. Hidden state is included in the caller-visible room mapping but is not modified.

If historical duplicates exist, search returns the room with the greatest `updatedAt`, with id descending as the deterministic tie-breaker. The endpoint does not merge or remove the other rooms.

### 2. Selection calls an idempotent room-open endpoint

`PUT /rooms/private/:userId` has no user-selection body. It validates that the target exists and differs from the caller, then starts a transaction.

Inside the transaction:

1. Sort caller id and target id lexicographically.
2. Lock both `User` rows in that order with `SELECT ... FOR UPDATE`.
3. Re-query for an exact two-participant private room.
4. Reuse the most recently updated deterministic match if one exists.
5. Otherwise create one private room and exactly two member participants.

A newly created caller participant has `hiddenAt = null`; the target participant has `hiddenAt = transaction time`. Both read cursors start at zero. Reusing a room clears only the caller's `hiddenAt`. The operation does not change the peer's hidden state, either read cursor, or messages.

Canonical user-row locking makes A→B and B→A opens serialize without a schema change. It also serializes unrelated private-room opens involving the same user for the short transaction duration; this is accepted in exchange for avoiding a migration. Historical duplicates remain untouched.

The old body-based `POST /rooms/private` contract and endpoint are removed so all panel callers use the same concurrency-safe path.

### 3. Existing hidden state represents pending peer visibility

No new pending-room or activation column is needed. A hidden target participant is still a real room participant, so authorization, standard message posting, room loading by id, and search lookup continue to work. The directory may return hidden participant entries under its existing contract; the panel continues to omit them from visible Direct rows.

If the target independently searches for and selects the initiator, search can return the hidden room and the `PUT` operation clears only the target's hidden state. Both users then see the same empty room.

### 4. Private message creation activates both participants atomically

`POST /rooms/:roomId/messages` remains the only message-create endpoint after room selection. For a private room, the existing message transaction additionally clears `hiddenAt` for both participants. The room sequence increment, sanitized message, mention index, quote validation, and hidden-state updates succeed or roll back together. Read cursors are not advanced.

Group and project-room hidden behavior does not change. Backend mention parsing, validation, indexing, notifications, and stored-message rendering also remain unchanged for private rooms.

### 5. Realtime invalidation follows committed visibility and activity

All new directory events are post-commit:

- New private room: `directory.changed` to the caller only.
- Existing hidden room restored by explicit selection: `directory.changed` to the caller.
- Already-visible room reused: no directory event is required.
- Successful private message: `directory.changed` to both participants before the existing message and unread fan-out.

Sending the directory event after every private message serves two purposes: it reveals a previously hidden room and refreshes Direct ordering after `Room.updatedAt` changes. The untouched peer receives no event for a newly created empty room. A rollback publishes no directory, message, or unread event.

Reconnect behavior remains snapshot-based. The directory and message-list APIs are authoritative if realtime delivery is missed.

### 6. Direct ordering uses room activity

The directory query orders private rooms by `Room.updatedAt DESC, Room.id DESC`. Room sequence updates already advance `updatedAt`, so a successful message moves a conversation to the top. Opening an already-existing room and editing a message do not count as room activity and do not alter the order.

Workspace and group-room ordering behavior stays unchanged.

### 7. The panel adds a Direct launcher without a draft mode

The Direct heading remains visible when its room list is empty and gains an accessible `+` control. Its popover owns a dedicated search input and state; it is not coupled to the global directory filter. Search begins at two trimmed characters and guards against stale responses with cancellation or a monotonically increasing request token.

Selecting any result always calls `PUT /rooms/private/:userId`, even when search returned a room. This centralizes caller restoration and race handling. On success the panel:

1. Updates or invalidates the directory.
2. Navigates to the standard room route using the returned room id.
3. Closes the search popover.
4. Closes the directory drawer at narrow breakpoints.
5. Shows localized success feedback.

Open failures remain retryable in the popover and use normalized localized error feedback. Once a room id exists, drafts, retries, reload recovery, and pending sends use the existing room outbox unchanged.

### 8. Private composers suppress discovery but preserve mention data

The composer receives room-kind context and disables mention suggestion activation and mention toolbar insertion for `PRIVATE`. The mention node/markdown support remains installed so existing recognized tokens can load, render, and round-trip during editing. Typing `@` in a private composer produces ordinary text and performs no member-search request.

This is intentionally a panel authoring restriction, not an API validation change. Other clients can continue to submit valid private-room mention tokens.

## End-to-end sequence

```mermaid
sequenceDiagram
    actor A as User A
    participant PanelA as Panel A
    participant API as Rooms / Messages API
    participant DB as PostgreSQL
    participant RT as Realtime publisher
    participant PanelB as Panel B

    A->>PanelA: Search for user B
    PanelA->>API: GET /rooms/private?search=B
    API->>DB: Load users and matching rooms
    DB-->>API: [{ user B, room or null }]
    API-->>PanelA: Search response (read-only)

    A->>PanelA: Select user B
    PanelA->>API: PUT /rooms/private/:userB
    API->>DB: BEGIN; lock A and B in canonical order
    alt Exact private room exists
        API->>DB: Clear only A.hiddenAt if needed
    else No exact private room
        API->>DB: Create room; A visible; B hidden
    end
    API->>DB: COMMIT
    API->>RT: directory.changed to A
    API-->>PanelA: Room
    PanelA->>PanelA: Navigate to /rooms/:roomId

    A->>PanelA: Send first message
    PanelA->>API: POST /rooms/:roomId/messages
    API->>DB: BEGIN; increment sequence; create message
    API->>DB: Clear A.hiddenAt and B.hiddenAt
    API->>DB: COMMIT
    API->>RT: directory.changed to A and B
    RT-->>PanelB: Refresh Direct; room becomes visible
    API->>RT: message.created and unread events
    API-->>PanelA: Persisted message
```

For reuse of an already-visible room, the API omits the first `directory.changed`; the diagram shows the create or restore path.

## Contracts and component boundaries

### Contracts package

- Add the validated private-user search query and response schemas.
- Add public user-with-room result types.
- Replace the old body-based private-room open contract with path-param and no-body usage.
- Reuse the existing room, API envelope, error, message, and realtime event schemas.

### API

- `RoomsController` exposes the search `GET` and open `PUT` routes before generic room-id routes where route matching requires it.
- `RoomsService` owns user search, exact-pair room lookup, deterministic duplicate choice, canonical locks, creation, and caller restoration.
- Directory loading applies private-room activity ordering.
- `MessagesService` clears private participant hidden state inside message creation.
- Post-commit orchestration publishes private directory invalidation in the defined order.

### Panel

- The API client exposes typed search and open methods.
- The directory shell owns launcher visibility and popover lifecycle.
- A focused Direct-search component owns query, stale-response protection, pending, empty, error, and selection states.
- Existing room navigation and outbox stores are reused.
- Composer/editor props carry whether mention discovery is enabled while preserving mention parsing.
- New user-visible strings are added to both English and Turkish locale files.

## Error handling

- Missing or invalid session: existing `401` behavior.
- Search validation: `422 VALIDATION_FAILED`.
- Self target: `422 VALIDATION_FAILED`.
- Missing target: `404 USER_NOT_FOUND`.
- Private participant mutation through generic membership APIs: existing `409 ROOM_KIND_INVALID`.
- Search failure: retryable state inside the popover.
- Open failure: normalized localized error, selection re-enabled, no navigation.
- Message failure: existing outbox retry behavior; hidden states remain unchanged because they share the message transaction.

## Testing strategy

- Contract schema tests cover query trimming and bounds, exact response shape, and removal of the old body contract.
- API unit/integration tests cover name/email search, exact id, caller exclusion, result limit/order, hidden-room lookup, no-write search, self/missing target errors, caller-only restoration, and deterministic historical duplicate selection.
- A real-database concurrency test issues A→B and B→A opens together and asserts one newly created room and two participants.
- Message tests assert both private hidden states clear atomically, group behavior is unchanged, failures preserve hidden state, and read cursors do not move.
- Realtime tests assert recipient selection, post-commit publication, ordering before message/unread fan-out, activity refresh, and no events after rollback.
- Panel tests cover an always-visible Direct launcher, minimum search length, pending/empty/error states, stale responses, selection deduplication, standard navigation, narrow drawer closure, existing outbox reuse, and localized feedback.
- Composer tests assert private `@` produces no popover or search request while existing mention tokens remain renderable and editable.

## Rollout and rollback

No database migration or backfill is required. Deploy contracts and API before or together with the panel so the new client endpoints exist when the launcher becomes available. The API can be rolled back with the panel because persisted rooms and participant hidden values already conform to the existing schema. Empty rooms created during the rollout remain valid private rooms.

Historical duplicate rooms are observed but not modified. Any cleanup requires a separate change that defines message, sequence, read-cursor, and hidden-state reconciliation.

## Risks and mitigations

- **User-row lock contention:** A user opening several private chats concurrently serializes briefly. Keep the transaction narrow and perform search outside it.
- **Historical duplicate ambiguity:** Choose the most recently updated room deterministically and leave cleanup to a dedicated migration.
- **Stale search responses:** Cancel obsolete requests or ignore responses whose request token is no longer current.
- **Hidden room accidentally exposed:** Keep target hidden on create, publish no target directory event, and test directory filtering plus first-message activation.
- **Direct order not refreshing:** Emit post-commit directory invalidation to both participants for every private message.
- **Existing private mention corruption:** Disable suggestion and insertion only; retain mention token parsing and serialization.

## Open questions

None.
