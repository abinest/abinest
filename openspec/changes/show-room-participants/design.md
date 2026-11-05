# Design: show-room-participants

## Context

See proposal.md for motivation. `GET /rooms/:id` already returns `participants` for `PRIVATE` and `GROUP` via `RoomParticipant` (`userId`, `email`, `name`, `role`) and forces `[]` for workspace rooms in `toVisibleRoom` / `toRoom`. Directory items for `ANNOUNCEMENT` / `CHAT` still omit a participant list. Announcement visibility is project `Membership`; `RoomParticipant` on those rooms is a read cursor only and is not deleted when a membership is removed. `GET /projects/:slug/members` requires project `ADMIN`. The panel `RoomHeader` stacks up to three group faces and a count but is not interactive; announcement headers have no people control. `AppLayout` already uses a left `NDrawer` for the directory below 1024px. `RoomView` remounts per `roomId`. Presence is a client watch of visible ids (`PresenceIndicator`), not an HTTP field.

## Goals / Non-Goals

**Goals:**

- One room GET snapshot feeds both the header count/faces and a read-only right drawer.
- Announcement roster is current project membership; group roster stays `RoomParticipant`.
- Drawer is an overlay (`NDrawer` placement right) owned by the room screen, not a third layout sider.

**Non-Goals:**

- Filling `CHAT` `participants` or showing a drawer there.
- Panel wiring for add / remove / leave.
- New realtime roster events.
- Opening `GET /projects/:slug/members` to non-admins.
- Deleting leftover workspace cursor rows on member remove (unchanged lifecycle).

## Decisions

### Implementation overview

```mermaid
sequenceDiagram
  participant View as RoomView
  participant Header as RoomHeader
  participant Drawer as Roster NDrawer
  participant Api as GET /rooms/:id
  participant Db as PostgreSQL

  View->>Api: roomsApi.get(roomId)
  alt GROUP or PRIVATE
    Api->>Db: RoomParticipant plus user
  else ANNOUNCEMENT
    Api->>Db: Membership on workspace.projectId plus user
  else CHAT
    Api-->>View: participants empty
  end
  Api-->>View: Room with ordered participants
  View->>Header: room
  Header->>Header: faces count from participants
  Header->>Drawer: open on header control
  Drawer->>Drawer: list plus PresenceIndicator per userId
```

```mermaid
flowchart LR
  subgraph api [API]
    Get["GET /rooms/:id"]
    Map["toRoom"]
  end
  subgraph data [PostgreSQL]
    RP["RoomParticipant"]
    Mem["Membership"]
    User["User public fields"]
  end
  subgraph panel [Panel]
    RV["RoomView"]
    RH["RoomHeader"]
    D["NDrawer right"]
    PI["PresenceIndicator"]
  end
  Get --> RP
  Get --> Mem
  RP --> User
  Mem --> User
  User --> Map
  Map --> RV
  RV --> RH
  RH --> D
  D --> PI
```

### 1. Reuse `GET /rooms/:id`.participants

The room screen already loads this payload. A second `GET /rooms/:id/participants` would add a click-time round trip for data the header count already needs. Directory workspace rooms stay without a list so the dizin payload does not grow.

Alternative considered: lazy extra endpoint. Rejected because the header must show the announcement count on first paint.

### 2. Announcement roster from `Membership`, not cursor rows

`loadVisibleRoom` already has `workspace.projectId`. Query `membership.findMany` for that project with `messageAuthorSelect`, map `role: null`. Do not use `roomParticipant.findMany` for `ANNOUNCEMENT`. `CHAT` stays `[]` in `toVisibleRoom`.

Alternative considered: list cursor rows (already joined for mentions). Rejected because a removed member keeps a cursor.

### 3. Contract: `avatarUpdatedAt` and nullable `role`

Extend `roomParticipantSchema` with `avatarUpdatedAt` (string/date or null) and `role: roomParticipantRoleSchema.nullable()`. `toRoomParticipant` copies `user.avatarUpdatedAt`. Group header today hard-codes `avatarUpdatedAt: null`; pass the field through. `role` null is honest for membership-sourced rows; stuffing `MEMBER` would collide with group roles in the drawer.

This is a same-release API+panel contract bump. Tests that build `participants` without the new field must be updated.

### 4. Right `NDrawer` on `RoomView`, not a layout sider

Mount `NDrawer` / `NDrawerContent` next to the room column. Header emits open; drawer lists `room.participants`. `RoomView` `:key` on `roomId` closes the drawer on navigation. Placement `right` mirrors the existing left directory drawer without a persistent third column (which would fight `NLayoutSider` and the fill stream).

On a narrow viewport both drawers may exist; roster does not open the directory. Use Naive defaults; no `themeOverrides`.

### 5. Presence without HTTP status

Each drawer row wraps `PersonAvatar` in `PresenceIndicator` with `userId`. That already registers the watch set. Do not add status to the room JSON.

### 6. Sort in the mapper

`orderBy: [{ user: { name: "asc" } }, { user: { email: "asc" } }, { userId: "asc" }]` for both participant and membership queries. Prisma nulls-last on name matches the spec.

## Risks / Trade-offs

- [Stale roster while the drawer stays open] → Accept for this display-only slice; next room GET (route remount or refetch) is authoritative. No `directory.changed` fan-out for group add/remove in this change.
- [Presence watch cap 200] → Small-team product; drawer ids union with authors. Existing client cap remains.
- [Two drawers on a phone] → Roster is right overlay; directory stays the left-edge control. Do not auto-open both.
- [Mention search can still suggest a leftover cursor] → Out of scope; announcement GET roster is membership-only.

## Migration Plan

Ship API and panel together: the panel parser will reject room payloads that omit `avatarUpdatedAt` / a nullable `role`. No database migration. Rollback is reverting both apps.

## Open Questions

None.
