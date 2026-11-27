# Tasks

## 1. Schema and contracts

- [x] 1.1 Update `schema.prisma` (nullable `Room.name`; drop `RoomParticipant.role` and `RoomParticipantRole`; add `MessageKind`, `MessageSystemEvent`, `Message.kind` default `USER`, `Message.systemEvent`, `Message.subjectUserId` with `SetNull` relation and index), generate the migration with `pnpm --filter @abinest/api db:create-migration -- --name group_chats`, run `db:generate`, and verify `prisma-lint` passes and the SQL has no backfill
- [x] 1.2 Update `@abinest/contracts` rooms schemas: optional `name` on `createGroupRoomSchema`, new `renameGroupRoomSchema`, `customName` on room and group items, `directRooms` discriminated union replacing `privateRooms`/`groupRooms`, roster items without `role`, remove `roomParticipantRoleSchema` and private-user search schemas; verify contracts unit tests cover blank-name normalization and union parsing
- [x] 1.3 Add `kind`, `systemEvent`, `subject` to `messageSchema` with `messageKindSchema` and `messageSystemEventSchema`; add a people search query/response schema; add `ROOM_PARTICIPANT_NOT_FOUND` and remove `ROOM_LAST_OWNER` and `ROOM_INSUFFICIENT_ROLE` from `ErrorCode`; verify `pnpm --filter @abinest/contracts build` and its tests pass

## 2. People search API

- [x] 2.1 Add a `people` module with `GET /people?search=` (no `@Roles`), moving the user query out of `RoomsService.searchPrivateUsers`; verify with API tests for name match, exact id, caller exclusion, 20-result cap, `422` on short input, `401` without session, and public-only fields
- [ ] 2.2 Remove `GET /rooms/private` from the rooms controller and service; replace `bruno/rooms/search-private.bru` with `bruno/people/search.bru` and verify the request runs against a local API

## 3. Group membership API

- [x] 3.1 Add a rooms-service helper that writes a system message (next sequence, `kind SYSTEM`, event, author, subject, body) inside a given transaction, and a helper that derives the per-caller group display name; verify unit tests for the `A, B, C +N` format, single-participant fallback, and stored-name passthrough
- [x] 3.2 Rewrite `createGroup` as one transaction: optional name normalized to null, slug base `group`, participants without role at sequence 0, `GROUP_CREATED` message; verify integration tests for named, unnamed, blank-name, 60-person, and validation-failure cases
- [x] 3.3 Rewrite `addParticipant` under the room-row lock with cursor read under the lock, `PARTICIPANT_ADDED` message, and `ROOM_KIND_INVALID` for private rooms; verify integration tests that a non-creator can add, a duplicate returns `ROOM_PARTICIPANT_EXISTS` with no message, and the added user lists earlier messages with unread 1
- [x] 3.4 Rewrite `removeParticipant` under the room-row lock: any participant can remove anyone, self-removal writes `PARTICIPANT_LEFT`, other removal writes `PARTICIPANT_REMOVED`, missing target returns `ROOM_PARTICIPANT_NOT_FOUND`; last leave deletes the room and purges files after commit; verify integration tests including creator leaving, removed user getting `ROOM_NOT_FOUND`, last leave purging files, and two concurrent last leaves deleting once
- [x] 3.5 Add `PATCH /rooms/:id` rename for groups (strict body, null/blank clears, slug regenerated, no-op on unchanged, `GROUP_RENAMED` with body); verify integration tests for set, clear, no-op, private-room `409`, and extra-field `422`; add `bruno/rooms/rename-group.bru` and update `create-group.bru`
- [x] 3.6 Map rooms and directory with `directRooms` sorted by `updatedAt` desc then id desc, group `name`/`customName`, and roster without `role`; verify `rooms.service.spec.ts` and the private-chat integration spec pass with mixed private and group ordering

## 4. Messages, search, and realtime API

- [x] 4.1 Include `kind`, `systemEvent`, and `subject` in message list, read, create, patch, and realtime mappings; reject patches of system messages with `MESSAGE_NOT_FOUND` and quotes of system messages with `VALIDATION_FAILED`; exclude system messages from mention candidates; verify message API tests for each case
- [x] 4.2 Exclude `kind = 'SYSTEM'` from global message search and fill the room context name of unnamed groups with the derived name; verify `search.service.spec.ts` cases for a matching rename body and an unnamed group's message
- [x] 4.3 Emit `directory.changed` after commit for group create, add, remove, leave, rename, last-leave deletion, and every group message; add a publisher call that removes a user's sockets from a room channel and invoke it after remove and leave; verify realtime tests that recipients are correct, rejected writes emit nothing, and a removed user stops receiving `message.created`

## 5. Panel

- [ ] 5.1 Update `rooms.api.ts` and add a people API client; switch `useRealtimeRooms.ts`, `room-mute.ts`, and `mention-room-label.ts` to `directRooms`; invalidate the active room detail on `directory.changed`; verify `pnpm --filter @abinest/panel typecheck` and existing panel unit tests pass
- [ ] 5.2 Render `directRooms` in the Direct section in response order with a group icon for groups and remove the Groups section from `DirectoryTree.vue`; verify by panel unit test or manual check that a group appears between private rooms with no separate heading
- [ ] 5.3 Extract a `PeoplePicker.vue` on `GET /people` (two-character rule, stale-response guard, chips) and use it in the Direct add surface; add the New group action and `NewGroupDialog.vue` with optional name, derived placeholder, two-person gate, busy create, success navigation, and in-dialog `errors.<code>`; verify manually and with i18n keys present in `en` and `tr`
- [ ] 5.4 Extend `RoomRosterDrawer.vue` for groups with add, remove (confirm), leave (confirm, navigate away), and rename (clearable), removing the owner label; keep announcement drawers read-only; verify manually and that `RoomHeader.vue` shows the derived name after clearing
- [ ] 5.5 Add `SystemMessageRow.vue` for `kind === "SYSTEM"` with locale sentences per event, current author and subject labels, a former-member fallback, no avatar or hover controls, and author-run breaking; verify manually and with `en`/`tr` locale keys; remove unused `ROOM_LAST_OWNER` and `ROOM_INSUFFICIENT_ROLE` locale entries

## 6. Integration and docs

- [ ] 6.1 Run `pnpm exec turbo run lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` and verify all pass
- [ ] 6.2 Walk through the end-to-end flow manually (create unnamed group, rename, add, remove while the removed user has the room open, leave until deletion) and verify each step matches the specs
- [ ] 6.3 List the `abinest/docs` pages for rooms and groups that need updates (optional names, equal participants, leave, last-leave deletion, system messages) in the PR description, or update them if the docs repo is available
