# Tasks: enable-global-spotlight-search

## 1. Database and policy

- [x] 1.1 Add Prisma GIN trigram indexes on `User.name`, `User.email`, `Message.title`, and `Message.body`
- [x] 1.2 Generate the create-only migration and add only `CREATE EXTENSION IF NOT EXISTS pg_trgm;` as the documented hand-edit exception
- [x] 1.3 Document the narrow `pg_trgm` migration exception in `.cursor/rules/api.mdc`

## 2. Contracts

- [x] 2.1 Define `GET /search` query schema (`q`, `peopleLimit`, `messagesLimit`, `peopleCursor`, `messagesCursor`) with min length / max limits
- [x] 2.2 Define people and message result item schemas (ids, display/preview, room context)
- [x] 2.3 Define the grouped response schema `{ people: { items, nextCursor }, messages: { items, nextCursor } }`

## 3. API

- [x] 3.1 Implement authenticated `GET /search` controller and service
- [x] 3.2 People query: trigram match on name/email, exclude self, relevance order, opaque cursor
- [x] 3.3 Messages query: trigram match on title/body ∩ readable-room predicates from `room-access`, relevance then recency, preview mapping, opaque cursor
- [x] 3.4 Honor `peopleLimit=0` / `messagesLimit=0` to skip the unused section on per-group load-more
- [x] 3.5 Unit/integration tests for auth, short query, visibility, ranking ties, and independent cursors
- [x] 3.6 Add Bruno requests for grouped search and load-more variants

## 4. Panel

- [x] 4.1 Add search API client + query keys for grouped `GET /search`
- [x] 4.2 Replace inert shell dialog with Spotlight UI: People / Messages groups, keyboard nav, TR/EN copy
- [x] 4.3 Wire debounce (trimmed q ≥ 3), empty/short states, and per-group infinite/load-more against one endpoint
- [x] 4.4 Person select → existing `PUT /rooms/private/:userId` then navigate; message select → permalink route; close dialog

## 5. Verify

- [x] 5.1 Run lint/typecheck/tests for touched packages
- [ ] 5.2 Manually confirm Spotlight grouping, load-more, private open, and message permalink focus
