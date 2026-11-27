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
- A group display name computed per caller from live participant data; it is stored only as the frozen `nameAtLeave` of a departed participant.
- System messages reuse the message timeline, sequence, unread, and realtime machinery without new event types.
- A departed participant's access fails closed: a code path that does not opt in treats them as outside the group.

**Non-Goals:**
- Notifications, emails, or mentions for system messages.
- System messages for workspace or private rooms.
- Converting a private room into a group.
- Pagination of very large rosters; the roster stays one list.
- Message version history. A former participant sees the current content of earlier messages and plugin cards on reload.
- Deleting groups, removing a left group from one's list, or hiding the gap from a re-added participant.
- Archiving active groups.

## Decisions

### System messages live in `Message` with a `kind` discriminator
Alternatives: a separate `RoomEvent` table merged into the stream, or text-only messages authored by a bot user.
A separate table would need its own sequence, cursor pagination merge, unread counting, and realtime event. Text-only messages would freeze names and language. A `kind` + `systemEvent` + `subjectUserId` row gets ordering, unread, `message.created`, and history for free, while the panel renders a localized sentence from ids. The cost is that every message consumer must ignore `SYSTEM` where it matters: quote validation, patch, search, mention candidates. Those are listed in the `room-system-messages` spec and each gets a test.

`subjectUserId` is a real foreign key with `onDelete: SetNull` rather than an id in JSON, so a deleted user leaves a readable "former member" row instead of a dangling id. The author keeps the existing `onDelete: Cascade`, so deleting an actor removes their system messages along with their other messages, which matches current behaviour.

`GROUP_RENAMED` keeps the new name in `body` because it is the only event with a payload. The body is never sent through the markdown, mention, command, or plugin pipelines because system messages are written by the rooms service, not the message create endpoint.

### One transactional membership path with a room-row lock
Every group write (create, add, remove, leave, rename) runs in one interactive Prisma transaction that first updates the `Room` row (`updatedAt`, and `lastMessageSequence` when a message follows). That update takes Postgres's row lock through the client API, so concurrent writes to the same group are serialized without `$queryRaw ... FOR UPDATE`.

```
 leave or remove(actor, target)
   tx begin
     UPDATE room SET updatedAt = now()            <- row lock, serializes per room
     require actor active, target active
     name = display name target sees right now
     seq = ++room.lastMessageSequence
     INSERT message(kind=SYSTEM, LEFT | REMOVED, author=actor, seq)
     UPDATE participant(target)
        SET leftAt=now(), leftSequence=seq, lastReadSequence=seq,
            nameAtLeave=name, hiddenAt=null
   tx commit
   socketsLeave(user:target -> room channel)      <- before fan-out
   emit directory.changed -> [active participants, target]
   emit message.created + unread -> active only
```

The target is removed from the channel before the fan-out, so their client does not receive the departure message live. It reloads messages when it sees `leftAt` change.

Add follows the same shape: lock, read `lastMessageSequence`, then either insert a row or revive a departed one (clear `leftAt`, `leftSequence`, `nameAtLeave`, `hiddenAt`, `mutedAt`) with that value as `lastReadSequence`, and insert `PARTICIPANT_ADDED`. Reading the sequence under the lock is what guarantees the added participant's unread is exactly 1.

Nothing deletes a group, so the last two concurrent leaves need no special case beyond the lock, which gives them distinct cutoffs.

### A departure marks the row instead of deleting it
`RoomParticipant` gains `leftAt`, `leftSequence`, and `nameAtLeave`. Alternatives: a separate history table (duplicates the unique `(roomId, userId)` relationship and every join), or membership periods (needed only to hide the gap from a re-added person, which is not wanted).

The cutoff is a sequence, not a timestamp: sequences are strictly ordered per room and assigned under the same lock as the departure. `leftAt` orders the former participant's directory entry.

`nameAtLeave` exists because an unnamed group's name is derived from current participants and a stored name can be changed. Without it, either would reveal later activity. It cannot be rebuilt from history: `GROUP_CREATED` records neither the initial members nor the initial name. The slug follows the name, so frozen payloads return base `group`.

### Two access loaders, closed by default
Today `loadVisibleRoom` answers one question and has many callers. It keeps its signature and now rejects a departed participant. A second loader, used only by read paths (room read, message list and read, replies, attachment content, `GET` plugin embed routes, mark read, hide, mute), also admits a departed participant and returns their `leftSequence`. A caller that was not updated therefore denies access instead of leaking.

Write endpoints translate the departed case into `ROOM_LEFT`; mention and command search, room-scoped plugin routes, and socket subscription keep answering not-found.

Queries that read `RoomParticipant` directly must add `leftAt: null` where they mean active: directory events, unread recipients, roster, derived name, mention validation and candidates, and `@everyone` notification expansion. The search SQL adds `m.sequence <= rp."leftSequence"` for departed rows.

### Departed participants load retained cards through `GET` embed routes
A message carries only the card token; the card then fetches its data from an `embed` route. Closing every plugin route to departed participants therefore leaves the cards in their history empty. The host admits them on `embed` routes under the rule already used for archived rooms: `GET` passes, other methods are rejected.

The embed belonging to the group is not enough: someone holding the id of a card posted later could read it. The host requires a message with sequence at most `leftSequence` whose body references the card, using the same token rule that decides which embeds a message exposes. The order is retained check first, then method, so a write against a later card answers not-found and does not confirm the card exists. `room` routes name no message, so no cutoff can be applied and they stay closed.

The host trusts a plugin's `GET` handler not to write, as it already does for archived rooms.

Alternatives: pass the departure to the plugin so it can filter (changes the SDK and every plugin, and an unaware plugin still returns everything), or do not load cards at all (no leak, but history loses its cards).

### Archive reuses `hiddenAt`, filtered by the API
`hiddenAt` is already per participant with an endpoint. It has a second meaning for private rooms: a room opened by one side stays hidden from the other until a message or their own open. So the directory omits hidden direct rooms by default, `includeHidden=true` adds groups only, and a hidden private room never reaches the client. Alternative: a separate `archivedAt` participant column, rejected as a duplicate of an existing field.

Only departed participants may hide a group. This keeps an archived group read-only and avoids messages accumulating in a group the user cannot see.

The panel therefore holds two directory variants. Cache patches for unread, read, and mute apply to both.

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
- The `directory.changed` handler also invalidates the active room's detail query. When `leftAt` changes, the room view reloads messages, toggles read-only, and unsubscribes or resubscribes.
- Direct rows of left groups carry the archive or restore action; no text marks them as left.
- Spotlight no longer calls the hidden endpoint. The mention list asks for the directory with `includeHidden=true`.
- The message stream renders `SystemMessageRow.vue` for `kind === "SYSTEM"`, with locale keys per `systemEvent`.
- The dialog placeholder applies the same derivation as the API to the selected people, so the name the user sees before creating matches the one they get.

## Risks / Trade-offs

- [Dropping `RoomParticipant.role` is destructive] → No behaviour depends on it after this change; the create-only migration drops it and existing group creators simply become equal participants.
- [A message consumer misses the `SYSTEM` filter] → Each exclusion is a spec scenario with an API test; search SQL adds `m.kind = 'USER'` next to the existing visibility filter.
- [Directory event volume in large, busy groups] → Same pattern as private rooms; in-flight refetches are shared. Revisit with an order-only event if it shows up in practice.
- [Concurrent add of the same user] → The `(roomId, userId)` unique constraint still rejects the second insert with `ROOM_PARTICIPANT_EXISTS`, and the lock makes the second request see the first's row.
- [A query forgets `leftAt: null` and leaks activity to a departed participant] → Loaders fail closed; every direct participant query is covered by a spec rule with a test, `@everyone` notification expansion included.
- [Groups, messages, and files are retained indefinitely, including groups with no active participant] → Accepted product decision. Nobody can be added to such a group, so it stays read-only.
- [Earlier messages edited later, and plugin cards, show current content to a departed participant] → Accepted; no live events are sent.
- [A retained card exposes later activity, for example a voter list naming someone added after the departure] → Accepted. The data lives in the plugin and the host does not filter it.
- [A departed participant still sees a card's write controls] → The host rejects the call with `ROOM_LEFT` and the plugin shows its own error. A read-only hint to renderers would change the panel SDK and is out of scope.

## Migration Plan

1. Change `schema.prisma`: nullable `Room.name`; drop `RoomParticipant.role` and `RoomParticipantRole`; add `MessageKind`, `MessageSystemEvent`, `Message.kind`, `Message.systemEvent`, `Message.subjectUserId` with relation and index.
2. Generate one migration with `pnpm --filter @abinest/api db:create-migration -- --name group_chats`. No hand edits and no backfill; existing messages get `USER` from the default.
3. Add nullable `RoomParticipant.leftAt`, `leftSequence`, and `nameAtLeave`, and generate a second migration with the create-only script (`--name group_departures`). The first migration is already applied locally and is not edited. No backfill: existing rows are active.
4. Ship API, contracts, and panel together: the directory, roster, room, and message contracts change shape.
5. Rollback means reverting the release and restoring from backup; the dropped `role` column cannot be rebuilt from data.
6. Update Bruno requests and list the `abinest/docs` pages that need changes in the PR description.
