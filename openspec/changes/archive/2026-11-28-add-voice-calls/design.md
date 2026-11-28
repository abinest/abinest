# Design

## Context

See proposal.md for motivation and specs/ for the behavior contract. This section covers only what shapes the implementation.

- Realtime runs on one Socket.IO namespace, `/rooms` (`apps/api/src/realtime/rooms.gateway.ts`). Each connection joins `user:<id>`, and `RealtimePublisher.emitToUser` already fans personal events out to every tab. With `REALTIME_REDIS_ENABLED`, the Redis adapter makes that fan-out cluster-wide. The panel parses every event through `realtimeEventSchema` (`useRealtimeSocket.ts`) and drops unknown types, so `call.updated` must join that union.
- Writes happen over HTTP with a CSRF double-submit (`CsrfGuard`, a global `APP_GUARD` that runs even for `@Public()` routes). Events go over the socket. Calls follow the same split.
- `writeSystemMessage` (`apps/api/src/rooms/room-system-messages.ts`) increments the room sequence and writes a `SYSTEM` message inside the caller's transaction. Today it maps the result with a hard-coded `"GROUP"` room kind.
- The API can run as several replicas, and process-local timers are not authoritative (presence already notes this). Any rule that must hold across replicas has to be enforced in Postgres.
- `NestFactory.create` is called without `rawBody`, and only JSON and urlencoded bodies are parsed. LiveKit posts webhooks as `application/webhook+json` and signs a SHA-256 of the raw body.
- The panel nginx template resolves `proxy_pass` hosts at startup. A static `proxy_pass http://livekit:7880` would stop the panel from booting when the `calls` profile is off.

## Goals / Non-Goals

**Goals:**
- One call model and one set of transitions that a later group-call change can extend by adding participants, without a schema rewrite.
- Every transition is atomic across replicas, with no raw SQL.
- The media path never goes through the NestJS process.

**Non-Goals:**
- Rejoining a call after a page reload. A reload ends a 1:1 call (spec: "Only the tab that unloaded during a call hangs it up").
- Call quality metrics, TURN tuning beyond LiveKit's embedded defaults, and multi-node LiveKit.
- A ringing timeout configurable by admins. It is a constant, 30 seconds.

## Decisions

### D1. LiveKit as the media layer; our server owns signaling
LiveKit (self-hosted, Apache 2.0) carries the audio and ships embedded TURN. Ringing, accept, decline, busy and call history stay in abinest, on the existing socket and in Postgres. LiveKit only knows the media room `call_<callId>`.

Alternatives considered: P2P WebRTC with coturn is lighter for 1:1, but group calls would need a media rewrite. mediasoup is a library, not a server, so it means more code to own. Jitsi is a whole application and is hard to embed.

```mermaid
flowchart LR
  subgraph Browser
    P[Panel SPA]
  end
  subgraph Host
    N[panel nginx :8080]
    A[api :3000<br/>CallsModule]
    L[livekit :7880<br/>profile calls]
    DB[(Postgres<br/>calls / call_participants)]
  end
  P -- HTTPS /api --> N --> A
  P -- WSS /socket.io<br/>call.updated --> N
  P -- WSS /livekit/ signaling --> N --> L
  P -- UDP 7882 / TCP 7881 media --> L
  A -- RoomService listRooms<br/>LIVEKIT_URL --> L
  L -- webhook POST<br/>/api/v1/calls/livekit/webhook --> A
  A --> DB
```

### D2. One `CallsModule` in `apps/api/src/calls/`
- `calls.controller.ts`: `GET /calls/config`, `GET /calls/live`, `POST /calls/:id/accept|decline|hangup`. Start lives at `POST /rooms/:roomId/calls` in the same controller, using an explicit full path.
- `calls-webhook.controller.ts`: `@Public()` and the new `@SkipCsrf()`, raw body.
- `calls.service.ts`: every transition (`start`, `accept`, `decline`, `hangup`, `timeout`, `mediaLeft`, `mediaRoomGone`) goes through one private `endCall(tx, call, outcome, actor)`, which writes the system message, clears `hiddenAt` and returns the post-commit effects.
- `livekit.client.ts`: wraps `livekit-server-sdk` (`AccessToken`, `RoomServiceClient`, `WebhookReceiver`) behind an injection token, so tests can stub it.
- `call-sweeper.service.ts`: the ringing timeout and ghost-call sweeps.
- `calls.mapper.ts`: Prisma to the contract `CallView`.

The module always loads. When calls are disabled, the service throws `CALLS_DISABLED` and the sweeper does not start its intervals. The `livekit-server-sdk` client is built lazily, only when calls are enabled. This follows the "feature env vars are required only when the feature uses them" rule.

### D3. Atomic transitions through conditional `updateMany`, live uniqueness through nullable unique columns
Each transition runs in an interactive transaction and starts with
`tx.call.updateMany({ where: { id, status: <expected> }, data: {...} })`. A `count` of 0 means another replica or request won, and the transition maps to `CALL_NOT_RINGING` (or a no-op for timeouts and webhooks). Under Postgres READ COMMITTED, the second writer blocks on the row lock, then re-checks the `where` and matches nothing. This gives first-accept-wins without `SELECT ... FOR UPDATE`.

Two invariants hold across replicas: one live call per room, and one joined call per user. A partial unique index would need raw SQL that Prisma cannot express, so we use nullable unique columns instead. `Call.liveRoomId` holds `roomId` while the call is live, and `CallParticipant.liveUserId` holds `userId` while the participant is `JOINED`. Postgres allows many NULLs under a unique index, so ended rows never collide. A `P2002` on `liveRoomId` maps to `CALL_IN_PROGRESS`, and on `liveUserId` to `CALL_BUSY`. Alternative considered: a pre-check `findFirst`. It races between replicas.

```mermaid
stateDiagram-v2
  [*] --> RINGING: start (caller JOINED, callee RINGING)
  RINGING --> ACTIVE: accept (first wins)
  RINGING --> ENDED: decline -> DECLINED
  RINGING --> ENDED: caller hangup / caller media left -> CANCELLED
  RINGING --> ENDED: ringExpiresAt passed -> MISSED
  ACTIVE --> ENDED: hangup / participant_left / room_finished / ghost sweep -> COMPLETED
  ENDED --> [*]: CALL system message + hiddenAt cleared (same tx)
```

### D4. Ringing timeout: a local timer plus a DB sweep
On start, the replica that handled the request schedules a `setTimeout` for `ringExpiresAt`. Every replica also runs a 2-second interval that finds `RINGING` calls with `ringExpiresAt <= now` (served by the `(status, ringExpiresAt)` index) and calls `timeout(id)`. The local timer gives a precise 30 seconds. The sweep covers restarts and other replicas, which keeps the worst case within the spec's 5 seconds. Both go through the same conditional update, so double firing is harmless. Alternative considered: a BullMQ delayed job. That would make calls depend on Redis, which stays optional.

### D5. Ghost calls: a webhook first, then a reconciliation sweep
`participant_left` and `room_finished` end calls quickly. Every 60 seconds the sweeper lists LiveKit rooms (`RoomServiceClient.listRooms`) and ends `ACTIVE` calls more than 60 seconds past `answeredAt` whose `call_<id>` room is absent. If `listRooms` throws, the sweep logs and skips the run, so a LiveKit outage never ends calls. LiveKit's `empty_timeout` is set low in `livekit.yaml`, so an abandoned room closes and the next sweep can see it.

### D6. Webhook ingestion
- `main.ts` adds `app.useBodyParser("raw", { type: "application/webhook+json" })`, so the webhook route gets a `Buffer`. The global JSON parser is left alone.
- `WebhookReceiver.receive(rawBody.toString("utf8"), req.headers.authorization)` verifies the JWT signature and the body hash. A failure throws `UNAUTHORIZED` with `401`.
- The new `@SkipCsrf()` decorator sets metadata that `CsrfGuard` honors. It is applied only to the webhook. The session guard is skipped with the existing `@Public()`.
- The handler maps LiveKit room name `call_<id>` and identity `<userId>` to a participant. Unknown values return `200` with no changes.

### D7. Realtime contract: one `call.updated` event
There is one personal event with the full `CallView`, emitted to every participant after commit through `RealtimePublisher.emitToUser`. The panel derives "incoming", "outgoing ringing", "in call" and "call waiting" from the view plus whether this tab holds a LiveKit connection. Alternative considered: separate `call.ringing`, `call.accepted` and `call.ended` events. That means more contract surface for the same information, and reconnect recovery already needs the full view from `GET /calls/live`.

```mermaid
sequenceDiagram
  autonumber
  participant A as Ada panel
  participant API as API (CallsService)
  participant DB as Postgres
  participant B1 as Bora tab 1
  participant B2 as Bora tab 2
  participant LK as LiveKit

  A->>A: getUserMedia(audio)
  A->>API: POST /rooms/:roomId/calls
  API->>DB: tx: create Call(RINGING, liveRoomId), Ada JOINED(liveUserId), Bora RINGING
  API-->>A: 201 { call, connection{url, token} }
  API-->>B1: call.updated (Bora RINGING)
  API-->>B2: call.updated (Bora RINGING)
  A->>LK: connect call_<id>, publish mic
  Note over A: "Calling..." regardless of Bora's presence
  B1->>B1: getUserMedia(audio)
  B1->>API: POST /calls/:id/accept
  API->>DB: tx: updateMany(status=RINGING -> ACTIVE), Bora JOINED
  API-->>B1: 200 { call, connection }
  API-->>A: call.updated (ACTIVE)
  API-->>B2: call.updated (Bora JOINED) -> dialog closes
  B1->>LK: connect call_<id>, publish mic
  A->>API: POST /calls/:id/hangup
  API->>DB: tx: ACTIVE -> ENDED(COMPLETED), CALL system msg, clear hiddenAt
  API-->>A: call.updated (ENDED)
  API-->>B1: call.updated (ENDED)
  API-->>A: directory.changed, message.created, unread
  API-->>B1: directory.changed, message.created, unread
  LK->>API: webhook participant_left (late, no-op)
```

### D8. System message and notification on end
`writeSystemMessage` gains `callId` and a `roomKind` input, so it stops hard-coding `"GROUP"`. `endCall` writes `CALL` with author = caller and clears `hiddenAt` on both `RoomParticipant` rows in the same transaction. After commit it emits `directory.changed`, then `message.created` and unread events through the existing message fan-out helpers. For `MISSED` and `CANCELLED` outcomes it calls `NotificationService.notify` with type `call.missed` for each `MISSED` participant. As with mentions, a notify failure is logged and never fails the transition. The message mapper selects `call { id outcome callerId answeredAt endedAt }` for the new `call` payload field.

### D9. Configuration
`env.schema.ts` gains `LIVEKIT_URL` (API to LiveKit, for example `http://livekit:7880`), `LIVEKIT_PUBLIC_URL` (browser to LiveKit, for example `wss://chat.example.com/livekit`), `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`, each `emptyToUndefined`. A `superRefine` rejects partial sets. `AppConfigService.callsEnabled` plus `livekit` getters guard access the same way `assertEnabled` does for Redis. There are two URLs because the API reaches LiveKit on the internal network while browsers reach it through the public proxy.

### D10. Panel structure
- `stores/call.store.ts` (Pinia): live call views keyed by id, this tab's LiveKit `Room` instance, mute state, and a `localJoinedCallId`.
- `composables/useCalls.ts`: listens to `call.updated`, reloads `GET /calls/live` through `onRealtimeConnect`, and drives the ringtone and call-waiting tone. It is mounted once in `AppLayout.vue`.
- Reload: the server cannot tell a user's tabs or devices apart, so "joined here but no media" is not a reason to hang up; it would end the call running elsewhere. Instead, on `pagehide` the tab holding media writes the call id to `sessionStorage` (private to the tab) and disconnects. After the next load it hangs that call up if it is still live. `livekit-client`'s `disconnectOnPageLeave` is turned off, because it also acts on `beforeunload`, which fires first (the call would be forgotten before it is recorded) and can be cancelled. A crash records nothing; the webhook and the ghost sweep cover it. Alternatives: relying on the webhook alone leaves a call open if it is misconfigured; recording the joining session on the server needs a schema change and still cannot separate two tabs.
- `lib/call-media.ts`: a thin wrapper over `livekit-client` (connect, publish mic, attach remote audio elements, disconnect). It is the only file that imports `livekit-client`, so the SDK stays swappable and the call store stays testable.
- Components in `components/call/`: `IncomingCallDialog.vue`, `CallBar.vue`, `CallWaitingNotice.vue`, `RoomCallButton.vue`, and a `CALL` branch in the existing system-message row component.
- Incoming call: `IncomingCallDialog.vue` is teleported to `body` as a non-modal card at the top trailing corner, replacing the `NModal`. It never moves focus, so typing is not interrupted, and a hidden `role="alert"` announces the caller instead. Trade-off: easier to miss than a modal, and for up to 30 seconds it can cover the room header's actions; the ringtone carries the urgency.
- Call surfaces: the floating bar sits in a zero-height sticky anchor, so on wide screens it overlays content without pushing it. There it renders only waiting callers and the end notice, while the directory banner carries the held call; a hidden live region in the bar still announces "Calling…". On narrow screens the same capsule stays in the flow, because floating over the page would hide the room header for the whole call. `CallIdentity.vue` and `CallControls.vue` are shared. A moving waveform was rejected: the panel has no audio level, so it would suggest sound that may not exist.
- Leave warning: the call store listens for `beforeunload` only while it holds media, so it works under any layout and idle tabs stay eligible for the back-forward cache. Browsers show their own wording. Because LiveKit's own unload handling is off, choosing to stay leaves the call intact; confirming leads to `pagehide`, which records the call.
- `DirectoryCallBanner.vue` sits above `DirectoryFooter` in `AppDirectory.vue`, so the narrow-screen drawer gets it too. It shares `CallControls.vue` and the elapsed-time composable with `CallBar.vue`, and has no live region, since the call bar already announces the state.
- A device that rings while the user is joined elsewhere shows the same dialog with End & accept (`endActive: true`). Plain Accept there could only fail with `CALL_BUSY`.
- The ringtone is a short looped asset under `public/sounds/`, played through the existing notification-sound helpers where they fit. DND comes from the auth store's own availability.
- `GET /calls/config` is cached with vue-query for the session.

### D11. Deployment
- Compose: `livekit` in profile `calls`, image `livekit/livekit-server:<pinned>`, `command: --config /etc/livekit.yaml`, mounting `infra/docker/compose/livekit.yaml`. The yaml takes keys from env (`LIVEKIT_KEYS`), `rtc.tcp_port: 7881`, `rtc.udp_port: 7882` (single muxed UDP port), `rtc.use_external_ip: true`, `room.empty_timeout`, and `webhook.urls: [http://api:3000/api/v1/calls/livekit/webhook]` with `webhook.api_key`.
- Panel nginx: `location /livekit/` uses `resolver 127.0.0.11 valid=30s` with `set $livekit http://livekit:7880;` and `rewrite ^/livekit/(.*)$ /$1 break; proxy_pass $livekit;`, plus Upgrade headers. A variable-based `proxy_pass` defers DNS, so the panel still boots without the profile. Swarm uses its own DNS, and the same resolver works on overlay networks.
- Swarm: the same service, media ports with `mode: host`, `replicas: 1`, and a placement constraint documented as required. The constraint is `${LIVEKIT_NODE_CONSTRAINT:-node.role == manager}`. Updates use `order: stop-first`, because `start-first` cannot bind host ports the old task still holds. `livekit.yaml` ships as a Swarm config. `docker stack` rejects compose `profiles`, so the service is always in the stack: without keys it exits, and a self-hoster who does not want calls deletes it. A replica count from the environment and a separate stack file were rejected in favor of one stack that always has one replica.
- The Swarm usage notes load `.env` into the shell and run `docker stack deploy -c stack.yml`. The earlier `docker compose config | docker stack deploy` pipeline no longer parses (`cpus: must be a string`).
- Dev: `livekit-server --dev --bind 0.0.0.0` (keys `devkey`/`secret`) with ports 7880, 7881 and 7882/udp on 127.0.0.1. A small dev `livekit.yaml` points the webhook at `http://host.docker.internal:3000/api/v1/calls/livekit/webhook`, since the API runs on the host.

## Risks / Trade-offs

- [UDP blocked by a firewall, or the wrong external IP] → Calls connect but carry no audio. → The docs call out the UDP and TCP ports and `use_external_ip`. LiveKit falls back to TCP 7881 and embedded TURN/TLS when configured.
- [`application/webhook+json` parsing differs between LiveKit versions] → Signature verification fails. → The image is pinned, and an integration test posts a body signed with the SDK's own `AccessToken` and the real content type.
- [Reload ends the call] → A user who refreshes drops the call. → This is an accepted v1 limit. Group calls will need rejoin anyway, so it is designed for later with a token endpoint for `JOINED` participants.
- [The 2-second sweep runs on every replica] → Redundant queries. → It is one indexed `findMany` per replica, and the conditional update makes duplicates harmless.
- [The caller connects to LiveKit before the callee answers] → A media room exists for every ring, including missed ones. → Rooms are tiny, and `empty_timeout` cleans them up. This also makes the caller's media ready the moment the callee accepts.
- [Calls are as open as DMs (any user can call any user)] → Unwanted calls. → This matches current messaging. Blocking is a separate future feature.
- [`livekit-client` bundle size] → A larger panel bundle. → `lib/call-media.ts` is dynamically imported on first call use.

## Migration Plan

1. Generate one create-only migration (enums, `calls`, `call_participants`, `messages.call_id` with its unique constraint and FK). No backfill.
2. Deploy as usual. With no `LIVEKIT_*` vars, calls stay disabled and nothing else changes.
3. To enable calls: add the four vars, open the media ports, and start with `--profile calls`.
4. Rollback: unset the vars to disable calls. The schema is additive, so older code ignores the new tables and the column.

## Manual verification

- Ada calls Bora with Bora on two tabs: both ring, accepting on one stops the other, audio flows both ways.
- Bora offline, invisible, in DND, or with the room muted: Ada always sees "Calling…" for 30 seconds. DND rings silently.
- Bora declines: Ada sees the declined message, and the room shows a declined call row.
- Bora in a call with Cem: the call-waiting notice appears. End & accept switches calls.
- Missed call on a hidden first-time room: the room appears with the missed-call row, and the bell shows a localized missed-call row.
- Reload during a call asks first; staying keeps audio. The banner above the account menu shows the call, also in the narrow-screen drawer.
- Navigating rooms during a call keeps the call bar and audio. Reloading ends the call for both sides.
- Opening a second tab or another device during a call, and reloading it, does not end the call.
- Microphone permission denied: an error shows and the call keeps ringing.
- Compose without `--profile calls`: the panel boots, and no call button appears.

## Open Questions

- The exact LiveKit image tag to pin. Pick the latest stable at implementation time and record it in compose, swarm and dev.
- The ringtone asset: source a royalty-free short loop or synthesize one. This changes no behavior.
