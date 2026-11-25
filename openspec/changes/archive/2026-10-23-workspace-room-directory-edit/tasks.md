# Tasks

## 1. Contract and schema

- [x] 1.1 Add the `ROOM_ARCHIVED` and `ROOM_NOT_ARCHIVED` codes with HTTP `409` to `@abinest/contracts`. Add `position` to the directory workspace item, `position` and `archivedAt` to the workspace room, and `archivedAt` to the room read schema. Define the order bodies as `{ workspaceIds }` and `{ roomIds }`. Verify that `pnpm --filter @abinest/contracts typecheck` passes.
- [x] 1.2 Apply the rules for `Workspace.position`, `Room.position`, `Room.archivedAt`, the indexes and the absence of unique from the `workspace-rooms` spec to Prisma. Generate the migration with `pnpm --filter @abinest/api db:create-migration -- --name workspace_room_order`. Add the by-name position backfill and then the `Workspace.position` `NOT NULL` step to the generated SQL. Verify that the `PRIVATE` and `GROUP` position stays null and that no index is added for `archivedAt`.

## 2. API

- [x] 2.1 Workspace and room creation should put the new row at the end of the sibling list. The `order` slug should be separated with the same suffix rule as `new`. The directory should return workspaces by position, active rooms before archived ones by position, and archived rooms in `archivedAt` order. Verify append, `order-2` and the directory order with a service spec.
- [x] 2.2 Add the `PUT /projects/:slug/workspaces/order` and `PUT /projects/:slug/workspaces/:workspaceSlug/rooms/order` endpoints. A valid permutation should return `204` and write a tight `0..n-1`. A missing, extra, repeated or archived id should leave `422`. A `MEMBER` should get `403`. Verify these three outcomes with a service spec.
- [x] 2.3 Add the archive and restore endpoints. Archive should not delete messages, should empty the position and tighten the remaining active order. Restore should add the room to the end. An already archived room should return `409` `ROOM_ARCHIVED`, restoring a non-archived one `409` `ROOM_NOT_ARCHIVED`, a `MEMBER` `403`. A member should be able to read the archived room and its messages. Verify with a service spec.
- [x] 2.4 On the success of workspace and room name update, order, archive and restore, publish `directory.changed` to project members. A rejected write should not publish. Verify the publish and the silent rejection with a service spec.
- [x] 2.5 `MessagesService.create` should reject chat, a thread root and a reply in an archived `CHAT` and `ANNOUNCEMENT` room with `409` `ROOM_ARCHIVED` and write no message. `GET /rooms/:roomId` should carry `archivedAt`. The field should stay null on private and group rooms. Verify the three rejections and the room read with the message service spec.

## 3. Panel

- [x] 3.1 Add the `sortablejs` dependency to the panel package. Add the archive button, edit button, name dialog, archive, restore, order confirmation and `ROOM_ARCHIVED` / `ROOM_NOT_ARCHIVED` texts to `en.ts` and `tr.ts`. Verify that the keys exist in both languages.
- [x] 3.2 `AppDirectory` should show the archive button, open to everyone, under the application name and above the scrolling tree. When off, archived rooms should stay hidden; when on, they should appear dimmed after the active rooms of their own workspaces. The button should send no request and not change the route. Verify that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 3.3 The project row should have an edit button only for `ADMIN`. The mode should, without opening the branch, sort that project's workspace and active room lists with separate `sortablejs` lists. The lists should not share a group. On drop, `PUT` should write the order, an error should return to the old order, and success should leave the mode open. Another project's edit button should close the previous one's mode. A `MEMBER` should not see the button.
- [x] 3.4 In edit mode, an `NModal` name dialog should open from the workspace and active room row. Saving should use the existing name `PATCH` endpoints, an empty name should not go out, success should close the dialog and leave the mode open. The active room row should have archive, and on the dimmed row, while the archive view is open, restore. A successful restore should put the room at the end of the list.
- [x] 3.5 `RoomView` should not print the composer in an archived chat room, or the post and reply controls in a thread room where `archivedAt` is filled. The messages and the thread list should be visible. After `directory.changed`, the tree should show the new name, order and archive state. The pressed state of the archive button and the open edit mode should stay in place.

## 4. Verification

- [x] 4.1 Verify that `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/panel typecheck` pass.
- [ ] 4.2 By hand: an admin drags the order in a project, changes it from the name dialog and archives a room. A member sees the room with the archive button, opens it, cannot write. When the admin restores it, the room returns to the end of the list. In a second project where they are a member, there is no edit button.
