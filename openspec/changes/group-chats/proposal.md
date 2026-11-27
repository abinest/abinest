# Proposal

## Why

The API already stores `GROUP` rooms and exposes create and participant endpoints, but the panel has no way to start a group, and the group rules do not fit how people use group chats: a name is mandatory, only the creator (`OWNER`) can manage members, and the creator can never leave. Group activity such as someone joining or leaving is invisible in the conversation. This change makes group chats a first-class part of the Direct section.

## What Changes

- The Direct section's add control offers **New group** next to the person search. A dialog collects an optional name and at least two other people, then creates the group and opens it.
- **BREAKING** `GET /directory` returns one `directRooms` list that mixes `PRIVATE` and `GROUP` rooms, ordered by latest activity. `privateRooms` and `groupRooms` are removed. The panel shows groups inside the Direct section and drops the separate Groups section.
- Group name becomes optional. A group without a stored name shows a name derived from its other participants. Any participant can set, change, or clear the name through a new `PATCH /rooms/:id`.
- **BREAKING** Group participant roles are removed. Every participant can add and remove participants and leave. When the last participant leaves, the group is deleted with its messages and attached files. `ROOM_LAST_OWNER` and `ROOM_INSUFFICIENT_ROLE` are removed, and room roster items no longer carry `role`.
- A person added to a group can read the group's earlier messages.
- Groups get system messages for creation, participant added, participant removed, participant left, and rename. They appear in the stream as centered rows, count toward unread, and create no notification. They cannot be edited, quoted, searched, or used by commands or plugins.
- The roster drawer for a group becomes a management surface: add, remove, leave, and rename.
- **BREAKING** `GET /rooms/private?search=` is replaced by a general `GET /people?search=` that returns public user fields to any signed-in user. The private-chat search and the group dialog both use it.
- Group create, participant changes, rename, deletion, and group messages refresh the affected users' directories after commit. A removed participant stops receiving that room's live events.
- **Database work** (one create-only migration, no backfill; existing messages default to `USER`):
  - `Room.name` becomes nullable.
  - `RoomParticipant.role` and the `RoomParticipantRole` enum are dropped.
  - `Message` gains `kind` (`MessageKind`: `USER`, `SYSTEM`, default `USER`), nullable `systemEvent` (`MessageSystemEvent`), and nullable `subjectUserId` referencing `User` with `onDelete: SetNull` and an index.
  - The delta specs must enumerate every one of these schema and data changes.

## Capabilities

### New Capabilities
- `room-system-messages`: system message storage, the events that create them, their unread behavior, the operations they are excluded from, and how the panel renders them.
- `people-search`: a general signed-in user search endpoint used by person pickers.

### Modified Capabilities
- `workspace-rooms`: group create with optional name, derived group name, group rename, role-free participant management, leave and last-leave deletion, history visibility for new participants, removal of the private-user search requirement, combined `directRooms` order, roster without `role`, and the schema changes on `Room` and `RoomParticipant`.
- `room-messages`: message list and read items carry `kind`, `systemEvent`, and `subject`; system messages cannot be patched.
- `realtime-room-events`: directory refresh for group lifecycle and group messages, and dropping a removed participant's room subscription.
- `panel-directory-shell`: Direct section lists groups and offers New group, the person search moves to `/people`, the roster drawer manages group participants and name, and a removed participant sees the room-not-found state.
- `global-search`: message results exclude system messages.

## Impact

- **API**: `apps/api/src/rooms` (service, controller, mapper, room access), `apps/api/src/messages` (list/read mapping, patch guard), `apps/api/src/search` (exclude system messages, null group names), new people controller, `apps/api/src/realtime` (leave room channel on removal), Prisma schema and one create-only migration.
- **Contracts**: `room.schema.ts` (directory, room, roster, create and rename inputs, removal of private-user search schemas), `message.schema.ts` (`kind`, `systemEvent`, `subject`), new people schema, `error-code.ts`.
- **Panel**: `DirectoryTree.vue`, `DirectPrivateSearch.vue`, new group dialog, `RoomRosterDrawer.vue`, `RoomHeader.vue`, message stream rows, `useRealtimeRooms.ts`, `room-mute.ts`, `mention-room-label.ts`, `rooms.api.ts`, locales.
- **Bruno**: update `create-group`, `add-participant`, `remove-participant`; add rename and people search; remove `search-private`.
- **Docs**: the rooms and groups pages in `abinest/docs` need updating for optional names, equal participants, leave, and system messages.
