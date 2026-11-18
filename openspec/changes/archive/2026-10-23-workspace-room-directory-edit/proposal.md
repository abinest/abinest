# Proposal

## Why

A project admin can create workspaces and rooms, change their names from the API, and delete a room together with its messages. They cannot change the order in the directory, take a room out of use while keeping its messages, or edit the name from the panel. Members also cannot find an archived room.

## What Changes

- `Workspace` and workspace rooms carry a persistent order. A new workspace and a new room are added to the end of their own list. Existing rows are numbered in today's name order.
- In the edit mode they open for a project, the project admin sorts workspaces within the project and rooms within their own workspaces by dragging. A room does not move to another workspace.
- In the same mode, the project admin archives a workspace room and restores it from the archive view. Archiving does not delete the room and its messages. No new message is written in an archived room. A restored room returns to the end of the list.
- A button open to everyone shows archived rooms under their own workspaces. A member opens the room and reads the old messages.
- Renaming happens in a dialog opened from the row in edit mode. Saving uses today's name endpoints; the slug is regenerated, the room kind does not change.
- Private and group rooms, workspace archive and the existing hard delete are outside this change. Hard delete stays in the API.

On the data side, the delta specs write out each of the following: `Workspace.position`, `Room.position`, `Room.archivedAt`, nullability, the absence of a default, indexes, the absence of a uniqueness constraint, the migration and the backfill by name. `design.md` shows the edit mode, archive and order flow with a Mermaid diagram.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `workspace-rooms`: The directory carries order and archive fields. The admin writes the order, archives and restores a room. Name, order, archive and restore publish `directory.changed` to project members.
- `room-messages`: Chat, a thread root and a thread reply are not written to an archived workspace room.
- `panel-directory-shell`: The archive button above the directory, the edit button on the project row, ordering by dragging, archive and restore, the name dialog, and hiding the write surface in an archived room.

## Impact

- Prisma `Workspace` and `Room`, a migration and the order backfill for existing rows.
- `@abinest/contracts` the directory schema, order and archive endpoints. The existing name-update schemas stay.
- `apps/api` workspace and room writes, message creation rejection, `directory.changed` publishing.
- `apps/panel` the directory toolbar, the project row, dragging, the name dialog, `en` / `tr` texts. New dependency: `sortablejs`.
- The order of private and group rooms, the room kind and the hard delete behavior do not change.
