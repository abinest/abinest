# Design

## Context

Messages are created and listed over HTTP today; the panel updates its TanStack Query cache only with its own create response. `RoomParticipant` exists only on `PRIVATE` and `GROUP` rooms; workspace rooms have no participant row, and the existing mark-read rejects those rooms. Room visibility is decided by `loadVisibleRoom`, through project membership or direct participation. Messages cannot be changed.

There is no Socket.IO dependency in the API or the panel. Redis is used only when the notification feature is enabled; the production Swarm definition runs the API as a single replica today. Same-origin `/api/v1` HTTP traffic goes through the nginx and Vite proxies. The persistent schema fields and migration rules are defined in the delta specs (`room-messages`, `workspace-rooms`). See proposal.md.

## Goals / Non-Goals

**Goals:**

- Make the WebSocket a low-latency carrier of persistent PostgreSQL state, not a data source.
- Keep message order and the read cursor deterministic, independent of clock precision.
- Separate the active room's message payload from background room badge updates.
- Keep the read cursor on `RoomParticipant` for all room kinds.
- Keep writes on HTTP and publish the live event after a successful commit.

**Non-Goals:**

- Message editing, deletion, typing indicator, presence, or a delivery/read-receipt user list.
- Workspace or room-level ACLs, an access management model, live `access.revoked` events.
- Sending push notifications or operating system notifications.
- Keeping a separate unread cursor per thread; the badge is a message count at room level.
- A transactional outbox table or a background dispatcher.
- Backfilling existing data; a hard DB reset is enough in development/local environments.

## Decisions

### Implementation overview

```mermaid
sequenceDiagram
  participant Panel
  participant HttpApi as HTTP API
  participant Db as PostgreSQL
  participant Gateway as Rooms gateway
  participant Other as Other clients

  Panel->>HttpApi: POST /rooms/:id/messages
  HttpApi->>Db: tx: bump sequence, insert Message
  Db-->>HttpApi: committed
  HttpApi->>Gateway: emit message.created + room.unread.updated
  HttpApi-->>Panel: Message (sequence)
  Gateway-->>Panel: message.created (if subscribed)
  Gateway-->>Other: room.unread.updated (user channel)
  Panel->>HttpApi: PATCH /rooms/:id/read {throughSequence}
  HttpApi->>Db: max(lastReadSequence)
  HttpApi->>Gateway: room.read.updated
  Gateway-->>Other: room.read.updated
```

```mermaid
flowchart LR
  subgraph persist [PostgreSQL]
    Room["Room.lastMessageSequence"]
    Message["Message.sequence / lastActivityAt"]
    Participant["RoomParticipant.lastReadSequence"]
  end
  subgraph api [API]
    Messages["MessagesService"]
    Rooms["RoomsService mark-read / directory"]
    Gw["Rooms gateway"]
  end
  subgraph panel [Panel]
    Socket["Socket composable"]
    Cache["TanStack Query caches"]
    Badge["Directory badges"]
  end
  Messages --> Room
  Messages --> Message
  Messages -->|"after commit"| Gw
  Rooms --> Participant
  Rooms -->|"after commit"| Gw
  Gw --> Socket
  Socket --> Cache
  Socket --> Badge
  Rooms --> Badge
```

### Why write over HTTP, fan-out over WebSocket

Message creation stays on `POST /rooms/:id/messages`. The HTTP write path uses the same contract as the Zod DTO, problem+json errors, Bruno, session/guard and the Prisma transaction. The WebSocket carries only fan-out: `message.created` / unread / read to connected clients. Moving the write to WS would open a second validation/auth surface; without an HTTP response, the client's optimistic/error flow would also be weaker. A missed live event is recovered with reconnect + directory.

### Commit-then-emit (no outbox)

Message create writes the sequence + message in a single transaction. If the commit succeeds, the gateway emits; on rollback or exception there is no emit. There is no separate `RealtimeOutbox` table. If the process dies between commit and emit, a live event can be missed; the panel returns to authoritative state through reconnect/directory. The client dedupes the HTTP response and the WS event by `message.id`.

### Room order and read state

Schema fields, unique/indexes and cascade rules are in the `room-messages` and `workspace-rooms` delta specs. There is no separate `RoomReadState` table; the cursor is `RoomParticipant.lastReadSequence`.

For workspace `ANNOUNCEMENT`/`CHAT` rooms, a cursor-only participant row is written for every project member (`MEMBER`, no hide). The directory does not expose the participant list on workspace rooms. Visibility stays with project membership.

Unread is derived with a bulk query on `sequence > lastReadSequence AND authorId != userId`; no second counter is stored.

### When a participant row is created

- On project membership acceptance, for existing workspace rooms: `lastReadSequence = room.lastMessageSequence`.
- New workspace room: `lastReadSequence = 0` for existing members.
- Private/group create/add: the room's current sequence.
- It cascades when the membership/participant is deleted; there is no live revocation event.

### Message, emit and socket

The announcement root list is ordered `(lastActivityAt desc, id desc)`. A reply updates only the root's `lastActivityAt`.

Recipients: workspace → project members; private/group → participants. After the emit, absolute unread/read events go to the `user:{id}` channel.

The gateway is `/rooms` + `/socket.io`. The handshake uses `auth.token`. The socket joins only the `user:{userId}` channel; the active room joins `room:{roomId}` through `room.subscribe` after `loadVisibleRoom`.

`PATCH /rooms/:id/read` takes an optional `throughSequence`; it is a monotonic max upsert. The panel sends a debounced mark-read only while the route is active and the document is visible.

### Panel cache and reconnect

- `message.created` → infinite query (id dedupe); reply + thread reorder.
- `room.unread.updated` / `room.read.updated` → directory room row.
- reconnect → directory refetch + re-subscribe the active room + message invalidate.

### Proxy and multiple instances

`WS_BASE_URL` is optional (same-origin). Vite/nginx `/socket.io` upgrade. Multiple replicas: `REALTIME_REDIS_ENABLED` + `REDIS_URL` (so that an emit reaches the sockets of all instances).

## Risks / Trade-offs

- [Emit after commit can be missed] → Reconnect + directory are authoritative; badge/messages recover over HTTP.
- [Many personal unread events in a large project] → Bulk count; only the room id + a number.
- [Number of workspace participant rows] → Accepted for the cursor; the directory does not expose them.
- [Sequence is a hotspot on the room row] → Short tx + unique `(roomId, sequence)`.
- [Stale socket token] → `exp` closes it; refresh + reconnect.

## Migration Plan

The schema definition is in the delta specs. Order of implementation:

1. Generate a create-only migration (`db:create-migration`); no hand-editing, no migrate apply. If the Outbox/RoomReadState does not exist, it is not added; if it does, it is removed.
2. Local/dev: DB hard reset (no backfill).
3. API/contracts/panel in the same release.
4. Redis adapter before replicas > 1.

Rollback: the panel can return to HTTP; the migration is not reverted.
