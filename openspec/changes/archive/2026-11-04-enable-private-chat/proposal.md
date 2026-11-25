# Proposal

## Why

Private rooms, messages, unread state, and realtime delivery already exist, but a signed-in user cannot discover another user or start a private conversation from the panel. Creating the room when the peer is selected keeps the existing room-based message and outbox flow, while hiding the empty room from the peer until either side deliberately opens it or a message is committed.

## What Changes

- Add an authenticated private-user search at `GET /rooms/private?search=<value>` that returns matching public users together with the caller's existing private room for each result, when one exists.
- **BREAKING** Replace body-based `POST /rooms/private` with idempotent `PUT /rooms/private/:userId`, which creates or reuses the unordered caller/peer private room when the peer is selected.
- Serialize room creation for an unordered user pair by locking both user rows in canonical order and rechecking the pair before insert, preventing new concurrent duplicate rooms without a database constraint.
- Create a new room with the caller visible and the peer's participant hidden; opening an existing result clears only the caller's hidden state.
- On every committed private message, clear both participants' hidden state in the same message transaction so an incoming message reveals the conversation to the recipient.
- Emit personal directory-change events only after committed room visibility changes, while preserving the existing message-created and unread event behavior.
- Add a Direct-section launcher and search flow in the panel, open the room immediately after selection, and order private rooms by latest room activity.
- Disable mention discovery and insertion controls in private-room composers while preserving the API's existing private mention parsing, indexing, notification, and rendering behavior.
- Keep the existing room-based outbox and `/rooms/:roomId` message flow; no private draft route or peer-keyed outbox is added.
- Keep the Prisma schema unchanged. This change creates normal `Room` and `RoomParticipant` rows and updates existing `hiddenAt` values, but requires no migration, backfill, or historical duplicate-room cleanup.

## Capabilities

### New Capabilities

- _(none)_

### Modified Capabilities

- `workspace-rooms`: Define combined private-user search and room lookup, selection-time idempotent room creation, canonical pair locking, asymmetric initial visibility, recent private-room ordering, and the absence of schema or backfill work.
- `room-messages`: Make committed private messages clear both participants' hidden state atomically while preserving private mention and message behavior.
- `panel-directory-shell`: Add the Direct launcher, user search and selection flow, room navigation, and responsive drawer behavior.
- `message-composer`: Remove mention discovery and insertion from private-room composers without changing stored-token rendering or API support.
- `realtime-room-events`: Deliver directory changes for committed private-room creation and visibility restoration in the required post-commit order.

## Impact

- `@abinest/contracts`: private search query/result schemas and the path-based private-room open contract.
- `apps/api/src/rooms`: search, exact-pair lookup, canonical user-row locking, room creation/reuse, initial participant visibility, directory ordering, and tests.
- `apps/api/src/messages`: transactionally reveal private rooms on message create and emit post-commit directory events.
- `apps/panel`: Direct launcher/search UI, typed room API methods, query keys, navigation, mention-disabled private composer configuration, i18n, and component/store integration.
- `bruno/rooms`: replace the old private-open request and add private search/open examples.
- No package dependency, Prisma schema, migration, or data backfill changes.
- `design.md` is required and must include a sequence diagram covering panel search, room open/create, canonical locking, participant visibility, first message, and realtime fan-out.
