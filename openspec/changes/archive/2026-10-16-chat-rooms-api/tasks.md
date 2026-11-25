# Tasks

## 1. Contract

- [x] 1.1 Add `WORKSPACE_NOT_FOUND`, `ROOM_NOT_FOUND`, `MESSAGE_NOT_FOUND`, `ROOM_KIND_INVALID`, `ROOM_INSUFFICIENT_ROLE`, `ROOM_LAST_OWNER`, `ROOM_PARTICIPANT_EXISTS` to `packages/contracts/src/errors/error-code.ts` and set their default statuses to 404, 404, 404, 409, 403, 409, 409 respectively. Verify that `pnpm --filter @abinest/contracts typecheck` passes.
- [x] 1.2 Under `packages/contracts/src/workspaces/` and `rooms/`, add the Zod schemas for workspace, room, participant, directory, `POST /rooms/private` and `POST /rooms/group`. The room kind is `ANNOUNCEMENT | CHAT | PRIVATE | GROUP`. The message author is `{ id, email, name }`. Re-export from `packages/contracts/src/index.ts`. Verify that `pnpm --filter @abinest/contracts typecheck` passes.
- [x] 1.3 Under `packages/contracts/src/messages/`, add the schemas for the message item, the cursor list, announcement root creation (`title` 1–120, `body` at most 4000, no `parentId`), the chat body (1–4000, no `title`/`parentId`) and the reply (`parentId` + `body`). Verify that `pnpm --filter @abinest/contracts typecheck` passes.

## 2. Prisma

- [x] 2.1 Add `RoomKind`, `RoomParticipantRole`, `Workspace`, `Room`, `RoomParticipant` and `Message` to `schema.prisma`. Wire `Project.workspaces` and the `messages` / `roomParticipants` relations on `User`. There must be no `directKey`. Verify that `pnpm --filter @abinest/api exec prisma validate` passes.
- [x] 2.2 Run `pnpm --filter @abinest/api db:create-migration -- --name chat-rooms`. Do not write or fix the migration SQL by hand. Run `pnpm --filter @abinest/api db:generate`.

## 3. Slug

- [x] 3.1 Move the `slugifyName(name, fallback)` helper into `apps/api/src/common/slug.ts`. `slugifyProjectName` wraps it with `fallback: "project"`. `slug.spec.ts` verifies the existing project examples and the `workspace` / `room` fallbacks. Verify that `pnpm --filter @abinest/api test -- slug.spec.ts` passes.

## 4. Workspace and project rooms

- [x] 4.1 Add the `apps/api/src/workspaces/` module: `POST/PATCH/DELETE /projects/:slug/workspaces/:workspaceSlug?`. An admin creates/renames/deletes; a member gets `403 PROJECT_INSUFFICIENT_ROLE`; a foreign project gets `404 PROJECT_NOT_FOUND`; deletion cascades to the workspace + rooms + messages and does not delete the project; the slug uses `claimSlug` within the project. `workspaces.service.spec.ts` verifies these branches with a Prisma mock. Verify that `pnpm --filter @abinest/api test -- workspaces.service.spec.ts` passes.
- [x] 4.2 Add `POST/PATCH/DELETE /projects/:slug/workspaces/:workspaceSlug/rooms/:roomSlug?` to the same module. Kind is only `ANNOUNCEMENT` or `CHAT`; `PRIVATE`/`GROUP` gets `422`; no participant row is written; a kind update gets `422`; deletion removes the room + messages and the workspace stays. Verify the member/admin/404 branches from the spec in `workspaces.service.spec.ts`. Verify that `pnpm --filter @abinest/api test -- workspaces.service.spec.ts` passes.

## 5. Directory, 1-1 and group

- [x] 5.1 In `apps/api/src/rooms/`, add `GET /directory`: the projects the caller belongs to (sorted by name) + workspaces + `ANNOUNCEMENT`/`CHAT` rooms; the caller's `PRIVATE`/`GROUP` rooms with participants; no foreign project and no foreign private room; a private/group room with `hiddenAt` set stays in the directory; a 1-1 room returns the other user instead of `Room.name`. `rooms.service.spec.ts` verifies this merge. Verify that `pnpm --filter @abinest/api test -- rooms.service.spec.ts` passes.
- [x] 5.2 `POST /rooms/private` find-or-create: if none exists, one `PRIVATE` room + two `MEMBER` participants; if one exists, the same room and no third row; self gets `422`; an unknown user gets `404 USER_NOT_FOUND`; adding/removing a participant gets `409 ROOM_KIND_INVALID`. Verify the spec scenarios in `rooms.service.spec.ts`. Verify that `pnpm --filter @abinest/api test -- rooms.service.spec.ts` passes.
- [x] 5.3 `POST /rooms/group`, `POST /rooms/:id/participants`, `DELETE /rooms/:id/participants/:userId`: at least two other users; the caller is `OWNER`; the same set can open a second group; a `MEMBER` can leave but cannot add anyone else (`403 ROOM_INSUFFICIENT_ROLE`); the last `OWNER` gets `409 ROOM_LAST_OWNER`; when two people remain, the kind stays `GROUP`. Verify that `pnpm --filter @abinest/api test -- rooms.service.spec.ts` passes.
- [x] 5.4 `GET /rooms/:id`, `PATCH /rooms/:id/read`, `PATCH /rooms/:id/hidden`: a member sees a project room, a foreign caller gets `404 ROOM_NOT_FOUND`; for private/group only a participant; `lastReadAt` applies only to the caller's row; hiding does not delete the room; hide/read on a workspace room gets `409 ROOM_KIND_INVALID`. Verify that `pnpm --filter @abinest/api test -- rooms.service.spec.ts` passes.

## 6. Messages

- [x] 6.1 In `apps/api/src/messages/`, add `GET/POST /rooms/:id/messages`: chat/1-1/group flat stream, `createdAt desc`, cursor page; the announcement list contains roots only; `CHAT` body 1–4000, no `title`/`parentId`; `title` is required on an announcement root; a member writes, a foreign caller gets `404 ROOM_NOT_FOUND`; private/group requires a participant. `messages.service.spec.ts` verifies these branches. Verify that `pnpm --filter @abinest/api test -- messages.service.spec.ts` passes.
- [x] 6.2 `GET /messages/:id/replies` and the announcement reply: `parentId` is a root in the same room; a reply to a reply gets `404 MESSAGE_NOT_FOUND`; `parentId` or replies on chat/1-1/group get `409 ROOM_KIND_INVALID`; default order is `createdAt asc`; there must be no message PATCH/DELETE endpoint. Verify that `pnpm --filter @abinest/api test -- messages.service.spec.ts` passes.

## 7. Wiring and Bruno

- [x] 7.1 Add `WorkspacesModule`, `RoomsModule` and `MessagesModule` to the `AppModule` import list. Verify that the controller paths match the design.md table.
- [x] 7.2 Under `bruno/`, add the directory, workspaces, rooms and messages folders and one `.bru` file for each new endpoint: `{{baseUrl}}`, bearer `{{accessToken}}`, example body identical to the contract. Verify that the folders and `.bru` files exist.

## 8. Verification

- [x] 8.1 Verify that `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck` and `pnpm --filter @abinest/api test` pass. Verify that no panel file was touched: `git diff -- apps/panel` is empty (or contains nothing belonging to this change).
