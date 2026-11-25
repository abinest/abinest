# Proposal

## Why

Signed-in teammates cannot tell whether another registered user is reachable. Directory rows, room headers, search, mentions, and admin screens show identity without a live status, so people guess from last messages. The panel already holds a cookie-authenticated Socket.IO connection; presence can reuse that channel instead of inventing a second realtime stack.

## What Changes

- Persist a user-chosen availability on `User`: `AVAILABLE`, `AWAY`, `BUSY`, `DO_NOT_DISTURB`, or `INVISIBLE`, default `AVAILABLE`. Existing rows receive that default. No `lastSeenAt` column.
- Let the signed-in user change that preference from the account menu through a dedicated `PATCH /auth/me/status`. Name updates on `PATCH /auth/me` MUST NOT change availability.
- Compute the status others see: `INVISIBLE` or no remaining authenticated socket after a 15s grace → `OFFLINE`; otherwise the stored preference. Never leak `INVISIBLE` to other callers.
- Track occupancy from existing `user:{id}` Socket.IO rooms (Redis adapter when enabled). Clients replace a watch set of visible user ids and receive a snapshot plus `presence.updated` events. Self devices receive the raw preference over the personal channel.
- Revalidate socket sessions periodically without sliding idle expiry; store `sessionId` on the socket; disconnect sockets whose session is revoked, expired, or idle-dead. Logout and password-change session revoke MUST drop those sockets immediately.
- Show computed status on every identity surface except inline message `@mention` tags: Direct rows, private-room header, group faces, message/thread authors, mention suggestions, private-user search, Spotlight people, project members, admin user list/detail, and the account trigger. Lists use an accessible status dot; headers and detail copy use localized text.
- `DO_NOT_DISTURB` is visual only. `AWAY` is manual only. Status is not an HTTP field on other users' public payloads.

Database work belongs in the delta specs: Prisma `UserAvailability` enum, required `User.availability` with default `AVAILABLE`, create-only migration, and default backfill for existing users. `design.md` is required and MUST diagram occupancy, watch, status writes, and session disconnect.

## Capabilities

### New Capabilities

- `user-presence`: persisted availability, computed public status, watch/snapshot/events, privacy of `INVISIBLE`, grace period, and the shared panel indicator contract.

### Modified Capabilities

- `user-profile`: `GET /auth/me` and self mutations expose the caller's raw availability; `PATCH /auth/me/status` updates only that field.
- `auth-session`: periodic socket reauth MUST NOT slide idle expiry; revoked or dead sessions MUST disconnect their sockets.
- `realtime-room-events`: authenticated sockets store `sessionId`, join presence occupancy, and carry presence watch plus events on the existing `/rooms` namespace.
- `panel-shell`: the account menu is the status picker and the trigger shows the caller's own preference.
- `panel-directory-shell`: Direct, room header, authors, private search, and related identity rows show computed status.
- `message-mentions`: mention suggestion users show computed status; inline body mention tags do not.
- `global-search`: Spotlight people rows show computed status.
- `admin-users`: admin list and detail show computed status without raw `INVISIBLE`.
- `project-join-link`: the project members screen shows computed status on each member row.

## Impact

- `@abinest/contracts`: availability enum, status patch schema, presence events, watch ack, displayed-status enum.
- `apps/api/prisma`: `UserAvailability` enum, `User.availability`, create-only migration with default backfill.
- `apps/api`: session lookup without idle slide, gateway occupancy/watch/reauth, status route, Bruno, tests.
- `apps/panel`: presence client/store, `PresenceIndicator`, account-menu picker, identity-surface wiring, TR/EN copy. Preserve Naive UI defaults; no `themeOverrides`.
- No new runtime dependency; Redis adapter remains optional and is required only when API replicas > 1, same as room events.
