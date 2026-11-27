# Proposal

## Why

People already talk 1:1 in private rooms, but anything that needs a conversation means leaving abinest for another tool. This change adds 1:1 voice calls inside private rooms. It is built on a media layer (LiveKit, a self-hosted SFU) and a call model that can carry group calls later without a rewrite.

## What Changes

- New call domain in the API: a `Call` tied to a room, with one `CallParticipant` per user. A call moves from ringing to active to ended, and ends with one outcome: completed, missed, declined or cancelled.
- HTTP endpoints to read call configuration, read the caller's live calls, start a call in a `PRIVATE` room, accept (including "end current call and accept"), decline and hang up.
- A public LiveKit webhook endpoint, verified with the LiveKit signature, that feeds participant joins and leaves back into the call lifecycle.
- Live call state on the existing `/rooms` Socket.IO namespace as a personal `call.updated` event. Every connection of the callee rings, and the first accept wins atomically.
- Privacy rule: the caller always sees a ringing state until accept, decline or the 30-second timeout. Presence (offline, invisible, busy, do-not-disturb) never changes what the caller sees. DND rings silently. Room mute has no effect on calls.
- Call waiting: a callee already in a call gets the incoming call inside their call UI with Decline and End & accept.
- When a call ends, it writes one `CALL` system message into the room, which also reveals a hidden private room. A missed or cancelled call creates a `call.missed` in-app notification for the callee.
- Panel: a call button in the private room header, an incoming-call dialog on any route, a persistent call bar (mute, hang up, timer), a ringtone, and system-message rows for calls.
- Calls are optional. They are on only when the `LIVEKIT_URL`, `LIVEKIT_PUBLIC_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` env vars are all set. A partial set fails at boot.
- Deployment: a `livekit` service behind an opt-in `calls` profile in `infra/docker/compose`, the same service in `infra/docker/swarm` (UDP published in host mode), a dev LiveKit in `infra/docker/dev`, and a `/livekit/` WebSocket proxy in the panel nginx template.
- **Database work**: new enums `CallStatus`, `CallOutcome` and `CallParticipantState`; new models `Call` and `CallParticipant`; new `MessageSystemEvent` value `CALL`; new nullable unique `Message.callId` relation. The delta specs enumerate every schema change. No backfill is needed.
- New API dependency `livekit-server-sdk` and panel dependency `livekit-client`.

Out of scope: group calls (`GROUP`, `CHAT` and `ANNOUNCEMENT` rooms), video, screen share, recording, push notifications to closed browsers, blocking users, and admin-tunable call settings.

## Capabilities

### New Capabilities
- `voice-calls`: call lifecycle, persistence, HTTP and realtime contracts, LiveKit token and webhook integration, the configuration gate, the calls deployment profile, and the panel call UI.

### Modified Capabilities
- `room-system-messages`: adds the `CALL` system event and `Message.callId`. System messages are allowed in `PRIVATE` rooms for calls. The call service may notify a missed call. Adds the panel rows for calls.
- `room-messages`: message payloads gain a `call` summary for `CALL` system messages.
- `notification-inbox`: the bell renders `call.missed` rows in the active locale.

## Impact

- **API**: new `src/calls/` feature module (controller, service, LiveKit client wrapper, webhook controller, ring-timeout and ghost-call sweeps). Changes to `config/env.schema.ts` and `AppConfigService`, `main.ts` (raw body for webhook signature verification), `realtime.publisher.ts`, the message mapper, `schema.prisma` plus one create-only migration, and `ErrorCode`.
- **Contracts**: new `calls` domain schemas, a `call.updated` realtime event in the union, a `call` field on `messageSchema`, the `CALL` system event value, the `call.missed` notification type, and new error codes.
- **Panel**: call store and composables, incoming-call dialog, call bar, room header button, system-message row, bell row, ringtone asset, and en/tr locale strings.
- **Infra**: `infra/docker/compose`, `infra/docker/swarm`, `infra/docker/dev`, `infra/docker/panel/nginx.conf.template`, and a new `livekit.yaml` per deploy target.
- **Bruno**: new `bruno/calls/` requests.
- **Docs (`abinest/docs`)**: environment variable reference, Compose and Swarm self-hosting pages, requirements (UDP ports), and the copied compose and swarm files.
