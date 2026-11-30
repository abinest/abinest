---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

1:1 voice calls in private rooms, with LiveKit as a self-hosted media server. Calls are off by default.

- Call from the header of a private room. Calls are audio only; there are no group calls, video or recording.
- Every tab and device of the person called rings, and the first to answer takes the call. The caller sees "Calling…" until the call is answered or declined, or for 30 seconds, whatever the other person's availability. Do not disturb rings without sound, and room mute has no effect.
- The incoming call appears as a card that does not block the page. During a call the panel shows it above the account menu, or in a call bar on narrow screens, with mute and hang up. A second caller can be declined, or answered by ending the current call.
- Reloading or closing the tab that holds a call ends it, after the browser asks for confirmation where it supports that.
- Each call leaves an entry in the room. It counts as unread and reveals a hidden room. A missed or cancelled call also creates a `call.missed` notification for the person called.
- New optional env: `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`. Set all three or none; the API does not start with only some of them.
- Calls need the panel on HTTPS (or `http://localhost`), and TCP `7881` and UDP `7882` open to users, because call audio goes straight to LiveKit. TURN is not enabled, so networks that allow only port `443` cannot connect audio.
- Docker Compose has a new `livekit` service in the `calls` profile, with its `livekit.yaml`. Update your Compose file, so that the `LIVEKIT_*` variables reach the API. The API proxies LiveKit signaling under `/livekit/`, so browsers need no separate address for LiveKit.
- **Docker Swarm:** the new `stack.yml` always contains a `livekit` service and reads `livekit.yaml` from the same directory. If you do not use calls, delete the `livekit` service and the `configs` block before you deploy.
- **Docker Swarm:** deploy with `set -a; . ./.env; set +a` and then `docker stack deploy -c stack.yml abinest`. The earlier `docker compose config` pipeline fails on recent Docker versions.
- The database migration adds the `calls` and `call_participants` tables, `messages.callId` and the `CALL` system event. Existing data is not changed.
- New endpoints under `/api/v1`: `GET /calls/config`, `GET /calls/live`, `POST /rooms/:roomId/calls`, `POST /calls/:id/accept`, `POST /calls/:id/decline`, `POST /calls/:id/hangup`, and `POST /calls/livekit/webhook` for LiveKit, which verifies its signature.
- `@abinest/contracts` adds the call schemas, the `call.updated` realtime event, the `call.missed` notification data and the `CALLS_DISABLED`, `CALL_NOT_FOUND`, `CALL_IN_PROGRESS`, `CALL_BUSY`, `CALL_NOT_RINGING` and `CALL_NOT_JOINED` error codes. `MessageSystemEvent` gains `CALL`, and every message payload carries `call`, which is null unless it is a `CALL` system message.
