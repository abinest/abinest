# Proposal

## Why

The thread and chat rooms under a workspace appear in the directory as identical rows. The kind is in the `GET /directory` response; the screen also differs once a room is opened. When looking at a row, the user cannot see which one they will open.

## What Changes

- Every `ANNOUNCEMENT` workspace room row shows a thread icon before the name. Every `CHAT` workspace room row shows a different chat icon before the name.
- The icon carries the existing thread and chat label in the active language as its accessible name. The room name, the unread badge and opening `/rooms/:roomId` stay the same.
- `PRIVATE` and `GROUP` rows stay with their section headings; they do not get these icons. Rooms are not split into kind headings.
- Persistent data does not change. The API, Prisma and `@abinest/contracts` stay the same.
- `design.md` contains the flow diagram from the directory row's kind to the icon.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `panel-directory-shell`: Workspace directory rows show the `ANNOUNCEMENT` and `CHAT` kinds with separate icons.

## Impact

- `apps/panel/src/components/layout/DirectoryTree.vue`. The labels are the existing `rooms.thread` and `rooms.chat` texts; no new copy is needed.
- `workspaceRoomSchema.kind` in `GET /directory` is used. There is no new request, schema or migration.
