# Proposal

## Why

The authenticated shell already exposes a search control and `Command/Ctrl+K` dialog, but the dialog is intentionally inert and cannot help users find people or messages. Users need one fast, keyboard-friendly Spotlight-style surface that searches registered people and every message they are currently authorized to read without exposing inaccessible room content.

## What Changes

- Replace the inert shell search dialog with a responsive, localized Spotlight-style search experience that starts after a trimmed query reaches 3 characters.
- Add one authenticated search API that returns related people and messages together in one response, with independent cursor pages so Spotlight can group and paginate them separately.
- Search all other registered users by fuzzy name or email match. Selecting a person opens or reuses the existing private room through the current idempotent private-room operation and navigates to it.
- Search message title and body by PostgreSQL trigram similarity. Return only messages from rooms the caller can currently read, including readable archived workspace rooms and readable hidden private/group rooms.
- Rank people and messages by fuzzy relevance with deterministic tie-breakers; message ties prefer newer messages. Return bounded previews and room context rather than full message bodies in search results.
- Selecting a message closes the dialog and opens the existing `/rooms/:roomId/messages/:messageId` permalink so streams, announcement roots, and announcement replies use the established focus behavior.
- Add PostgreSQL `pg_trgm` and GIN trigram indexes for `User.name`, `User.email`, `Message.title`, and `Message.body`. No model field, enum, relation, uniqueness constraint, nullability, default, cascade, stored row, or backfill changes.
- Introduce one narrow migration-policy exception that permits only `CREATE EXTENSION IF NOT EXISTS pg_trgm;` to be added to the create-only generated migration; every other hand edit remains forbidden.
- Keep full-text search, search history, recent-query suggestions, and a dedicated full-page search screen outside this change.

The implementation crosses the shell, API, database, and authorization boundaries, so `design.md` is required and must diagram the query, access filtering, pagination, private-room open, and message-permalink flows.

## Capabilities

### New Capabilities

- `global-search`: Authenticated fuzzy people/message search through one grouped response, authorization-safe result shaping, relevance pagination, and the PostgreSQL trigram database contract.

### Modified Capabilities

- `panel-directory-shell`: The existing inert shell dialog becomes an interactive Spotlight-style result surface with keyboard navigation, grouped pagination, and person/message navigation behavior.

## Impact

- `@abinest/contracts`: strict search query, opaque group cursors, people/message result schemas, preview, room context, and a single grouped response schema.
- `apps/api`: a search controller/service, parameterized trigram queries, room-access predicates, result mapping, unit/integration tests, and Bruno requests.
- `apps/api/prisma/schema.prisma`: four GIN trigram indexes; no persisted columns or relations.
- `apps/api/prisma/migrations`: one create-only migration enabling `pg_trgm` and creating the generated indexes; no data backfill.
- `apps/panel`: search API/query keys, a focused Spotlight component, keyboard interaction, group infinite queries against one endpoint, private-room mutation integration, permalink navigation, and TR/EN text.
- `.cursor/rules/api.mdc`: a narrow documented exception for the single PostgreSQL extension-enablement statement required by Prisma 7.
