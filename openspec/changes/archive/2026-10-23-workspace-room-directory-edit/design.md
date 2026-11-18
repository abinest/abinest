# Design

## Context

The directory comes with `GET /directory`. Workspace and room rows are hand-written buttons. There is no tree component and no drag library. Name update has `PATCH` endpoints and regenerates the slug. Room creation and deletion publish `directory.changed`. Name update does not publish. The room screen reads the room with `GET /rooms/:roomId` and prints `MessageStream` or `ThreadList` by kind. Message creation branches by kind after `loadVisibleRoom`.

The requirements are in `specs/workspace-rooms/spec.md`, `specs/room-messages/spec.md` and `specs/panel-directory-shell/spec.md`. The motivation is in `proposal.md`.

## Goals / Non-Goals

**Goals:**

- Write order and archive in the existing workspace service, with the membership `ADMIN` check.
- In the panel, show the archive view without a separate request, and keep edit mode on the project row.
- Keep an archived room's message screen open through today's read path while closing the write surface.

**Non-Goals:**

- Workspace archive, moving a room between workspaces, removing hard delete, order of private and group rooms.
- Moving to a Naive UI tree.

## Decisions

### Order field and archive time

`Workspace.position` is a required integer. `Room.position` is filled only on non-archived `ANNOUNCEMENT` and `CHAT` rooms. `Room.archivedAt` carries the archive. There is no separate status enum. There is no database uniqueness on position. Sibling order is rewritten as `0..n-1` in the write transaction. This removes a temporary collision during order changes and an extra unique index.

Alternative: a single `sortKey` text. Skipped. An integer is enough for append and backfill.

### Migration

`pnpm --filter @abinest/api db:create-migration -- --name workspace_room_order` generates the columns. For `Workspace.position`, which has existing rows, Prisma may generate `NOT NULL` directly. In the generated file, the column is first added as nullable, the backfill runs by the name as in the spec, and then `Workspace.position` is made `NOT NULL`. This backfill and `NOT NULL` step is the only hand-written SQL in the file. `Room.position` and `Room.archivedAt` stay nullable. The implementation does not ask for a hard reset.

### Write endpoints

Routes that must resolve before the `order` slug are added to the existing controller:

- `PUT /projects/:slug/workspaces/order`
- `PUT /projects/:slug/workspaces/:workspaceSlug/rooms/order`
- `POST /projects/:slug/workspaces/:workspaceSlug/rooms/:roomSlug/archive`
- `POST /projects/:slug/workspaces/:workspaceSlug/rooms/:roomSlug/restore`

An order write compares the sibling id set, writes the position inside a transaction, and returns `204`. Archive writes `archivedAt`, empties the position and pulls the remaining active rooms into a tight order. Restore sets the position to `max + 1`. Name update, order, archive and restore publish `directory.changed` to the project members, as room creation and deletion do.

The `create` and `createRoom` transaction puts the new row at the end of the list. Slug generation reserves `order` the same way as `new`.

### Message rejection

If the visible room is `ANNOUNCEMENT` or `CHAT` and `archivedAt` is filled, `MessagesService.create` returns `409` `ROOM_ARCHIVED` before the transaction. `archivedAt` is added to the `GET /rooms/:roomId` response. On private and group rooms the field stays null. The list and the read cursor do not change.

### Panel

The archive button sits in `AppDirectory`, under the application name and above the scrolling tree. The pressed state goes down to `DirectoryTree` as a prop. Since the directory response already carries archived rooms, the button sends no request. The tree filters rows with `archivedAt` filled when the button is off.

Edit mode is a local state holding the project id. The button is visible only on a row where `membershipRole === 'ADMIN'`. A second project closes the first one's mode. While the mode is open, that project's workspace list and the active-room list of every open workspace are each a separate `sortablejs` list. The list groups are not shared. So a room cannot fall into another workspace. `sortablejs` is used directly. `@vueuse/integrations` is not added. Dragging does not start from the row's branch, add, name, archive and restore buttons. On a touch drawer, a short delay separates scrolling from dragging.

On drop, the panel shows the order immediately, the control stays busy until the `PUT` finishes, and on error it re-reads the directory query and returns to the old order. On success a short acknowledgement appears and the mode stays open.

The name dialog becomes an `NModal`. The create form stays a popover. The dialog calls the existing `PATCH` name endpoints. Closing does not close the mode.

`RoomView` does not print the composer, thread opening and reply controls in a chat or thread room with `archivedAt` filled. The stream and the thread list stay.

```mermaid
flowchart TD
  toolbar[AppDirectory archive button]
  edit[Project row edit button]
  tree[DirectoryTree]
  dialog[Name dialog]
  api[WorkspacesService]
  messages[MessagesService.create]
  db[(position and archivedAt)]
  event[directory.changed]
  other[Other panels re-read the directory]
  room[RoomView]

  toolbar -->|local visibility| tree
  edit -->|single project id| tree
  tree -->|name| dialog
  dialog -->|PATCH name| api
  tree -->|PUT order or POST archive| api
  api --> db
  api --> event
  event --> other
  event --> tree
  room -->|GET room archivedAt| messages
  messages -->|archived write 409| db
```

## Risks / Trade-offs

- [Create-only SQL adds `NOT NULL` on an existing row] → The nullable, backfill, `NOT NULL` order in the migration plan.
- [Dragging collides with the branch and room-open click] → There is no dragging while the mode is off. While the mode is on, the buttons are in the drag filter and a workspace room does not open a route.
- [A narrow drawer is dragged while scrolling] → Touch delay. No handle is added.
- [Two admins' orders race] → The last writer wins. `directory.changed` pulls the other screen to the server order. Since position is not unique, the write does not lock.
- [The slug `order` is reserved] → The first record named `order` becomes `order-2`. The same surprise as the existing `new` rule.

## Migration Plan

1. Add the Prisma fields and indexes.
2. Generate a create-only migration, and put the backfill and the `Workspace.position` `NOT NULL` step in the same file.
3. The contract, API and panel arrive in this order. The old panel cannot ignore the new fields. After the fields are added, the panel is updated in the same release.
4. Rollback: the old panel version cannot hide the archive row and expects the order by name. So the API and panel roll back together. When the migration is reverted, the position and `archivedAt` columns are dropped. The archive information does not survive this rollback.

## Open Questions

None.
