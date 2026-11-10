# Tasks

## 1. Database

- [x] 1.1 Add a Prisma GIN trigram index on `Room.name` (`gin_trgm_ops`) with no new model fields, enums, relations, uniqueness, nullability, defaults, or cascades, and verify `schema.prisma` matches the `global-search` trigram contract
- [x] 1.2 Generate the create-only migration for that index and verify the SQL creates the `Room.name` GIN index and does not contain `CREATE EXTENSION`

## 2. Contracts

- [x] 2.1 Add `roomsLimit` and `roomsCursor` to `globalSearchQuerySchema` with the same default, zero-skip, and max as people/messages, and verify schema tests accept those params
- [x] 2.2 Add `privateRoomId: string | null` to `searchPersonItemSchema` and a room hit schema `{ id, name, kind, archivedAt }`, and verify both parse valid fixtures
- [x] 2.3 Extend `globalSearchResponseSchema` with a `rooms` page (`items` + `nextCursor`) and verify a three-group payload parses while a two-group payload fails

## 3. API

- [x] 3.1 Extend search cursors with `kind: "rooms"` and verify encode/decode accepts rooms cursors and rejects mismatched kinds
- [x] 3.2 After paging people, batch-load existing `PRIVATE` room ids with the private-user-search pair rule (including hidden), map missing peers to `null`, and verify people tests cover existing, hidden, missing, and no-write cases
- [x] 3.3 Implement rooms search: trigram on `Room.name`, kinds `ANNOUNCEMENT`/`CHAT`/`GROUP` only, same readable-room predicates as messages (archived and hidden included), score then id order, and verify tests cover match, PRIVATE exclusion, inaccessible exclusion, archived/hidden inclusion, and no writes
- [x] 3.4 Honor `roomsLimit=0` and rooms cursors so load-more of one group returns empty sibling groups, and verify people/rooms/messages load-more tests
- [x] 3.5 Update Bruno grouped search and add a rooms load-more request that zeros the other limits, and verify the collection asserts a `rooms` section

## 4. Panel

- [x] 4.1 Add `roomsApi.markHidden` against `PATCH /rooms/:id/hidden` and verify the client parses a `Room` response
- [x] 4.2 Using the Impeccable workflow on `ShellSpotlightSearch.vue`, render People → Rooms → Messages with independent load-more, kind icons, and an archive icon when `archivedAt` is set, and verify TR/EN `nav.searchRooms` plus keyboard order includes rooms
- [x] 4.3 On person select with `privateRoomId`, close the dialog, navigate immediately, and fire `openPrivate` in the background (invalidate directory, toast only on error); with `null`, keep the waiting open mutation; verify both paths
- [x] 4.4 On room select, navigate to `/rooms/:roomId` and close the dialog; for `GROUP` also fire `markHidden({ hidden: false })` in the background; do not unhide workspace rooms or message hits; verify those cases

## 5. Verify

- [x] 5.1 Run `pnpm lint`, `pnpm typecheck`, and `pnpm test` for the touched packages and verify they pass
