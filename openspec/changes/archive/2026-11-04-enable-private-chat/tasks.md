# Tasks

## 1. Shared contracts

- [x] 1.1 Add the trimmed 2–120 character private-user search query, public user-plus-optional-room response, and path-parameter schemas in `@abinest/contracts`; add schema tests for valid search, bounds, exact response parsing, and null/existing room values, and verify the contract tests pass.
- [x] 1.2 Replace the body-based private-room open contract with `PUT /rooms/private/:userId` no-body usage and remove experimental candidate, peer-lookup, and first-message contracts; verify package exports compile and no removed contract import remains.

## 2. Private-room API

- [x] 2.1 Expose authenticated `GET /rooms/private?search=` and `PUT /rooms/private/:userId` routes, remove the old body-based `POST /rooms/private` and experimental private-chat routes, and add controller tests that verify request validation, response envelopes, and `401` behavior.
- [x] 2.2 Implement bounded user search with exact-id precedence, caller exclusion, case-insensitive name/email matching, stable ordering, batched exact-pair room lookup, hidden-room inclusion, and deterministic historical-duplicate choice; verify service tests cover every search branch and prove the read path performs no writes.
- [x] 2.3 Implement idempotent private-room open in a narrow transaction with canonical user-row `FOR UPDATE` locks, post-lock room resolution, asymmetric new participant visibility, and caller-only restoration; verify tests cover first open, reopen, reverse open, self target, unknown target, preserved peer/read state, and deterministic duplicate reuse.
- [x] 2.4 Add a PostgreSQL-backed concurrency test that starts A→B and B→A opens together and verifies both calls return one room with exactly two participant rows.
- [x] 2.5 Order private directory items by `Room.updatedAt DESC, Room.id DESC` without changing workspace or group ordering, and verify directory tests cover activity ordering, hidden-row behavior, and deterministic ties.

## 3. Message activation and realtime

- [x] 3.1 Clear both private participants' `hiddenAt` values inside the existing message-create transaction while preserving read cursors and group behavior; verify message tests cover first message, one/both hidden participants, quote creation, mention handling, group messages, and rollback with unchanged hidden state.
- [x] 3.2 Publish post-commit `directory.changed` to the caller after private-room creation or restoration, but not to a newly hidden peer or for an already-visible reuse; verify realtime tests assert recipients and no event on rollback.
- [x] 3.3 Publish `directory.changed` to both participants after every committed private message before existing message/unread fan-out, and verify tests cover first-message reveal, later activity reordering, event order, unchanged payload contracts, and rollback silence.

## 4. Panel Direct launcher

- [x] 4.1 Add typed panel API-client methods for private-user search and idempotent room open, remove calls and types for superseded private-chat endpoints, and verify client tests parse null/existing room results plus normalized API errors.
- [x] 4.2 Keep the Direct heading and accessible add control visible with an empty room list, and implement the private-user search surface with the two-character threshold, identity details, pending/empty/retryable-error states, and stale-response protection; verify component tests cover each state and out-of-order responses.
- [x] 4.3 Wire result selection to one deduplicated `PUT`, localized success/error feedback, standard room navigation, popover closure, and narrow directory-drawer closure; verify tests cover both existing hidden rooms and users with no room.
- [x] 4.4 Reuse the existing room-id-keyed outbox and server-provided Direct order after selection, with no `/dm` draft route or peer-keyed queue; verify integration tests cover draft persistence, rapid sends, reload recovery, and retry in the selected private room.
- [x] 4.5 Add all private-search, open, empty, pending, and error strings to both English and Turkish locale files, and verify locale parity checks pass with no hard-coded user-facing text.

## 5. Private composer behavior

- [x] 5.1 Pass room-kind context into the compact composer and disable mention suggestion activation, candidate requests, and mention insertion controls only for `PRIVATE`, while retaining mention node parsing and serialization; verify editor tests show private `@` stays text and non-private mention behavior is unchanged.
- [x] 5.2 Preserve existing recognized mention tokens when a private message enters and leaves edit mode and keep shared stored-message rendering unchanged; verify round-trip and renderer tests cover user and `@everyone` tokens.

## 6. API examples and cleanup

- [x] 6.1 Replace obsolete Bruno private-room requests with search, idempotent open, hidden-clear, and standard message examples, and verify the collection references only supported private-chat endpoints.
- [x] 6.2 Remove superseded private-draft views, candidate DTOs, and dead imports left by earlier experiments, and verify repository search finds no `/candidates`, `/with`, private first-message endpoint, `/dm` route, or peer-keyed outbox implementation.
- [x] 6.3 Confirm the implementation introduces no Prisma schema edit, migration, backfill, or duplicate-room cleanup, and verify the final diff contains none of those database changes.

## 7. End-to-end verification

- [x] 7.1 Add or update an end-to-end flow covering search → select → initiator-only empty room → first message → peer directory visibility → normal room send/retry, and verify the scenario passes against PostgreSQL.
- [x] 7.2 Run root `pnpm lint`, `pnpm typecheck`, and `pnpm test`, fix regressions within this change, and record all three commands passing.
- [x] 7.3 Run root `pnpm build` and `openspec validate enable-private-chat --strict`, and verify both complete successfully before requesting review.
