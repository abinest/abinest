# Design: enable-global-spotlight-search

## Context

The authenticated shell already exposes a search control and `Command/Ctrl+K` dialog, but the dialog is intentionally inert. Users need one Spotlight-style surface that finds registered people and every message they are currently authorized to read.

Existing building blocks:

- Private rooms open through `PUT /rooms/private/:userId`.
- Message permalinks already live at `/rooms/:roomId/messages/:messageId`.
- Room visibility is encoded in `room-access.ts` and must stay the single source of truth for readable rooms.

This change adds one authenticated search endpoint that returns related people and messages together. The panel Spotlight groups those sections and paginates each independently through the same endpoint.

## Goals / Non-Goals

**Goals:**

- One `GET /search` response that includes related people and messages for Spotlight grouping.
- Fuzzy people and message search after a trimmed query reaches 3 characters.
- Authorization-safe message results across every currently readable room, including archived workspace rooms and hidden private/group rooms.
- Relevance-first ranking with deterministic tie-breakers; messages prefer newer rows when scores tie.
- Independent per-group load-more through opaque cursors on the same endpoint.
- Narrow database change: enable `pg_trgm` and add GIN trigram indexes only.

**Non-Goals:**

- Full-text search (`tsvector` / `ts_rank`).
- Search history, recent queries, or a dedicated full-page search screen.
- Cross-tenant search, attachment/OCR search, or searching deleted/soft-deleted content beyond current room readability rules.
- Changing private-room open semantics or message permalink focus behavior.

## Decisions

### 1. One grouped endpoint, two result sections

Use a single authenticated route:

```http
GET /search?q=&peopleLimit=&messagesLimit=&peopleCursor=&messagesCursor=
```

Response shape (contracts Zod):

```ts
{
  people: {
    items: PersonSearchItem[];
    nextCursor: string | null;
  };
  messages: {
    items: MessageSearchItem[];
    nextCursor: string | null;
  };
}
```

Spotlight renders `People` and `Messages` groups from that payload. “Load more” inside a group re-requests `GET /search` with that group’s cursor and keeps the other group’s cursor unset (or unchanged) so only the requested page advances.

**Why:** One network surface and one contract for the dialog, while still allowing independent group pagination. Two sibling routes would force the panel to synchronize two query keys for one modal.

### 2. Trigram fuzzy search only

Use PostgreSQL `pg_trgm` similarity / `%` matching on:

- people: `User.name`, `User.email`
- messages: `Message.title`, `Message.body`

No `tsvector`, no generated search columns, no backfill. Ranking uses trigram similarity; ties use stable ids and, for messages, `createdAt DESC`.

### 3. Room visibility stays SQL-aligned with `room-access.ts`

Message search joins rooms and applies the same readable-room predicates used elsewhere (membership, workspace archive rules, private/group hidden rules). Search must not invent a second visibility model.

### 4. Pagination: opaque signed seek cursors per group

Each group carries its own opaque `nextCursor`. Cursors encode seek keys (score, ids, timestamps as needed) and are signed/validated server-side. Invalid or foreign cursors yield empty items for that group (or a 400 if the contract prefers hard fail — prefer empty page for UX stability unless existing API patterns mandate 400).

`peopleLimit` / `messagesLimit` are independent and capped (default small, e.g. 8–10; hard max documented in contracts).

When only one cursor is supplied (load more for one group), the service still returns both groups: the paged group advances; the other group returns an empty `items` array and `nextCursor: null` (or echoes “unchanged” — prefer empty sibling to avoid duplicate rows in client caches). Panel infinite queries merge only the requested group.

### 5. Person select → private room

Selecting a person calls the existing `PUT /rooms/private/:userId`, then navigates to the returned room. Do not create a parallel “open DM” path.

### 6. Message select → permalink

Selecting a message navigates to `/rooms/:roomId/messages/:messageId` and closes the dialog. Rely on existing RoomView focus behavior for streams, announcement roots, and replies.

### 7. Migration policy exception

Prisma 7 create-only migrations cannot express `CREATE EXTENSION`. Document a one-line exception in `.cursor/rules/api.mdc`:

- Allowed hand edit: `CREATE EXTENSION IF NOT EXISTS pg_trgm;` at the top of the generated migration that creates the trigram GIN indexes.
- No other hand edits, no data SQL, no schema drift outside generated index SQL.

### 8. Preview and privacy

Message results return a short body preview (truncated/sanitized for display), room id/name/type context, author summary, and ids needed for navigation. Do not return full bodies or content from rooms the caller cannot read.

People results omit the current user and return only fields needed to identify and open a private room (id, display name, email as already used in directory-style UIs).

## Flows

```text
Panel Spotlight
  └─ debounce trimmed q (>= 3)
       └─ GET /search?q=...
            ├─ people section (trigram on users)
            └─ messages section (trigram on messages ∩ readable rooms)
                 └─ map + cursors
                      └─ UI groups: People | Messages
                           ├─ person → PUT /rooms/private/:userId → navigate
                           └─ message → /rooms/:id/messages/:id
```

Load more (people):

```text
GET /search?q=...&peopleCursor=<opaque>&messagesLimit=0
  → people.items appended; messages.items ignored/empty
```

Load more (messages): symmetric with `messagesCursor` and `peopleLimit=0`.

## Risks / Trade-offs

| Risk | Mitigation |
|------|------------|
| Large message tables + trigram | GIN indexes; strict limits; seek cursors; monitor slow queries |
| Dual-group response on load-more wastes work | Allow `peopleLimit=0` / `messagesLimit=0` to skip that section’s query |
| Cursor tampering | Sign/opaque encode; reject invalid |
| Visibility drift vs room-access | Share SQL helpers/predicates with rooms module tests |
| Extension not present in some envs | `IF NOT EXISTS`; document ops prerequisite for managed Postgres |

## Migration Plan

1. Add `pg_trgm` + GIN indexes migration (with documented extension line).
2. Ship contracts + `GET /search` + tests.
3. Wire panel Spotlight against the grouped response.
4. Remove inert “search does nothing” UX for queries ≥ 3 chars; keep short-query inert behavior.

Rollback: feature-flag or revert panel wiring first; indexes/extension can remain harmlessly.

## Open Questions

None blocking. Limit defaults and max values will be fixed in contracts during implementation.
