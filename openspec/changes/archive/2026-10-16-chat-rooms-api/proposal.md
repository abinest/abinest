# Proposal

## Why

The panel is going to become a chat shell; the left directory will show the project, workspace and room tree, plus 1-1 and group chats outside any project. Today there is `Project` and `Membership`, but no workspace, room or message. If the HTTP API and schema are not locked before the UI, the directory shape will break in the panel again.

## What Changes

- `Workspace`, `Room`, `RoomParticipant` and `Message` are added to Prisma. The `Room.kind` set is `ANNOUNCEMENT`, `CHAT`, `PRIVATE`, `GROUP`. There is no `directKey`.
- An endpoint is added that returns, in one directory response, the workspaces and rooms of the projects the caller belongs to, plus the caller's private and group rooms.
- A project membership admin creates, names and deletes workspaces and (announcement / chat) rooms in that project. A member reads this tree and posts messages. Workspaces and rooms do not keep a member table.
- A signed-in user opens a 1-1 room with another user or gets the existing one (`Room` + two `RoomParticipant` rows). A group room is opened with at least three participants.
- A single `Message` table carries announcement roots, announcement replies and plain chat lines. Message editing, deletion, attachments, search and WebSocket are outside this change.
- The panel, shell, i18n and the existing project / time / member screens do not change.

## Capabilities

### New Capabilities

- `workspace-rooms`: the workspace and room tree under a project, the directory endpoint, visibility (project membership or `RoomParticipant`), 1-1 find-or-create, group participants, read / hide.
- `room-messages`: writing and cursor-paged reading by room kind (announcement root + reply, and the flat stream for chat / 1-1 / group).

### Modified Capabilities

- _(none)_ `project-membership`, `project-join-link` and `weekly-time-entry` stay the same. Creating a project does not create a workspace.

## Impact

- `@abinest/contracts`: workspace, room, participant, message and directory schemas; new `ErrorCode` values.
- `apps/api`: Prisma models and create-only migration; `workspaces`, `rooms`, `messages` modules; unit tests; requests for the directory, workspace, room and message under `bruno/`.
- `apps/panel` is not touched in this change. Person search (the DM target) is not in this slice; opening a 1-1 room requires a `userId`.
