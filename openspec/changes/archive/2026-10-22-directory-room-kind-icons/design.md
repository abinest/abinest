# Design

## Context

`DirectoryTree.vue` prints a workspace room row with `room.name` and `NBadge`. The `workspace.rooms` item comes through `workspaceRoomSchema`; the `kind` field carries `ANNOUNCEMENT` or `CHAT`. The same file prints private and group rooms in separate loops, with a section heading. In the panel, the labels of these kinds are `rooms.thread` and `rooms.chat`. Icons are taken from `@lucide/vue` with the `*Icon` name. See proposal.md and `specs/panel-directory-shell/spec.md`.

## Goals / Non-Goals

**Goals:**

- The workspace room row picks one of two separate icons from the `kind` value.
- The icon's accessible name comes from the existing locale label.

**Non-Goals:**

- Splitting the room rows into kind headings.
- Adding a kind icon to private and group rows.
- A new locale key, request, contract or persistent data.

## Decisions

### Kind icon on the row

Only the workspace room loop changes. A `CHAT` row uses `HashIcon`, an `ANNOUNCEMENT` row uses `MessagesSquareIcon`. Both are 16 px and take the button's color with `currentColor`. The icon stays `aria-hidden`. Right next to it, a visually hidden `span` carries the `rooms.chat` or `rooms.thread` text in the active language, so the button's accessible name reads the kind label and the room name together. The visible name and the unread badge stay in the same `NFlex` row. Selection still opens `/rooms/:roomId` with `openRoom`.

```mermaid
flowchart TD
  query["useDirectoryQuery"] --> tree["DirectoryTree"]
  tree --> rooms["workspace.rooms"]
  rooms --> kind{"room.kind"}
  kind -->|ANNOUNCEMENT| thread["MessagesSquareIcon aria-hidden + hidden rooms.thread"]
  kind -->|CHAT| chat["HashIcon aria-hidden + hidden rooms.chat"]
  thread --> row["visible room.name and NBadge"]
  chat --> row
  row --> open["openRoom /rooms/:roomId"]
  tree --> other["privateRooms and groupRooms"]
  other --> plain["existing label, no kind icon"]
```

Alternative: a megaphone icon for `ANNOUNCEMENT`. The panel calls this room a thread; a megaphone would conflict with the label in the create form. Alternative: a tooltip on the icon. The accessible name is already in the button text; a second layer would crowd the row.

### Hidden label

The hiding is a local class inside `DirectoryTree.vue`: the element is clipped out of the flow while the screen reader text stays. There is no new component.

Alternative: an `aria-label` on the icon. When the button combines both the icon label and the visible name, there is a risk of double reading. Making the text node the single source avoids it.

## Risks / Trade-offs

- [The name gets shorter in a narrow column] The icon takes 16 px. No kind heading is added; the badge stays on the right.
- [The two shapes may not be familiar at first glance] The accessible name uses the words Chat and Thread from the create form. No separate dictionary is added.

## Migration Plan

No data is moved. The panel build updates the row. Rollback is returning to the previous panel build.
