# Tasks

## 1. Setup

- [x] 1.1 Create git branch `feat/add-voice-calls` from the current HEAD and verify `git branch --show-current` prints it
- [x] 1.2 Add `livekit-server-sdk` to `@abinest/api` and `livekit-client` to `@abinest/panel` with `pnpm --filter <pkg> add`, and verify `pnpm install` and `pnpm typecheck` pass

## 2. Contracts

- [x] 2.1 Add `packages/contracts/src/calls/calls.schema.ts` (call status, outcome and participant-state enums, `callViewSchema`, `callConnectionSchema`, start/accept responses, the strict accept body with optional `endActive`, `callsConfigSchema`, `callLiveListSchema`, `CALL_MISSED_NOTIFICATION_TYPE`, and the `call.missed` data schema), export it from the contracts index, and verify with unit tests that parse valid and invalid payloads
- [x] 2.2 Add `callUpdatedEventSchema` to `realtimeEventSchema`, add `CALL` to the message system event schema, add the nullable `call` summary to `messageSchema`, and verify contract tests and `pnpm --filter @abinest/contracts build` pass
- [x] 2.3 Add error codes `CALLS_DISABLED`, `CALL_NOT_FOUND`, `CALL_IN_PROGRESS`, `CALL_BUSY`, `CALL_NOT_RINGING`, `CALL_NOT_JOINED` to `ErrorCode`, and verify the contracts typecheck
- [x] 2.4 Add a changeset for the contracts changes and verify `pnpm changeset status` lists it

## 3. Database

- [x] 3.1 Add the `CallStatus`, `CallOutcome` and `CallParticipantState` enums, the `Call` and `CallParticipant` models, the `CALL` value on `MessageSystemEvent`, and `Message.callId` (nullable, unique, `onDelete: SetNull`) to `schema.prisma` exactly as the voice-calls and room-system-messages specs list them, with relations on `Room` and `User`. Verify `prisma-lint` passes through `pnpm exec turbo run lint --filter @abinest/api`
- [x] 3.2 Generate the migration with `pnpm --filter @abinest/api db:create-migration -- --name voice_calls` and regenerate the client with `pnpm --filter @abinest/api db:generate`. Verify the SQL creates both tables, all indexes, the unique `liveRoomId`, `liveUserId` and `callId` columns, and contains no backfill or hand edits

## 4. API configuration and plumbing

- [x] 4.1 Add the four `LIVEKIT_*` variables to `env.schema.ts` with the all-or-none `superRefine` and URL validation, plus `callsEnabled` and LiveKit getters in `AppConfigService`. Verify with env schema unit tests for none, all, and partial sets
- [x] 4.2 Add the `@SkipCsrf()` decorator honored by `CsrfGuard`, and verify a guard unit test shows a decorated POST bypasses CSRF while undecorated routes still require it
- [x] 4.3 Register a raw body parser for `application/webhook+json` in `main.ts`, and verify with an HTTP test that a webhook-typed request reaches a handler as a `Buffer` while JSON routes still parse objects
- [x] 4.4 Extend `writeSystemMessage` with `callId` and the room kind (replacing the hard-coded `"GROUP"`), and have the message mapper return the `call` summary. Verify with updated `room-system-messages` and `messages.mapper` specs: group events are unchanged and `call` is null for non-call messages

## 5. Calls module: lifecycle

- [x] 5.1 Create `src/calls/` with `CallsModule`, the `livekit.client.ts` wrapper behind an injection token (token minting with audio-only grants and a 10-minute TTL, `listRooms`, webhook receive), and `calls.mapper.ts`. Verify with unit tests for token grants and identity and for the mapper's view shape (no presence fields)
- [x] 5.2 Implement `GET /calls/config` and `GET /calls/live`, and verify with HTTP tests: enabled/disabled, `401` without a session, and only the caller's `RINGING`/`JOINED` live calls are returned
- [x] 5.3 Implement start at `POST /rooms/:roomId/calls` (visibility, `PRIVATE` only, strict empty body, `liveRoomId`/`liveUserId` `P2002` mapped to `CALL_IN_PROGRESS`/`CALL_BUSY`, `CALLS_DISABLED`), and verify with integration tests covering each rejection and the concurrent double start
- [x] 5.4 Implement accept (conditional `updateMany`, `endActive` ending the other call in the same transaction, `CALL_BUSY`, `CALL_NOT_RINGING`, `CALL_NOT_FOUND`), and verify with integration tests for two concurrent accepts, accept after timeout, and end-and-accept
- [x] 5.5 Implement decline and hang-up (`CANCELLED` vs `COMPLETED`, `MISSED` participants, idempotent hang-up on `ENDED`, `CALL_NOT_JOINED`), and verify with integration tests for each outcome
- [x] 5.6 Implement the shared `endCall` effects: one `CALL` system message, `hiddenAt` cleared for both participants, post-commit `directory.changed` then `message.created` and unread fan-out, and the `call.missed` notification for `MISSED` participants only. Verify with integration tests: a hidden first-time room is revealed, there is exactly one message per call, and notifications exist only for missed and cancelled calls
- [x] 5.7 Emit `call.updated` to every participant through `RealtimePublisher` after each committed transition and never on rejection. Verify with publisher and service tests that third parties receive nothing and that the caller's view is identical whatever the callee's availability, mute, hidden state or presence
- [ ] 5.8 Add Bruno requests under `bruno/calls/` (config, live, start, accept, decline, hangup) with bodies matching the Zod schemas, and verify each file loads in the collection

## 6. Calls module: webhooks and sweeps

- [x] 6.1 Implement `POST /calls/livekit/webhook` (`@Public()`, `@SkipCsrf()`, signature verification, `participant_left` and `room_finished` handling, unknown rooms ignored, `404` when disabled). Verify with HTTP tests that send bodies signed by the SDK with the real content type, plus forged and duplicate events, and add a `bruno/calls/livekit-webhook.bru` example
- [x] 6.2 Implement the ringing timeout (local timer plus a 2-second DB sweep on `(status, ringExpiresAt)`), and verify with integration tests using fake timers: a call ends `MISSED` within 5 seconds of expiry, after a simulated restart, and not when an accept wins the race
- [x] 6.3 Implement the 60-second ghost-call reconciliation against `listRooms`, skipping a run when LiveKit is unreachable. Verify with unit tests using a stubbed client for room-gone and LiveKit-down cases

## 7. Panel

- [x] 7.1 Add `api/calls.api.ts`, query keys, `stores/call.store.ts`, and `lib/call-media.ts` (dynamically imported `livekit-client` wrapper). Verify with store unit tests for deriving incoming, outgoing, in-call and call-waiting states from call views and the local connection
- [x] 7.2 Add the `useCalls` composable mounted in `AppLayout.vue` (handle `call.updated`, reload `GET /calls/live` on connect, record the held call on `pagehide` and hang it up after the same tab reloads, never for other tabs or devices), and verify with composable unit tests for reconnect reconciliation, the reload hang-up, and a second tab leaving the call alone
- [x] 7.3 Add `RoomCallButton.vue` to the private room header (hidden when disabled, disabled during a live call, microphone obtained before start, `CALL_IN_PROGRESS` shows the existing call), and verify with component tests
- [x] 7.4 Add `IncomingCallDialog.vue` and the ringtone (silent in DND, closes when this user's participation leaves `RINGING`, microphone denied keeps ringing, End & accept when the user is on a call elsewhere), and verify with component tests
- [x] 7.5 Add `CallBar.vue` and `CallWaitingNotice.vue` ("Calling…", elapsed timer, mute, hang-up, call waiting with End & accept sending `endActive: true`), and verify with component tests
- [x] 7.6 Add the `CALL` branch to the system message row (completed with duration, missed, declined, cancelled, null `call`) and the `call.missed` bell row sentence with the email fallback. Verify with component tests in both locales
- [x] 7.7 Add every new en/tr locale string, and verify the locale key-parity test passes
- [x] 7.8 Ask for confirmation through `beforeunload` only while the tab holds call media, and verify with store tests that the prompt is requested while holding, not requested when idle or after the call ends, and that asking leaves the media connected
- [x] 7.9 Add `DirectoryCallBanner.vue` above the account menu (participant, Calling… or elapsed time, mute, hang-up, opens the call's room), sharing the controls with the call bar, with en/tr strings, and verify with component tests
- [x] 7.10 Redesign the call bar (floating capsule; on wide screens only waiting callers and the end notice), the directory call banner and the stream call record, as the specs describe, and verify with component tests for wide and narrow behaviour, the muted state and every call record outcome in both locales
- [x] 7.11 Redesign the incoming call as a non-blocking vertical card at the top corner (pulsing avatar, two large labelled round controls), and verify with component tests that it takes no focus, is not modal, announces the caller, and keeps every accept, decline and busy-elsewhere behaviour in both locales

## 8. Infrastructure

- [x] 8.1 Add the `livekit` service (profile `calls`, pinned image) and `infra/docker/compose/livekit.yaml`, and pass the `LIVEKIT_*` vars to `api` in `infra/docker/compose/docker-compose.yml` with header usage notes. Verify with `docker compose -f infra/docker/compose/docker-compose.yml config` with and without `--profile calls`
- [x] 8.2 Add the lazily resolved `/livekit/` WebSocket proxy to `infra/docker/panel/nginx.conf.template`, and verify that `nginx -t` passes on the rendered template inside the panel image with no `livekit` host present
- [x] 8.3 Add the `livekit` service to `infra/docker/swarm/stack.yml` (media ports `mode: host`, one replica) and the `LIVEKIT_*` vars to `api`, and verify with `docker stack config -c infra/docker/swarm/stack.yml`
- [x] 8.4 Add a dev-mode LiveKit and its `livekit.yaml` to `infra/docker/dev/docker-compose.yml`, and list the matching `apps/api/.env` values in the file header and in `apps/api/.env.example`. Verify `docker compose -f infra/docker/dev/docker-compose.yml config`

## 9. Verification and docs

- [x] 9.1 Run `pnpm exec turbo run lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`, and verify all pass for the touched packages
- [x] 9.2 Update `abinest/docs`: `reference/environment-variables.md` (four `LIVEKIT_*` vars), `self-hosting/docker-compose.md` and `self-hosting/docker-swarm.md` (calls profile, ports, external IP), and `self-hosting/requirements.md` (UDP 7882 / TCP 7881), plus a new `self-hosting/features/calls.md`. Copy the changed compose and swarm files into `public/self-hosting/`, and verify the docs build passes
