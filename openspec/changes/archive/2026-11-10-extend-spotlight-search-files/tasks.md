# Tasks

## 1. Database

- [x] 1.1 Add a Prisma GIN trigram index on `File.originalName` (`gin_trgm_ops`) and no other model fields, enums, relations, uniqueness, nullability, defaults, or cascades, and verify `schema.prisma` matches the `global-search` trigram contract
- [x] 1.2 Generate the create-only migration for that index and verify the SQL creates only the `File.originalName` GIN index and does not contain `CREATE EXTENSION`

## 2. Contracts

- [x] 2.1 Add `filesLimit` and `filesCursor` to `globalSearchQuerySchema` with the same default, zero-skip, and max as the other groups, and verify schema tests accept those params
- [x] 2.2 Add a file hit schema `{ id, originalName, messageId, preview, room: { id, name, kind } }` and a `files` page on `globalSearchResponseSchema`, and verify a four-group payload parses while a three-group payload fails

## 3. API

- [x] 3.1 Extend search cursors with `kind: "files"` (`score`, `id`, `q`) and verify encode/decode accepts files cursors and rejects a mismatched kind
- [x] 3.2 Implement `searchFiles` with a parameterized `$queryRaw` tagged template, commented as required because Prisma cannot express `similarity()` or the score/id seek: join `message_attachments` → `messages` → `rooms`, same readable-room predicates as message search, rank by `originalName` similarity then file id, and verify tests cover a readable match, an unattached file, an inaccessible room, and archived or hidden readable rooms
- [x] 3.3 Set `preview` in the mapper: announcement root title, announcement reply parent title, and `bodyPreview` for `CHAT` / `PRIVATE` / `GROUP` including quotes, and verify tests cover those four cases plus an empty body and the absence of `storageKey`
- [x] 3.4 Return an empty `files` page for a short query and for `filesLimit=0`, honor `filesCursor` so one group's load-more leaves the other groups empty, and verify the load-more tests
- [x] 3.5 Update Bruno grouped search and add a files load-more request that zeros the other limits, and verify the collection asserts a `files` section

## 4. Panel

- [x] 4.1 Send `filesLimit` and `filesCursor` from `search.api.ts`, including a string `"0"`, and verify the client still parses `globalSearchResponseSchema`
- [x] 4.2 Using the Impeccable workflow on `ShellSpotlightSearch.vue`, render People, Rooms, Messages, then Files, with `originalName` as the title, the room name and non-empty `preview` on the second line, no presence indicator, independent file load-more, and TR/EN `nav.searchFiles`, and verify keyboard order includes file rows
- [x] 4.3 On file select, close the dialog and navigate to `/rooms/:roomId/messages/:messageId` for that item's room id and `messageId`, and verify a reply attachment uses the reply id

## 5. Verify

- [ ] 5.1 Run `pnpm exec turbo run lint typecheck test --filter @abinest/contracts --filter @abinest/api --filter @abinest/panel` and verify they pass
