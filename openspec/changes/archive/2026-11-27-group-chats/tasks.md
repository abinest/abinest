# Tasks

## 1. Schema and contracts

- [x] 1.1 Update `schema.prisma` (nullable `Room.name`; drop `RoomParticipant.role` and `RoomParticipantRole`; add `MessageKind`, `MessageSystemEvent`, `Message.kind` default `USER`, `Message.systemEvent`, `Message.subjectUserId` with `SetNull` relation and index), generate the migration with `pnpm --filter @abinest/api db:create-migration -- --name group_chats`, run `db:generate`, and verify `prisma-lint` passes and the SQL has no backfill
- [x] 1.2 Update `@abinest/contracts` rooms schemas: optional `name` on `createGroupRoomSchema`, new `renameGroupRoomSchema`, `customName` on room and group items, `directRooms` discriminated union replacing `privateRooms`/`groupRooms`, roster items without `role`, remove `roomParticipantRoleSchema` and private-user search schemas; verify contracts unit tests cover blank-name normalization and union parsing
- [x] 1.3 Add `kind`, `systemEvent`, `subject` to `messageSchema` with `messageKindSchema` and `messageSystemEventSchema`; add a people search query/response schema; add `ROOM_PARTICIPANT_NOT_FOUND` and remove `ROOM_LAST_OWNER` and `ROOM_INSUFFICIENT_ROLE` from `ErrorCode`; verify `pnpm --filter @abinest/contracts build` and its tests pass

## 2. People search API

- [x] 2.1 Add a `people` module with `GET /people?search=` (no `@Roles`), moving the user query out of `RoomsService.searchPrivateUsers`; verify with API tests for name match, exact id, caller exclusion, 20-result cap, `422` on short input, `401` without session, and public-only fields
- [x] 2.2 Remove `GET /rooms/private` from the rooms controller and service; replace `bruno/rooms/search-private.bru` with `bruno/people/search.bru` and verify the request runs against a local API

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

- [x] 5.1 Update `rooms.api.ts` and add a people API client; switch `useRealtimeRooms.ts`, `room-mute.ts`, and `mention-room-label.ts` to `directRooms`; invalidate the active room detail on `directory.changed`; verify `pnpm --filter @abinest/panel typecheck` and existing panel unit tests pass
- [x] 5.2 Render `directRooms` in the Direct section in response order with a group icon for groups and remove the Groups section from `DirectoryTree.vue`; verify by panel unit test or manual check that a group appears between private rooms with no separate heading
- [x] 5.3 Extract a `PeoplePicker.vue` on `GET /people` (two-character rule, stale-response guard, chips) and use it in the Direct add surface; add the New group action and `NewGroupDialog.vue` with optional name, derived placeholder, two-person gate, busy create, success navigation, and in-dialog `errors.<code>`; verify manually and with i18n keys present in `en` and `tr`
- [x] 5.4 Extend `RoomRosterDrawer.vue` for groups with add, remove (confirm), leave (confirm, navigate away), and rename (clearable), removing the owner label; keep announcement drawers read-only; verify manually and that `RoomHeader.vue` shows the derived name after clearing
- [x] 5.5 Add `SystemMessageRow.vue` for `kind === "SYSTEM"` with locale sentences per event, current author and subject labels, a former-member fallback, no avatar or hover controls, and author-run breaking; verify manually and with `en`/`tr` locale keys; remove unused `ROOM_LAST_OWNER` and `ROOM_INSUFFICIENT_ROLE` locale entries

## 6. Keep history after leaving

These tasks supersede the last-leave deletion in 3.4 and 4.3 and the navigate-away leave in 5.4.

- [x] 6.1 Add nullable `RoomParticipant.leftAt`, `leftSequence`, and `nameAtLeave`, generate a second migration with `pnpm --filter @abinest/api db:create-migration --name group_departures` (ask the user to run it if the CLI needs a terminal), run `db:generate`, and verify `prisma-lint` passes, the SQL only adds nullable columns, and the earlier migration is unchanged
- [x] 6.2 Update contracts: `leftAt` on room and direct room items, a directory query schema with `includeHidden` (`true` or `false` only), and `ROOM_LEFT` and `ROOM_NOT_LEFT` error codes with status 409; verify contracts tests, and add the `errors.<code>` text in `en` and `tr`
- [x] 6.3 Mark departures instead of deleting rows (cutoff, `lastReadSequence`, `nameAtLeave`, cleared `hiddenAt`), revive the row on re-add, and remove last-leave deletion and the file helpers only it used; verify integration tests for leave, removal, unnamed-name capture, rejoin seeing the gap with unread 1, last leave keeping room and files, and concurrent last leaves with distinct cutoffs
- [x] 6.4 Add the read loader that admits departed participants and keep `loadVisibleRoom` closed to them; apply the cutoff to message list, single read, replies, and attachment content, return the frozen room view, and make mark read a no-op; verify integration tests for each cutoff scenario, the frozen payload after a later rename and add, and `ROOM_NOT_FOUND` for a person with no row
- [x] 6.5 Exclude departed participants from directory events, unread recipients, roster, derived name, mention validation and candidates, `@everyone` expansion, command search, plugin room routes, and socket subscription; return `ROOM_LEFT` from post, patch, rename, add, and remove; verify tests for each, including no notification from `@everyone` and no live event after departure
- [x] 6.6 Apply the cutoff to message and file search, use `nameAtLeave` for room context, and match left groups in room results by `nameAtLeave` only; verify unit and database tests for later text, earlier text, a later rename, and finding a left group
- [x] 6.7 Add `includeHidden` to `GET /directory`, order left groups by `leftAt`, and reject `hidden` true from active group participants with `ROOM_NOT_LEFT`; update the private-chat integration spec and Bruno directory and hide requests; verify tests that a hidden private room is never returned and an invalid `includeHidden` is `422`
- [x] 6.8 Panel read-only view: hide composer, row controls, roster, mute, and header plugin actions for a left group, stay on the group after leaving, reload messages and unsubscribe or resubscribe when `leftAt` changes, and remove the last-member deletion warning; verify component tests for leaving, removal while viewing, and being added back while viewing
- [x] 6.9 Panel archive: request `includeHidden=true` while the archive control is on and patch both directory variants, show archived groups dimmed with restore, offer archive on left group rows with no "left" label, show the archived header tag, stop Spotlight unhiding groups, and load mention labels with hidden groups; verify component tests for each, with `en` and `tr` keys
- [x] 6.10 Narrow the plugin route part of 6.5: admit departed participants on `GET` `embed` routes for cards referenced by a message at or below `leftSequence`, answer `ROOM_LEFT` for other methods on such a card and `ROOM_NOT_FOUND` for every method on other cards, keep `room` routes closed; verify database tests that a retained card loads, a card referenced only later does not, a vote returns `ROOM_LEFT` without running the handler, a `room` route stays closed, and active participants are unaffected

## 7. Integration and docs

- [x] 7.1 Run `pnpm exec turbo run lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` and verify all pass
- [x] 7.2 Walk through the end-to-end flow manually (create unnamed group, rename, add, remove while the removed user has the room open, check the removed user's read-only history, load a poll card in it and see a vote rejected, archive and restore it, add them back, leave as the last member) and verify each step matches the specs
- [x] 7.3 List the `abinest/docs` pages for rooms and groups that need updates (optional names, equal participants, leaving with retained history, archiving, system messages, `includeHidden`) and the plugin developer pages on route scopes (former group members on `embed` and `room` routes) in the PR description, or update them if the docs repo is available
