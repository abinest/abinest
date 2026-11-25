# Tasks

## 1. Contracts and dependencies

- [x] 1.1 Add NestJS Socket.IO, Socket.IO Redis adapter, and panel Socket.IO client dependencies with pnpm; verify the workspace lockfile resolves without peer dependency errors.
- [x] 1.2 Extend shared message, room, directory, mark-read, subscription acknowledgement, and realtime event Zod schemas with sequence, activity, and unread/read fields (no access-revocation events); verify `pnpm typecheck` accepts all exported inferred types.
- [x] 1.3 Update Bruno's room mark-read request for optional `throughSequence` while preserving the body-less call; verify the collection matches the shared request schema.

## 2. Persistence and migration

- [x] 2.1 Implement the delta-spec database requirements: `Room.lastMessageSequence`, required `Message.sequence` / `Message.lastActivityAt` with `(roomId, sequence)` unique and listed indexes, `RoomParticipant.lastReadSequence` default `0`, and remove any `RoomReadState`, `RealtimeOutbox`, or `RealtimeOutboxKind`; regenerate the Prisma client and verify schema validation succeeds.
- [ ] 2.2 Generate the create-only migration for those schema requirements via `pnpm --filter @abinest/api db:create-migration -- --name realtime_room_state`; verify the generated migration matches the Prisma diff and is neither applied nor hand-edited.
- [ ] 2.3 Apply the schema locally via DB hard reset as required by the delta specs (no message or unread backfill); verify no backfill service or historical data migration is introduced.

## 3. Participant cursor and unread domain services

- [x] 3.1 On project join and workspace-room create, ensure every project member has a workspace-room `RoomParticipant` row used only for `lastReadSequence` per the workspace-rooms delta; verify membership and room-create tests create the rows and workspace hide still returns `ROOM_KIND_INVALID`.
- [x] 3.2 Initialize private/group participant `lastReadSequence` at the room's current sequence on create/add; verify new participants start with unread count zero for existing history.
- [x] 3.3 Implement batched unread aggregation for all visible directory rooms from `RoomParticipant.lastReadSequence`, excluding the caller's own messages and including announcement replies; verify directory service tests cover workspace, private, group, root, and reply counts without per-room queries.
- [x] 3.4 Extend mark-read to all visible room kinds with optional `throughSequence`, monotonic `lastReadSequence` upsert, future-sequence rejection, and direct-room `lastReadAt` compatibility; verify service/controller tests cover stale, future, body-less, unauthorized, and multi-user cases.

## 4. Message ordering and commit-then-emit

- [x] 4.1 Refactor every chat, announcement root, and reply create into a short transaction that allocates one room-local sequence; after a successful commit, emit realtime events and on rollback/exception emit nothing; verify concurrent service tests produce distinct increasing sequences and failed creates emit no events.
- [x] 4.2 Update announcement reply creation to advance only its root's `lastActivityAt`, and update root listing/pagination to default to stable activity order; verify an old replied thread moves above a less-active newer root.
- [x] 4.3 Return sequence and activity fields from message mappers and preserve deterministic pagination tie-breakers; verify message and reply API tests parse the updated shared contracts.

## 5. Realtime API

- [x] 5.1 Add a shared access-token validator suitable for HTTP and socket handshakes without weakening the existing JWT strategy; verify missing, forged, and expired socket tokens are rejected.
- [x] 5.2 Add the `/rooms` gateway that joins only the derived `user:{id}` channel and authorizes every `room.subscribe` against current room visibility; verify forged user/channel identifiers and invisible room subscriptions disclose no events.
- [x] 5.3 Publish `message.created` only to authorized active room subscribers and publish absolute `room.unread.updated` / `room.read.updated` values to personal channels; verify sender exclusion, duplicate message ids, and multiple sockets for one user.
- [x] 5.4 Disconnect sockets at access-token expiry and support clean unsubscribe/disconnect behavior; verify a refreshed token can reconnect and must pass room visibility again.
- [x] 5.5 Add optional Redis Socket.IO adapter wiring with fail-fast `REALTIME_REDIS_ENABLED`/`REDIS_URL` validation while retaining single-instance local operation; verify API bootstrap tests cover both configurations.

## 6. Panel realtime state

- [x] 6.1 Add runtime `WS_BASE_URL` handling and an app-scope socket composable tied to auth login, refresh, expiry, and logout; verify it connects only with a valid access token and does not create duplicate sockets.
- [x] 6.2 Validate every inbound event with shared Zod schemas and reconcile `message.created` into TanStack infinite caches by stable id; verify HTTP-create/event races leave one message.
- [x] 6.3 Subscribe only the active room, reauthorize it after reconnect, refetch the directory, and invalidate active message data after reconnect; verify a message missed while offline is recovered from HTTP state.
- [x] 6.4 Apply absolute unread/read events to the directory cache; verify another tab's mark-read clears the badge without a full directory refetch.
- [x] 6.5 Mark the highest rendered sequence read only for a successful active-room view while the document is visible, using a debounced request; verify hidden tabs and inactive routes retain unread state.

## 7. Directory and thread UI

- [x] 7.1 Render localized unread badges for workspace, private, and group room rows, including a bounded display such as `99+`; verify zero hides the badge and live absolute counts update without refetch.
- [x] 7.2 Update thread cache/render ordering by `lastActivityAt`, insert live roots and replies idempotently, and include replies in room unread behavior; verify replying to an old thread moves it to the top and shows the reply once.

## 8. Proxy, deployment, and verification

- [x] 8.1 Proxy `/socket.io` upgrade traffic in Vite and nginx, expose panel/API realtime environment examples, and document Redis as mandatory before scaling API replicas above one; verify local and container proxy configurations preserve WebSocket upgrades.
- [ ] 8.2 Add API integration tests for authenticated subscribe, committed message delivery, personal unread/read sync, and reconnect reconciliation; verify the relevant Turbo test task passes.
- [ ] 8.3 Add panel tests for cache deduplication, badge updates, visibility-aware mark-read, thread reordering, and reconnect; verify the relevant Turbo test task passes.
- [ ] 8.4 Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`, then run `openspec validate realtime-room-messaging --strict`; fix all regressions before marking the change complete.
