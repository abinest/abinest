# Tasks

## 1. Schema

- [x] 1.1 Add Prisma `UserAvailability` (`AVAILABLE`, `AWAY`, `BUSY`, `DO_NOT_DISTURB`, `INVISIBLE`) and required `User.availability` with default `AVAILABLE`; add no `lastSeenAt` or presence table; run `pnpm --filter @abinest/api db:generate` and verify the generated client exposes the enum and field.
- [x] 1.2 Create the database change only through `pnpm --filter @abinest/api db:create-migration -- --name add_user_availability`; verify the SQL sets existing rows to `AVAILABLE` and makes the column `NOT NULL` with that default; do not apply it.

## 2. Contracts

- [x] 2.1 Add `userAvailabilitySchema`, `displayedPresenceSchema`, `updateAvailabilitySchema`, `presenceWatchSchema` (max 200 unique ids), watch-ack, `presence.updated`, and `presence.self.updated` in `@abinest/contracts`; extend `realtimeEventSchema`; add raw `availability` only on the self public-user schema; verify contract tests reject extra fields, `ONLINE`, oversized watches, and `availability` on admin/member/search/mention HTTP shapes.
- [x] 2.2 Export the new schemas from existing barrels and verify `pnpm --filter @abinest/contracts typecheck` passes.

## 3. Session and occupancy

- [x] 3.1 Extend session authentication with a no-slide re-check used only by periodic socket validation; verify HTTP and handshake still slide idle, a quiet re-check does not, and an idle-dead session disconnects.
- [x] 3.2 Store `userId` and `sessionId` on each authenticated `/rooms` socket, count occupancy from `user:{id}` via `fetchSockets`, and disconnect sockets whose session is revoked on logout or `revokeOthers`; verify two sockets for one user stay occupied after one close, logout drops that session's sockets, and password change drops other sessions' sockets.
- [x] 3.3 Add `PresenceService` that computes public status (`INVISIBLE` or empty occupancy after 15s grace → `OFFLINE`, else stored availability) and emits `presence.updated` to `presence:{userId}`; verify grace reconnect cancels `OFFLINE`, `INVISIBLE` never appears on that event, and `DO_NOT_DISTURB` does not change notification tests.

## 4. Status write and watch

- [x] 4.1 Add CSRF-protected `PATCH /auth/me/status` that updates only availability, returns the self public user, and after commit emits `presence.self.updated` then public `presence.updated`; verify name patch does not change availability, invalid values return `422` `VALIDATION_FAILED`, unauthenticated returns `401`, and Bruno covers success, invalid, and unauthorized.
- [x] 4.2 Implement `presence.watch` on the existing `/rooms` namespace: replace the connection's `presence:{id}` rooms, ack a snapshot (unknown ids `OFFLINE`), reject >200 unique ids without changing the previous set, and re-watch after reconnect; verify watching another user does not deliver that user's unread/directory personal events.
- [x] 4.3 Include raw `availability` on `GET /auth/me` and self name/avatar/status responses; verify admin user, project member, search person, mention candidate, and directory HTTP fixtures still omit availability and public status.

## 5. Panel presence core

- [x] 5.1 Add a presence watch coordinator and in-memory public-status map that unions visible user ids, sends one replace-watch, applies snapshots and `presence.updated`, defaults unseen ids to `OFFLINE`, and reapplies the watch after reconnect; verify unit tests cover union/replace, 200 cap at the server, duplicate events, and reconnect snapshot.
- [x] 5.2 Add `PresenceIndicator` using Naive `NBadge` on the existing avatar (`AVAILABLE` success, `AWAY` warning, `BUSY`/`DO_NOT_DISTURB` error, `OFFLINE` default) with a localized accessible name; follow `apps/panel/DESIGN.md` and Impeccable Operate-mode rules (no `themeOverrides`, no inline styles); verify light/dark compact rendering and that color is not the only signal.
- [x] 5.3 Wire the account trigger and menu status group (`AVAILABLE`, `AWAY`, `BUSY`, `DO_NOT_DISTURB`, `INVISIBLE`) to `PATCH /auth/me/status` and `presence.self.updated`; keep the menu open; busy until settle; in-flow error; success acknowledgement; add TR/EN strings; verify invisible shows Appear offline on the caller's trigger and does not leak to watchers.

## 6. Identity surfaces

- [x] 6.1 Show compact public status on Direct rows, private-user search results, private-room header (dot plus text), group header faces, and the first avatar in a chat/thread author run; register those user ids with the coordinator; verify workspace room rows and later messages in the same author run have no extra indicator.
- [x] 6.2 Show compact public status on mention user candidates and Spotlight people rows; omit it from `@everyone`, message-search rows, and inline body mention tags; verify opening/closing those surfaces adds/drops ids unless another surface still shows them.
- [x] 6.3 Show compact public status on admin user list rows, admin user detail (dot plus text), and project member rows without adding availability to those HTTP payloads; verify an `INVISIBLE` connected user renders as Offline.

## 7. Verification

- [x] 7.1 Run `pnpm lint`, `pnpm typecheck`, and `pnpm test`; fix introduced failures and verify session idle, occupancy, watch privacy, status persistence, and existing room-event tests still pass.
- [x] 7.2 Run `pnpm build` and verify contracts, Prisma generation, Nest compilation, and the panel bundle succeed without applying the migration.
- [ ] 7.3 Manually verify wide and narrow viewports in both themes: account-menu status writes, Direct/header/author/search/mention/Spotlight/admin/members indicators, 15s grace, second-tab occupancy, logout/password-change socket drop, and that inline `@mention` tags stay undecorated.
