# Design: extend-spotlight-search-files

## Context

See proposal.md for motivation. `GET /search` already returns `people`, `rooms`, and `messages` from `SearchService.search`, each with an HMAC seek cursor. Message search filters with trigram `similarity()` and the readable-room predicates (workspace membership for `ANNOUNCEMENT` / `CHAT`, `RoomParticipant` for `PRIVATE` / `GROUP`), including archived and hidden rooms. `bodyPreview` already truncates a stored body to its first line, 80 characters, plus an ellipsis. A `File` has no room of its own; `MessageAttachment.fileId` is unique, so an attached file points at exactly one message. Announcement replies store an empty title and a `parentId` to the root. Chat, private, and group quotes also set `parentId`, and those messages have an empty title too. `pg_trgm` is already enabled. `File.originalName` has no trigram index.

## Goals / Non-Goals

**Goals:**

- A fourth `files` group on the same grouped search, with the same limit and cursor rules as the other groups.
- Hits are attached files in rooms the caller can already read, ranked by `originalName` similarity.
- `preview` follows the spec: announcement title (root, or the parent root for a reply) versus `bodyPreview` everywhere else.
- Spotlight adds a Files section after Messages and opens the owning message permalink.
- One GIN trigram index on `File.originalName`.

**Non-Goals:**

- Searching file bytes, MIME type, or extracted PDF / document text.
- Listing unattached uploads, or adding a `GET /files` collection route.
- Changing uploader-only file metadata, content, or delete routes.
- Resolving a private room's peer name on a file row. The second line uses the stored `room.name`, the same field message hits already show.
- A presence indicator on file rows.
- Repeating `CREATE EXTENSION pg_trgm`.

## Decisions

### 1. Fourth group on `GET /search`

Add `filesLimit` and `filesCursor` to the strict query schema, with the existing default and max (`SEARCH_DEFAULT_GROUP_LIMIT` / `SEARCH_MAX_GROUP_LIMIT`, including `0`). `search` runs `searchFiles` in the same `Promise.all` as the other groups. A limit of `0` returns `{ items: [], nextCursor: null }` without querying. The short-query empty response gains an empty `files` page.

**Why:** Spotlight already debounces one grouped request and appends one group on load-more by zeroing the others.

**Alternative:** A separate `/search/files` route. Rejected; it would split the query key, cursors, and the dialog's single response.

### 2. Raw SQL for the file query

Prisma Client cannot express `similarity()`, the `gin_trgm_ops` filter, or the score-and-id seek. The files query uses a parameterized `$queryRaw` tagged template, with a short comment that the client API cannot express trigram ranking. It follows `searchMessages`: `INNER JOIN message_attachments` and `messages` and `rooms`, then the same readable-room `EXISTS` predicates. `similarity(originalName, q) > MIN_SIMILARITY`. Order is score descending, file id ascending. The cursor is `{ kind: "files", score, id, q }`, signed like the rooms cursor. Because `fileId` is unique, the attachment join does not duplicate a file.

**Why:** The other three groups already depend on this operator. A `contains` filter in Prisma would not match the trigram behavior Spotlight uses for names.

**Alternative:** Load readable messages with Prisma and filter names in process. Rejected; it cannot use the GIN index and it pulls message bodies the caller did not ask to rank.

### 3. Preview is chosen after the row is read

The SQL selects the owning message id, body, title, `parentId`, room fields, and the parent message title via `LEFT JOIN messages parent ON parent.id = m.parentId`. The mapper then sets `preview`:

- `ANNOUNCEMENT` and `parentId` null: the root `title`.
- `ANNOUNCEMENT` and `parentId` set: the parent root `title`.
- `CHAT`, `PRIVATE`, or `GROUP`: `bodyPreview(body)`, including when `parentId` is set for a quote.

```mermaid
flowchart TD
  UI[ShellSpotlightSearch] -->|GET /search| Svc[SearchService.search]
  Svc --> People[searchPeople]
  Svc --> Rooms[searchRooms]
  Svc --> Messages[searchMessages]
  Svc --> Files[searchFiles]
  Files --> SQL["similarity File.originalName"]
  SQL --> Join[attachment to message to room]
  Join --> Vis{readable room}
  Vis -->|no| Drop[omit row]
  Vis -->|yes| Kind{room kind}
  Kind -->|ANNOUNCEMENT root| Title[preview equals root title]
  Kind -->|ANNOUNCEMENT reply| Parent[preview equals parent title]
  Kind -->|CHAT PRIVATE GROUP| Body[preview equals bodyPreview]
  Title --> Item[file item]
  Parent --> Item
  Body --> Item
  Item --> UI
  UI -->|select file| Route["/rooms/:roomId/messages/:messageId"]
```

**Why:** Quote parents are not thread titles. Folding every `parentId` into the preview would show a quoted message's title, which those rooms do not have. Doing the branch in the mapper reuses `bodyPreview` instead of duplicating the 80-character rule in SQL.

**Alternative:** One SQL `CASE` that returns the preview string. Rejected for the body path; the truncation helper already owns that rule.

### 4. File hit shape

`{ id, originalName, messageId, preview, room: { id, name, kind } }`. No mime, byte size, author, `storageKey`, or `uploadedById`. `messageId` is the attachment's message, so a reply opens the reply permalink. The panel second line is `room.name` when `preview` is empty, and `room.name`, a middle dot, and `preview` when it is not. That separator is the one message rows already use between room and author. The Files heading is a new active-locale string next to `nav.searchPeople`, `nav.searchRooms`, and `nav.searchMessages`. The row is the same Naive `NButton` list option as a message row, with a file icon and no presence control. Keyboard order is the flattened list People, Rooms, Messages, Files. Load-more for files sends `filesCursor` and zero limits for the other three groups.

**Why:** The specs require those fields and that navigation. Extra metadata would widen the contract without a row to show it.

### 5. Index only

Add `@@index([originalName(ops: raw("gin_trgm_ops"))], type: Gin)` on `File`. Generate it with the create-only migration script. Do not hand-edit the SQL to enable `pg_trgm` or to touch other indexes. Do not apply the migration from this change.

**Why:** The delta spec enumerates this index and forbids the extension exception on this migration. `pg_trgm` is already on the database from the first search migration.

## Risks / Trade-offs

- [Trigram matches short or similar file names loosely, same as room names] → Keep `MIN_SIMILARITY` and the 3-character query floor; do not add a second matching mode.
- [A private-room file row shows the stored room name `private`] → Same label message search already uses; a peer lookup is out of scope.
- [Announcement reply preview depends on the parent row] → The reply invariant is a root in the same room. A missing parent yields an empty title string rather than the reply body.
- [`extend-spotlight-search-rooms` is not archived] → This delta restates the three-group contract plus files. Archive the rooms change first so a later sync cannot replace the four-group requirements.
- [Adding `files` makes the response breaking for a strict old client] → The panel schema and Bruno collection ship in the same change. Omitted `filesLimit` still defaults, so old query strings keep working.

## Migration Plan

1. Land the schema index and the create-only migration with the API and panel contract change.
2. Deploy by the existing migrate path. The index is additive.
3. Rollback is a code revert. Leaving the GIN index in place is safe. Dropping it is a later create-only migration, not a hand edit of this one.

## Manual verification

- Search a file name of at least 3 characters and confirm Files sits under Messages.
- Confirm a chat attachment's second line is the room name and a truncated first line, and that choosing it opens that message.
- Confirm an announcement root shows its title, and a reply shows the root title while opening the reply.
- Confirm an unattached upload and a file in a room the user cannot read do not appear.
- Confirm load-more on Files leaves the other groups in place.
