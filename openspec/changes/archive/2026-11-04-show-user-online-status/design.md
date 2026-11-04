# Design: show-user-online-status

## Context

The panel already opens one cookie-authenticated Socket.IO connection on `/rooms`. Each handshake joins `user:{userId}` and can subscribe to one visible `room:{roomId}`. Redis adapter is optional and already required before API replicas scale past one. Persistence and public-status rules are in the delta specs (`user-presence`, `user-profile`, `auth-session`). Motivation: proposal.md.

`SessionService.authenticate` currently slides `idleExpiresAt` on every success, including the socket handshake. `handleDisconnect` is a no-op, so occupancy is not observed. HTTP user payloads have no availability field.

Panel identity surfaces (`PersonAvatar`, Direct rows, `RoomHeader`, message authors, mention suggestions, Spotlight people, admin users, project members, `UserMenu`) render faces and labels without a live status.

## Goals / Non-Goals

**Goals:**

- Treat Socket.IO occupancy as the online signal and PostgreSQL availability as the user preference.
- Fan out computed public status to watchers; keep raw `INVISIBLE` on the owner's personal channel and `/auth/me`.
- Disconnect sockets whose session is revoked or idle-dead without letting a quiet tab slide idle forever.
- Render one Naive-first indicator; surfaces only supply a user id.

**Non-Goals:**

- Custom away-from-keyboard detection, last-seen timestamps, or status history.
- Muting notifications for `DO_NOT_DISTURB`.
- Embedding public status on directory, search, mention, member, or admin HTTP payloads.
- A second websocket namespace or a presence Redis data model besides the existing adapter.
- Inline `@mention` tags in message HTML.

## Decisions

### Implementation overview

```mermaid
sequenceDiagram
  participant Panel
  participant Gw as Rooms gateway
  participant Presence as Presence service
  participant Sessions as Session service
  participant Db as PostgreSQL
  participant Watchers as Watcher sockets

  Panel->>Gw: handshake sid cookie
  Gw->>Sessions: authenticate slideIdle true
  Sessions->>Db: load Session
  Gw->>Gw: store userId sessionId join user:id
  Gw->>Presence: occupancy changed
  Presence->>Presence: fetchSockets user:id
  Presence-->>Watchers: presence.updated public status

  Panel->>Gw: presence.watch userIds
  Gw->>Presence: replace watch set join presence:id
  Presence-->>Panel: ack snapshot

  Note over Panel,Watchers: last socket for user closes
  Gw->>Presence: schedule 15s grace
  Presence->>Presence: fetchSockets still empty
  Presence-->>Watchers: presence.updated OFFLINE
```

```mermaid
flowchart LR
  subgraph persist [PostgreSQL]
    User["User.availability"]
    Session["Session idleExpiresAt revokedAt"]
  end
  subgraph api [API]
    Auth["PATCH /auth/me/status"]
    SessionsSvc["SessionService slide vs recheck"]
    Presence["PresenceService"]
    Gw["RoomsGateway"]
  end
  subgraph panel [Panel]
    Socket["useRealtimeSocket"]
    Coord["presence watch coordinator"]
    Store["public status map"]
    Menu["UserMenu picker"]
    Dot["PresenceIndicator"]
  end
  Auth --> User
  Auth --> Presence
  Gw --> SessionsSvc
  SessionsSvc --> Session
  Gw --> Presence
  Presence --> Gw
  Gw --> Socket
  Socket --> Coord
  Coord --> Store
  Store --> Dot
  Menu --> Auth
  Menu --> Socket
```

### 1. Occupancy is `user:{id}` socket count

Reuse the personal room every connection already joins. `PresenceService` calls `server.in(userChannel(userId)).fetchSockets()` (cluster-aware when the Redis adapter is on). A user is occupied when that list is non-empty.

Alternative: a Redis SET of socket ids per user. Rejected because it duplicates adapter state and can drift from actual sockets.

### 2. Watchers join `presence:{userId}`

`presence.watch` replaces the connection's watched ids (max 200 unique). The gateway leaves previous `presence:{id}` rooms, joins the new set, and acks a snapshot of computed public statuses. `presence.updated` emits to `presence:{userId}`. Personal `presence.self.updated` emits to `user:{userId}` with raw availability.

Alternative: broadcast every status change to all connected users. Rejected; it scales with registered users, not visible rows.

### 3. Preference writes stay on HTTP

`PATCH /auth/me/status` is a CSRF-protected cookie session write. After commit, emit self then public events. Do not accept availability over the socket; that would add a second validation surface.

Keep `PATCH /auth/me` name-only so existing profile clients cannot clear availability by omission.

### 4. Session bind and idle

Store `sessionId` on `socket.data`. Extend `SessionService` with an authenticate option that does not slide idle, used only by the 60s re-check. Handshake and HTTP keep sliding.

On `revoke` / `revokeOthers`, disconnect sockets whose `data.sessionId` matches. `fetchSockets` on `user:{id}` then filter by session id.

### 5. Grace timer is in-process

The instance that observes the last disconnect starts a 15s timer. When it fires, `fetchSockets` is checked again (other replica reconnects win). If still empty, emit `OFFLINE` unless stored availability is `INVISIBLE` (already `OFFLINE`).

If that process dies during grace, watchers recover from the next snapshot. No presence outbox.

### 6. Panel coordinator, not per-row HTTP

A module-level map holds `userId -> public status`. Surfaces register visible ids; the coordinator unions them and sends one replace-watch. `PresenceIndicator` reads the map. Account menu reads `auth.user.availability` plus `presence.self.updated`.

Naive `NBadge` on the avatar: `AVAILABLE` success, `AWAY` warning, `BUSY` and `DO_NOT_DISTURB` error, `OFFLINE` default. Accessible name is the localized status; color is not the only signal. Follow `DESIGN.md` Operate-mode rules: named Naive components, no `themeOverrides`.

### 7. Contracts

Add `userAvailabilitySchema`, `displayedPresenceSchema` (`OFFLINE` plus the four visible preferences), `updateAvailabilitySchema`, `presenceWatchSchema`, `presenceUpdatedEventSchema`, `presenceSelfUpdatedEventSchema`. Extend `realtimeEventSchema`. Add `availability` to the self `publicUserSchema` only; do not add it to `adminUserSchema`, `projectMemberSchema`, `searchPersonItemSchema`, or mention candidates.

## Risks / Trade-offs

| Risk | Mitigation |
|------|------------|
| Quiet tab would slide idle forever if socket re-check slid | Re-check never slides; idle still expires |
| Grace instance crash skips `OFFLINE` event | Snapshot on watch/reconnect is authoritative |
| Watch set > 200 on a busy admin list | Cap at 200; admin pages already page users |
| `fetchSockets` without Redis is process-local | Same constraint as room events; Redis required for replicas |
| Indicator color-only in dark theme | Accessible name plus Naive badge types, not custom colors |

## Migration Plan

1. Create-only Prisma migration for `UserAvailability` and `User.availability` (spec owns the column). Generated SQL plus Prisma default sets existing rows to `AVAILABLE`. Do not apply in this change's implementation tasks; local/dev hard-reset as specified.
2. Ship contracts, session re-check, gateway occupancy/watch, status route, Bruno.
3. Ship panel coordinator, indicator, account-menu picker, then identity surfaces.
4. Rollback: revert panel wiring first; leftover `AVAILABLE` default is harmless.

## Open Questions

None.
