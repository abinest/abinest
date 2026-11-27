# Proposal

## Why

The API already stores `GROUP` rooms and exposes create and participant endpoints, but the panel has no way to start a group, and the group rules do not fit how people use group chats: a name is mandatory, only the creator (`OWNER`) can manage members, and the creator can never leave. Group activity such as someone joining or leaving is invisible in the conversation. This change makes group chats a first-class part of the Direct section, and keeps a group's history with the people who were in it.

## What Changes

- The Direct section's add control offers **New group** next to the person search. A dialog collects an optional name and at least two other people, then creates the group and opens it.
- **BREAKING** `GET /directory` returns one `directRooms` list that mixes `PRIVATE` and `GROUP` rooms, ordered by latest activity. `privateRooms` and `groupRooms` are removed. The panel shows groups inside the Direct section and drops the separate Groups section.
- **BREAKING** `GET /directory` omits hidden direct rooms. `includeHidden=true` adds hidden groups only; a hidden private room is never returned.
- Group name becomes optional. A group without a stored name shows a name derived from its other participants. Any participant can set, change, or clear the name through a new `PATCH /rooms/:id`.
- **BREAKING** Group participant roles are removed. Every participant can add and remove participants and leave. `ROOM_LAST_OWNER` and `ROOM_INSUFFICIENT_ROLE` are removed, and room roster items no longer carry `role`.
- A person added to a group can read the group's earlier messages.
- A person who leaves or is removed keeps the group as read-only history up to that moment. They receive no later messages, live events, unread counts, or mention notifications, and they do not see later participants or names. Writes return `409` `ROOM_LEFT`. Adding them again restores full access, including the messages in between.
- A former member can still load the plugin cards in their history: `GET` embed routes work for cards referenced before they left, with the plugin's current data. Other methods return `409` `ROOM_LEFT`, and room-scoped plugin routes stay closed.
- A group is never deleted by leaving, even when no participant remains.
- A former member can archive and restore the group but cannot remove it from their list. An active member cannot hide a group (`409` `ROOM_NOT_LEFT`). Archived groups appear in the Direct section while the existing show-archived control is on, and their header shows the archived tag. Spotlight no longer unhides groups.
- Groups get system messages for creation, participant added, participant removed, participant left, and rename. They appear in the stream as centered rows, count toward unread, and create no notification. They cannot be edited, quoted, searched, or used by commands or plugins.
- The roster drawer for a group becomes a management surface: add, remove, leave, and rename.
- **BREAKING** `GET /rooms/private?search=` is replaced by a general `GET /people?search=` that returns public user fields to any signed-in user. The private-chat search and the group dialog both use it.
- Group create, participant changes, rename, and group messages refresh the affected users' directories after commit. A removed participant stops receiving that room's live events.
- **Database work** (two create-only migrations, no backfill):
  - `Room.name` becomes nullable.
  - `RoomParticipant.role` and the `RoomParticipantRole` enum are dropped.
  - `Message` gains `kind` (`MessageKind`: `USER`, `SYSTEM`, default `USER`), nullable `systemEvent` (`MessageSystemEvent`), and nullable `subjectUserId` referencing `User` with `onDelete: SetNull` and an index. Existing messages default to `USER`.
  - A second migration adds nullable `RoomParticipant.leftAt`, `leftSequence`, and `nameAtLeave`.
  - The delta specs must enumerate every one of these schema and data changes.

## Capabilities

### New Capabilities
- `room-system-messages`: system message storage, the events that create them, their unread behavior, the operations they are excluded from, and how the panel renders them.
- `people-search`: a general signed-in user search endpoint used by person pickers.
- `group-membership-history`: what a person keeps after leaving a group: read-only history with a cutoff, rejected writes, rejoining, archiving, and the participant columns behind them.

### Modified Capabilities
- `workspace-rooms`: group create with optional name, derived group name, group rename, role-free participant management, leaving without deleting, history visibility for new participants, removal of the private-user search requirement, combined `directRooms` order, `includeHidden`, the hide rule for groups, roster without `role`, and the schema changes on `Room` and `RoomParticipant`.
- `room-messages`: message list and read items carry `kind`, `systemEvent`, and `subject`; system messages cannot be patched; only active participants post or edit in a group.
- `realtime-room-events`: directory refresh for group lifecycle and group messages, dropping a removed participant's room subscription, and subscription limited to active participants.
- `panel-directory-shell`: Direct section lists groups and offers New group, the person search moves to `/people`, the roster drawer manages group participants and name, a former member sees the group read-only and can archive it, and Spotlight stops unhiding groups.
- `global-search`: message results exclude system messages, and former members search only their retained history.
- `plugins`: room and embed route authorization for former group participants.

## Impact

- **API**: `apps/api/src/rooms` (service, controller, mapper, room access, unread), `apps/api/src/messages` (list/read mapping, cutoff, patch guard, mentions, attachments), `apps/api/src/search`, new people controller, `apps/api/src/realtime`, plugin room access, Prisma schema and two create-only migrations.
- **Contracts**: `room.schema.ts` (directory, directory query, room, roster, `leftAt`, create and rename inputs, removal of private-user search schemas), `message.schema.ts` (`kind`, `systemEvent`, `subject`), new people schema, group display name helper, `error-code.ts`.
- **Panel**: `DirectoryTree.vue`, `DirectPrivateSearch.vue`, new group dialog, `RoomRosterDrawer.vue`, `RoomHeader.vue`, `RoomView.vue`, `ShellSpotlightSearch.vue`, message stream rows, the directory query and realtime cache helpers, `mention-room-label.ts`, `rooms.api.ts`, locales.
- **Data retention**: group messages and attached files are no longer removed when members leave.
- **Bruno**: update `create-group`, `add-participant`, `remove-participant`, the directory and hide requests; add rename and people search; remove `search-private`.
- **Docs**: the rooms and groups pages in `abinest/docs` need updating for optional names, equal participants, leaving with retained history, archiving, and system messages.
