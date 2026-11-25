# Proposal

## Why

Spotlight already finds people and messages, but selecting a person always waits on `PUT /rooms/private/:userId`, and rooms themselves never appear as a destination. Users need one search response that can open an existing DM immediately, list readable named rooms between people and messages, and still restore hidden rooms without blocking navigation.

## What Changes

- **BREAKING**: Extend `GET /search` with a third `rooms` group and independent `roomsLimit` / `roomsCursor` pagination. Short queries still return empty groups without running fuzzy search.
- **BREAKING**: Each people item includes `privateRoomId` (`string | null`) for the caller’s existing `PRIVATE` room with that user, including a hidden room. Search remains read-only and MUST NOT create or restore rooms.
- Add a rooms group of readable `ANNOUNCEMENT`, `CHAT`, and `GROUP` rooms whose `Room.name` fuzzy-matches the query. `PRIVATE` rooms MUST NOT appear in rooms; they stay in people via `privateRoomId`.
- Room hits include `id`, `name`, `kind`, and `archivedAt`. Archived workspace rooms and hidden group rooms remain searchable under the same readable-room rules as message search.
- Spotlight renders People → Rooms → Messages. Selecting a person with `privateRoomId` navigates immediately and restores hidden state asynchronously through the existing private-room open. Selecting a person without a room still waits on that open. Selecting a room navigates immediately; a `GROUP` hit also unhides asynchronously through the existing hidden endpoint. Selecting a message still opens the permalink.
- Archived room rows show an archive icon from `archivedAt`.
- Add a GIN trigram index on `Room.name`. No model fields, enums, relations, uniqueness constraints, nullability, defaults, cascades, stored search columns, or data backfills. `pg_trgm` is already enabled; this migration MUST NOT repeat the extension exception.
- The delta specs MUST enumerate the `Room.name` index. `design.md` is required and MUST diagram the three-group search, person navigation, and async restore/unhide flows.

## Capabilities

### New Capabilities

- None

### Modified Capabilities

- `global-search`: Three-group search response, people `privateRoomId`, rooms results and pagination, and the `Room.name` trigram index.
- `panel-directory-shell`: Spotlight group order, room rows with archive icon, immediate navigation when a room id is known, and async hidden restore for existing DMs and group rooms.

## Impact

- `@abinest/contracts`: `roomsLimit` / `roomsCursor`, `rooms` page, people `privateRoomId`, room hit `{ id, name, kind, archivedAt }`.
- `apps/api`: people lookup of existing private rooms, rooms trigram query with readable-room predicates, rooms cursors, tests, Bruno.
- `apps/api/prisma/schema.prisma` and one create-only migration: GIN trigram index on `Room.name` only.
- `apps/panel`: Spotlight People / Rooms / Messages, archive icon, immediate navigate plus async restore/unhide, `roomsApi.markHidden`, TR/EN copy.
