# Design: extend-spotlight-search-rooms

## Context

See proposal.md for motivation. `GET /search` already returns `people` and `messages` with independent seek cursors. Spotlight always waits on `PUT /rooms/private/:userId` for people. `GET /rooms/private?search=` already resolves the caller’s existing `PRIVATE` room per peer, including hidden rooms, without writes. `PATCH /rooms/:id/hidden` already unhides a `PRIVATE` or `GROUP` participant. `pg_trgm` and GIN indexes exist on users and messages; `Room.name` has none. Readable-room SQL in `SearchService.searchMessages` is the visibility contract rooms search must reuse.

## Goals / Non-Goals

**Goals:**

- One grouped `GET /search` response with `people`, `rooms`, and `messages`.
- People hits carry `privateRoomId` so Spotlight can navigate without a second lookup.
- Rooms hits are named, readable `ANNOUNCEMENT` / `CHAT` / `GROUP` rows with `archivedAt`.
- Immediate navigation when a room id is known; background restore/unhide through existing write endpoints.
- GIN trigram index on `Room.name` only; no Prisma field drift.

**Non-Goals:**

- Searching rooms by participant name, workspace name, or slug.
- Putting `PRIVATE` rooms in the rooms group.
- Returning `hiddenAt` or full room objects on search hits.
- Changing `PUT /rooms/private/:userId` or `PATCH /rooms/:id/hidden` semantics.
- Unhiding a room because a message hit was selected.
- Repeating the `CREATE EXTENSION pg_trgm` migration exception.

## Decisions

### 1. Three groups on the same endpoint

Extend the existing query with `roomsLimit` / `roomsCursor`, default and max matching people/messages (`SEARCH_DEFAULT_GROUP_LIMIT` / `SEARCH_MAX_GROUP_LIMIT`). Empty sibling groups on load-more stay `{ items: [], nextCursor: null }` when that group’s limit is 0.

**Why:** Spotlight already merges one grouped response. A sibling `/search/rooms` would force a second query key and duplicate auth/query plumbing.

**Alternative:** Separate rooms route. Rejected; pagination and debounce stay simpler on one contract.

### 2. People `privateRoomId` after the people page

Keep the people trigram query as-is (users only). After paging, batch-load existing `PRIVATE` rooms for those peer ids with the same unordered-pair + `updatedAt` desc / `id` desc rule as `RoomsService.loadPrivateRoomsForPeers`. Map missing peers to `null`. Do not restore `hiddenAt` in search.

**Why:** One extra keyed lookup on ≤20 ids is cheaper than a lateral join in the ranked people SQL, and it reuses the proven duplicate-room rule.

**Alternative:** SQL `LATERAL` in the people query. Rejected unless the extra round trip shows up in tests; the pair-resolution rule is easier to share in application code.

### 3. Rooms query: name trigram ∩ readable kinds

Query `rooms` where `kind IN ('ANNOUNCEMENT','CHAT','GROUP')` and `similarity(name, q)` exceeds the existing `MIN_SIMILARITY`. Apply the same membership / participant predicates as message search (workspace membership for announcement/chat, `RoomParticipant` for group). Do not filter `archivedAt` or group `hiddenAt`. Rank by score desc, `id` asc. Cursor shape matches people: `{ kind: "rooms", score, id, q }`.

**Why:** `PRIVATE` stored name is the constant `"private"`; the useful DM identity is the peer, already in people. Including PRIVATE in rooms would duplicate people rows.

### 4. Room hit is `{ id, name, kind, archivedAt }`

No project/workspace path, unread, or `hiddenAt`. Spotlight labels from `name`, icons from `kind` (reuse directory kind icons), archive affordance from `archivedAt != null`.

**Why:** Specs require only those fields. Adding `hiddenAt` would let the client skip unhide, but the user chose a small hit plus always-on background unhide for `GROUP`.

### 5. Navigation: known id is sync; restore is async

```mermaid
sequenceDiagram
  participant UI as Spotlight
  participant API as GET /search
  participant Open as PUT /rooms/private/:userId
  participant Hide as PATCH /rooms/:id/hidden
  participant Router as Vue Router

  UI->>API: q, three limits
  API-->>UI: people, rooms, messages

  alt person with privateRoomId
    UI->>Router: /rooms/:privateRoomId
    UI->>Open: background restore
    Open-->>UI: invalidate directory
  else person without privateRoomId
    UI->>Open: wait
    Open-->>UI: room.id
    UI->>Router: /rooms/:id
  else GROUP room
    UI->>Router: /rooms/:roomId
    UI->>Hide: hidden false
    Hide-->>UI: invalidate directory
  else ANNOUNCEMENT or CHAT room
    UI->>Router: /rooms/:roomId
  else message
    UI->>Router: /rooms/:roomId/messages/:messageId
  end
```

- Existing DM: close dialog, navigate, fire `openPrivate` without awaiting. No success toast. On failure, toast the error; stay on the room.
- Missing DM: keep the current pending mutation, success toast, then navigate.
- `GROUP`: navigate, then `PATCH .../hidden { hidden: false }` even if already visible (idempotent). Do not call this for `ANNOUNCEMENT` / `CHAT` (`markHidden` asserts direct rooms).
- Message select unchanged: no unhide.

**Why:** Search stays read-only. Restore still uses the endpoints that own hidden state. Background `openPrivate` on an already-visible DM is a no-op besides returning the room.

**Alternative:** Navigate-only and skip restore. Rejected; hidden DMs/groups would open but stay absent from the directory.

### 6. `Room.name` GIN index via create-only migration

Add `@@index([name(ops: raw("gin_trgm_ops"))], type: Gin)` on `Room`. Generate with `pnpm --filter @abinest/api db:create-migration`. Do not hand-edit SQL. Do not add `CREATE EXTENSION`.

Database contract lives in the `global-search` delta spec; this section only describes how the migration is produced.

### 7. Panel Operate-mode Spotlight

Keep Naive `NModal` / `NButton` / `NFlex` / `NTag` / `NIcon`. Insert a Rooms group between People and Messages. Keyboard `rows` order: people, then rooms, then messages. Load-more zeros the other two limits. Use Lucide `ArchiveIcon` on archived rows, named with the existing archived locale string. Add `nav.searchRooms`. Add `roomsApi.markHidden`. Invalidate `queryKeys.directory` after background restore/unhide.

## Risks / Trade-offs

| Risk | Mitigation |
|------|------------|
| Background `openPrivate` fails after navigation | Toast the mapped error; leave the user on the room; retry is the existing Direct open |
| Always unhiding GROUP writes on every select | Idempotent `hidden: false`; skip workspace kinds |
| Rooms named like people create two hits | Intended: person vs named room; PRIVATE stays out of rooms |
| Trigram on short room names | Same `MIN_SIMILARITY` and limits as people |
| Duplicate historical PRIVATE rooms | Same `updatedAt` / `id` rule as private-user search |
| Contract break for existing Spotlight client | Ship contracts, API, Bruno, and panel together in this change |

## Migration Plan

1. Create-only `Room.name` GIN migration (no extension line).
2. Contracts + search service + tests + Bruno.
3. Panel Spotlight groups, navigation, `markHidden`, archive icon, locales.
4. Deploy API before or with panel; old panel would fail response parse if shipped against the new contract, so they go together.

Rollback: revert panel first, then API/contracts. The `Room.name` index can remain.

## Open Questions

None.
