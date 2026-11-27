# Design

## Context

See proposal.md for motivation. Current state that shapes the approach:

- `RoomsService.createGroup`, `addParticipant`, and `removeParticipant` exist with `OWNER`/`MEMBER` checks. Participant writes are single statements without a transaction or a system message.
- `Message` rows take the next room sequence by incrementing `Room.lastMessageSequence` inside the create transaction. Unread is `sequence > lastReadSequence AND authorId != caller` (`room-unread.ts`).
- The directory is assembled in `RoomsService.directory` from the caller's participations and split into `privateRooms` (sorted by `updatedAt`) and `groupRooms` (unsorted).
- Workspace and room deletion already purge attached `File` rows and stored objects.
- Global search builds its message and room sections with raw trigram SQL that selects `r.name AS "roomName"`.
- Realtime uses one Socket.IO channel per room and one per user; `rooms.gateway.ts` joins and leaves room channels on subscribe and unsubscribe.

## Goals / Non-Goals

**Goals:**
- One transactional path for every group membership change that also writes its system message.
- A group display name computed per caller from live participant data, never stored.
- System messages reuse the message timeline, sequence, unread, and realtime machinery without new event types.

**Non-Goals:**
- Notifications, emails, or mentions for system messages.
- System messages for workspace or private rooms.
- Converting a private room into a group.
- Pagination of very large rosters; the roster stays one list.

## Decisions

### System messages live in `Message` with a `kind` discriminator
Alternatives: a separate `RoomEvent` table merged into the stream, or text-only messages authored by a bot user.
A separate table would need its own sequence, cursor pagination merge, unread counting, and realtime event. Text-only messages would freeze names and language. A `kind` + `systemEvent` + `subjectUserId` row gets ordering, unread, `message.created`, and history for free, while the panel renders a localized sentence from ids. The cost is that every message consumer must ignore `SYSTEM` where it matters: quote validation, patch, search, mention candidates. Those are listed in the `room-system-messages` spec and each gets a test.

`subjectUserId` is a real foreign key with `onDelete: SetNull` rather than an id in JSON, so a deleted user leaves a readable "former member" row instead of a dangling id. The author keeps the existing `onDelete: Cascade`, so deleting an actor removes their system messages along with their other messages, which matches current behaviour.

`GROUP_RENAMED` keeps the new name in `body` because it is the only event with a payload. The body is never sent through the markdown, mention, command, or plugin pipelines because system messages are written by the rooms service, not the message create endpoint.

### One transactional membership path with a room-row lock
Every group write (create, add, remove, leave, rename) runs in one interactive Prisma transaction that first updates the `Room` row (`updatedAt`, and `lastMessageSequence` when a message follows). That update takes Postgres's row lock through the client API, so concurrent writes to the same group are serialized without `$queryRaw ... FOR UPDATE`.

```
 leave(caller, room)
   tx begin
     UPDATE room SET updatedAt = now()            <- row lock, serializes per room
     DELETE participant(caller)
     remaining = COUNT participants(room)
     if remaining == 0:
         collect File ids of room messages
         DELETE room                              <- cascades messages, participants
         tx commit
         purge stored objects for collected files (after commit)
         emit directory.changed -> [caller]
     else:
         seq = ++room.lastMessageSequence
         INSERT message(kind=SYSTEM, PARTICIPANT_LEFT, author=caller, seq)
         tx commit
         socketsLeave(user:caller -> room channel)
         emit directory.changed -> [remaining participants, caller]
         emit message.created + unread (existing fan-out)
```

Add follows the same shape: lock, insert the participant with `lastReadSequence = room.lastMessageSequence` (read under the lock), increment, insert `PARTICIPANT_ADDED`. Reading the sequence under the lock is what guarantees the new participant's unread is exactly 1.

Alternative considered: a unique partial index or a counter column to stop the last two leaves racing. The row lock already serializes them, and adds no schema.

### Display name is derived in the API mapper, per caller
Alternatives: store a generated name at create, or compute only in the panel.
A stored name goes stale when participants change and cannot be told apart from a user-chosen one. Panel-only computation would leave global search results, which carry only a room name, without a name. The mapper already has the roster when it builds a room or directory item, so it computes `name` there. `customName` exposes the stored value so the rename field can be prefilled and cleared. Search computes the same fallback for its room context by loading the participants of the unnamed groups in the page (one extra query per page, not per row).

The derived format (`A, B, C +N`) uses labels, not locale strings, so the API can build it without knowing the viewer's locale.

### Directory returns one `directRooms` union
`directRooms` is a Zod discriminated union on `kind` over the existing private and group item schemas. The API already sorts private rooms by `updatedAt`. Sorting the merged list in the same place keeps ordering server-owned, and panel helpers (`room-mute.ts`, `useRealtimeRooms.ts`, `mention-room-label.ts`) patch one array instead of two. The cost is a breaking contract change for the panel, which ships in the same release.

### Group messages emit `directory.changed` like private messages
The `directRooms` order follows `Room.updatedAt`, which every message bumps. Private messages already emit `directory.changed` to both participants for this reason. Group messages do the same for all participants. For a large group this is one small event per participant per message; the panel handles it by invalidating the directory query, and TanStack Query collapses invalidations that arrive while a refetch is in flight.

### Removed users leave the room channel server-side
`RealtimePublisher` gains a call that runs `socketsLeave(roomChannel)` on the removed user's personal channel after commit. Relying on the client to unsubscribe would let a modified client keep receiving events, because fan-out to a room channel does not re-check access.

### People search is its own module
`/users` is admin-only and owns account management. A small `people` module with one `GET /people` route keeps the public lookup separate from admin endpoints. Its query is the current `searchPrivateUsers` user query without the private-room lookup.

### Panel structure
- `DirectPrivateSearch.vue` becomes the Direct add surface: people search plus a New group action that opens `NewGroupDialog.vue`.
- A shared `PeoplePicker.vue` (search, debounce-free stale-response guard, chips) is used by the dialog and the roster add control.
- `RoomRosterDrawer.vue` gains add, remove, leave, and rename for `GROUP`.
- The `directory.changed` handler also invalidates the active room's detail query, so a removed participant's room read returns `ROOM_NOT_FOUND` and the existing not-found state renders.
- The message stream renders `SystemMessageRow.vue` for `kind === "SYSTEM"`, with locale keys per `systemEvent`.
- The dialog placeholder applies the same derivation as the API to the selected people, so the name the user sees before creating matches the one they get.

## Risks / Trade-offs

- [Dropping `RoomParticipant.role` is destructive] → No behaviour depends on it after this change; the create-only migration drops it and existing group creators simply become equal participants.
- [A message consumer misses the `SYSTEM` filter] → Each exclusion is a spec scenario with an API test; search SQL adds `m.kind = 'USER'` next to the existing visibility filter.
- [Directory event volume in large, busy groups] → Same pattern as private rooms; in-flight refetches are shared. Revisit with an order-only event if it shows up in practice.
- [Concurrent add of the same user] → The `(roomId, userId)` unique constraint still rejects the second insert with `ROOM_PARTICIPANT_EXISTS`, and the lock makes the second request see the first's row.
- [Deleting the last participant's group purges files outside the transaction] → Same approach as workspace deletion: rows go in the transaction, stored objects are removed after commit, and a failed object delete is logged.

## Migration Plan

1. Change `schema.prisma`: nullable `Room.name`; drop `RoomParticipant.role` and `RoomParticipantRole`; add `MessageKind`, `MessageSystemEvent`, `Message.kind`, `Message.systemEvent`, `Message.subjectUserId` with relation and index.
2. Generate one migration with `pnpm --filter @abinest/api db:create-migration -- --name group_chats`. No hand edits and no backfill; existing messages get `USER` from the default.
3. Ship API, contracts, and panel together: the directory, roster, room, and message contracts change shape.
4. Rollback means reverting the release and restoring from backup; the dropped `role` column cannot be rebuilt from data.
5. Update Bruno requests and list the `abinest/docs` pages that need changes in the PR description.
