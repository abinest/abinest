# Design

## Context

`Project` and `Membership` exist; the membership admin updates the project, and members read it. The list contract is `createCursorQuerySchema` + `buildCursorPage` (`limit + 1`, cursor `id`). The slug uses `slugifyProjectName` + `claimSlug` (P2002 retry). The URI version is `/api/v1`. The global JWT guard returns `401` for unauthenticated requests. `UsersController` has `@Roles("ADMIN")` — there is no person search for a DM target. The panel is not part of this change. See proposal.md, `specs/workspace-rooms/spec.md` and `specs/room-messages/spec.md`.

## Goals / Non-Goals

**Goals:**

- One message table, four `Room.kind` values, and `RoomParticipant` only for `PRIVATE` / `GROUP`.
- The directory is a single HTTP read, so the panel does not do N+1 queries later.
- The workspace / room slug uses the same transliteration and collision rule as the project.

**Non-Goals:**

- Panel, WebSocket, message editing/deletion, attachments, search, unread count calculation.
- `directKey` or a unique index for 1-1 rooms.
- A default workspace when a project is created.
- A person search endpoint.

## Decisions

### Schema

`Workspace` (`projectId`, `name`, `slug`, `@@unique([projectId, slug])`). `Room` (`workspaceId?`, `name`, `slug`, `kind`, `@@unique([workspaceId, slug])`). `RoomParticipant` (`roomId`, `userId`, `role` `OWNER|MEMBER`, `lastReadAt?`, `hiddenAt?`). `Message` (`roomId`, `authorId`, `parentId?`, `title?`, `body`). No `directKey`.

In Postgres, a unique index on `(NULL, slug)` allows duplicates. The slug collision for `PRIVATE` / `GROUP` is resolved in the service with `claimSlug` among rooms where `workspaceId: null`. The `PRIVATE` name is the stored string `"private"`; the directory prints the other participant.

The kind rules are enforced in the service, not with a Prisma CHECK. Alternative: separate `Announcement` / `PrivateChat` tables. Rejected; one `Message` and one room list.

### Modules

`apps/api/src/workspaces/`, `rooms/`, `messages/`. Each reads membership and participants with Prisma; `ProjectsModule` does not export anything. `AppModule` imports all three.

Endpoints:

| Method | Path | Who |
| --- | --- | --- |
| GET | `/directory` | session |
| POST | `/projects/:slug/workspaces` | project ADMIN |
| PATCH/DELETE | `/projects/:slug/workspaces/:workspaceSlug` | project ADMIN |
| POST | `/projects/:slug/workspaces/:workspaceSlug/rooms` | project ADMIN |
| PATCH/DELETE | `/projects/:slug/workspaces/:workspaceSlug/rooms/:roomSlug` | project ADMIN |
| POST | `/rooms/private` | session |
| POST | `/rooms/group` | session |
| GET | `/rooms/:id` | viewer |
| POST/DELETE | `/rooms/:id/participants` | group OWNER / self leave |
| PATCH | `/rooms/:id/read` | PRIVATE/GROUP participant |
| PATCH | `/rooms/:id/hidden` | PRIVATE/GROUP participant |
| GET/POST | `/rooms/:id/messages` | viewer / can write |
| GET | `/messages/:id/replies` | announcement root |

Writes to workspace rooms stay under `WorkspacesController`; reads by id are under `RoomsController`. Alternative: every room only under `/rooms`. The nested slug keeps the same URL language as the existing `/projects/:slug`.

### Visibility

`ANNOUNCEMENT` / `CHAT`: `Room → Workspace → Membership(userId, projectId)`. If there is none, `ROOM_NOT_FOUND` (existence is not leaked, as in the project list). For workspace CRUD, if the project is missing or the caller is not a member, `PROJECT_NOT_FOUND`; if the workspace is missing, `WORKSPACE_NOT_FOUND`.

`PRIVATE` / `GROUP`: a `RoomParticipant` row. If there is none, `ROOM_NOT_FOUND`.

Writing: in a project room, membership is enough (a `MEMBER` posts messages, only an `ADMIN` creates rooms). In a private/group room, being a participant is enough.

### 1-1 find-or-create

In one transaction: look for a room among the caller's `PRIVATE` participations that also contains the target `userId` (`participants.every` exactly 2). If found, return it. Otherwise create a `Room` and two `RoomParticipant` rows (`MEMBER`). There is no unique index; two simultaneous inserts can create two rooms. Accepted.

Alternative `directKey`. The user rejected it.

### Slug helper

`slugifyProjectName` falls back to `project`. `slugifyName(name, fallback)` moves to `apps/api/src/common/slug.ts`; the project uses `project`, the workspace `workspace`, the room `room` as fallbacks. The `new` reservation stays the same. The workspace `claimSlug` is limited to `projectId`; a workspace room is limited to `workspaceId`; `PRIVATE`/`GROUP` is limited to the `workspaceId: null` set.

### Contract

`@abinest/contracts` under `workspaces/`, `rooms/`, `messages/`. The message author is `{ id, email, name }` — `role` is dropped from `publicUserSchema`. A directory item is the project + nested workspace + nested room; separate root arrays `privateRooms` and `groupRooms`. Dates are ISO strings. Paging uses `buildCursorPage`; the message cursor is `id`.

New codes: `WORKSPACE_NOT_FOUND` 404, `ROOM_NOT_FOUND` 404, `MESSAGE_NOT_FOUND` 404, `ROOM_KIND_INVALID` 409, `ROOM_INSUFFICIENT_ROLE` 403, `ROOM_LAST_OWNER` 409, `ROOM_PARTICIPANT_EXISTS` 409.

### Directory query

Two Prisma reads: (1) the caller's `memberships` including `project.workspaces.rooms` (kind in ANNOUNCEMENT, CHAT), ordered by project name / workspace name / room name. (2) the caller's `roomParticipants` including `room.participants.user` where kind is in PRIVATE, GROUP. The mapper merges them. A room with `hiddenAt` set is also returned.

## Risks / Trade-offs

- [Two simultaneous 1-1 requests can open two rooms] → The spec reuses the existing room; there is no unique index. If the panel later picks the first room, they do not merge; a deliberate debt.
- [`@@unique([workspaceId, slug])` allows NULL duplicates] → The service handles `claimSlug` in the null set.
- [The member list is ADMIN-only] → `POST /rooms/private` requires `userId`. A panel change would add person search.
- [No message deletion] → Deleting a workspace or room goes by cascade; a single message stays.

## Migration Plan

`pnpm --filter @abinest/api db:create-migration -- --name chat-rooms`. No apply. Rollback: revert the migration folder and the code. Existing `projects` rows get no workspace.
