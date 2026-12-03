# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/add-group-calls` from the latest `origin/main`; verify with `git branch --show-current`

## 1. Contracts

- [x] 1.1 In `packages/contracts/src/calls/calls.schema.ts`, add `roomKind` (`PRIVATE` or `GROUP`) and `updatedAt` to `callViewSchema`, export a join input as an alias of `acceptCallSchema`, and add optional `roomKind` and nullable optional `roomName` to `callMissedNotificationDataSchema`. Add `CALL_ENDED` with status `409` to `packages/contracts/src/errors/error-code.ts`. Cover the new fields, a missed-call payload without the new fields, and the error status in the contracts tests; verify with `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts`

## 2. API: shared call plumbing

- [x] 2.1 Map `roomKind` and `updatedAt` in `apps/api/src/calls/calls.mapper.ts`. Carry the room kind in `CallRef`, write the `CALL` message with the real room kind, clear `hiddenAt` only for participants with null `leftAt`, and send `directory.changed` only to active room participants (voice-calls "Ending a call records it in the room"). Extend `calls.mapper.spec.ts` and `calls.integration.spec.ts`, including a left and archived group participant whose `hiddenAt` stays set; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`
- [x] 2.2 Change `RealtimePublisher.emitCallUpdated` to take explicit recipient ids, and compute them in `CallsService`: call participants for private calls, and active group participants (plus a removed user when given) for group calls (D3). Change `listLive()` to the D3 `OR` query. Test that a non-joined active participant receives events and the live list, a former participant receives neither, and private recipients are unchanged; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`

## 3. API: group call lifecycle

- [x] 3.1 Allow `GROUP` rooms in `start()`: ring every other active participant, reject a group with no other active participant with `USER_NOT_FOUND`, and keep `ROOM_KIND_INVALID` for `ANNOUNCEMENT` and `CHAT`. Test a three-person group, a group with a former participant, a group with nobody else, and a workspace room; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`
- [x] 3.2 Add the call row lock and `settle()` from D1 for group calls, and route group decline and hang-up through them, leaving the private paths unchanged. Test that one person declining or hanging up keeps the call live, everyone declining ends it `DECLINED`, the caller cancelling ends it `CANCELLED` with ringing participants `MISSED`, and the last leave ends it `COMPLETED`. Include a concurrent last-two hang-up that ends the call exactly once with one `CALL` message; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`
- [x] 3.3 Implement `joinGroupCall()` (D2). Use it for group accept, which allows a `RINGING` participant on a `RINGING` or `ACTIVE` call, and for a new `POST /calls/:id/join` with a strict DTO, controller route and `endActive` handling. Cover the group-calls join, join-rejection and busy scenarios in `calls.integration.spec.ts` and `calls.http.spec.ts`: two concurrent accepts, rejoin, join after a missed ring, a member added mid-call, join while still ringing, `CALL_NOT_FOUND`, `ROOM_KIND_INVALID`, `CALL_ENDED`, `CALLS_DISABLED`, `CALL_BUSY` for the same call, `endActive`, a `422` body, and a join racing the last leave. Verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`

## 4. API: ring timeouts and missed notifications

- [x] 4.1 Make every transition return the user ids it moved to `MISSED`, and notify exactly those users (D6). Include `roomKind` and `roomName` (the group name as each recipient sees it) in the data, and name the group in the stored title. Test a missed ring in a completed group call, no notification on decline or join, and private outcomes unchanged; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`
- [x] 4.2 Extend `timeout()` and `call-sweeper.service.ts` so that `ACTIVE` group calls past `ringExpiresAt` move their ringing participants to `MISSED` and stay `ACTIVE`, from both the timer and the sweep. Extend `call-sweeper.service.spec.ts` with an answered group call, a sweep after restart, and an already-ended call; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`

## 5. API: media server

- [x] 5.1 In `livekit.client.ts`, write `joinedAt` into the token metadata and add `removeParticipant(callId, userId)`, which logs and ignores not-found and unreachable errors. Pass `joinedAt` from start, accept and join. Extend `livekit.client.spec.ts` with the metadata and removal calls; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`
- [x] 5.2 In the webhook handling, apply group `participant_left` only for the current session (a missing metadata counts as current), make group `room_finished` leave every joined participant, and handle `participant_joined` by removing a user who is not `JOINED` or whose session does not match. Keep the private behavior. Extend `calls-webhook.http.spec.ts` and the fixture with a stale leave, a leave by one of three, room finished, and a token reused after removal; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`

## 6. API: leaving the group

- [x] 6.1 Export `CallsService` from `CallsModule` and import it in `RoomsModule`. In `RoomsService.removeParticipant()`, inside the transaction, call `lockRoomCall(tx, roomId)` before `lockGroup()` and `leaveGroupCall(tx, roomId, userId)` after `leftAt` is set (D5, lock order in D1). After commit, publish its result, including the removed user's final `call.updated`, and disconnect the user from the media room (D5). Extend `rooms.group-chat.integration.spec.ts` or `calls.integration.spec.ts` with removal while joined, removal while ringing, the last joined participant leaving the group, a removal racing the last hang-up, and a group change that succeeds while LiveKit is unreachable; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`

## 7. Bruno

- [x] 7.1 Add `bruno/calls/join.bru` for `POST /calls/:id/join` with an `endActive` example, following `accept.bru`; verify the request appears in the `calls` folder with the same environment variables as `accept.bru`

## 8. Panel: call store

- [x] 8.1 In `apps/panel/src/stores/call.store.ts`, drop a view whose `updatedAt` is older than the known view, release media when the held call's participation is no longer `JOINED`, add `join(callId, input)` through `connectTo()`, and add the `joinable` view kind with `left` (D7). Map `CALL_ENDED` in `useCallError` with `en` and `tr` text. Extend `call-store.test.ts` and `use-call-error.test.ts` with an out-of-order update, removal releasing media, join, and `viewOf()` for left, declined and never-rung participants; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 9. Panel: group labels

- [x] 9.1 Add `useCallLabel()` (the group's directory name with an active-locale fallback, otherwise the peer label), and a group variant of `CallIdentity.vue` with the directory group icon. Use them in `CallBar.vue`, `DirectoryCallBanner.vue`, `CallWaitingNotice.vue`, `IncomingCallDialog.vue` (the group name plus the caller's label and avatar), and the call view heading and ended summary. Make `useCallEndStatus` return the group outcomes. Add the `en` and `tr` keys. Extend `call-bar.test.ts`, `directory-call-banner.test.ts`, `incoming-call-dialog.test.ts` and `call-view.test.ts` with named and unnamed groups, and private calls unchanged; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 10. Panel: room header and directory

- [x] 10.1 Make `RoomCallButton.vue` take the room kind and show Start or Join for groups. Join is disabled while busy or joining, asks for the microphone first, and opens the call view. Render it for `GROUP` rooms in `RoomView.vue`, and never for a left group. Show the call mark on group rows in `DirectoryTree.vue` while `callInRoom()` is set, and not on left groups. Add the `en` and `tr` keys. Extend `room-call-button.test.ts` and add a directory test for the mark; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 11. Panel: call view

- [x] 11.1 Lay out tiles as the D7 grid. Render the `joinable` state in `CallView.vue` with "You left the call" or "a call is in progress", the tiles of joined participants, Join or Rejoin, Open chat and Close. Keep the joinable view's call from redirecting, and stay on the view after joining from it. Add the `en` and `tr` keys. Extend `call-view.test.ts` and `call-route.test.ts` with hang-up in a group, Rejoin, the call ending while left, a declined participant opening the view, a former participant redirected, and Close; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 12. Panel: one screen share in group calls

- [x] 12.1 In `apps/panel/src/lib/call-media.ts`, keep remote screens in start order and show the latest one, and add the `exclusiveShare` option: a remote share publication stops this tab's share and reports `shareReplacedBy`. Pass the option for group calls from the store. Extend `call-media.test.ts` with two remote shares where the older one stops, the takeover, and no takeover in a private call; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 12.2 In `CallControls.vue`, wrap Share in an `NPopconfirm` that names the sharer, for group calls with a remote share, and start the share from its positive click with nothing awaited first. Show the `shareReplacedBy` notice in the call view's status region. Name the sharer through `remoteScreen.userId` in `CallScreenStage` and `useCallShareMarks()`. Add the `en` and `tr` keys. Extend `call-view.test.ts`, `call-bar.test.ts` and `call-screen-stage.test.ts` with confirmation, cancel, no confirmation when nobody shares, the notice, sharer naming, and both sharing still allowed in a private call; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 13. Panel: call record and notification text

- [x] 13.1 In `SystemMessageRow.vue`, render a group `CALL` record from the caller's side only for the caller, and otherwise as the same sentence for every viewer, with no missed marking. In `NotificationBell.vue`, name the group for a `call.missed` row with `roomKind` `GROUP` and a `roomName`. Add the `en` and `tr` keys. Extend `call-history.test.ts` and the notification bell tests with completed, missed and cancelled group records, the caller's own record, a group missed-call row, and a row without `roomKind`; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 14. Release notes and docs

- [x] 14.1 Add a changeset in `.changeset/` for `@abinest/contracts`, `@abinest/api` and `@abinest/panel` that describes group calls, joining, one screen share at a time, and no migration or environment change; verify the file is listed by `pnpm changeset status`
- [x] 14.2 Update the calls pages in `abinest/docs` to describe group calls: ringing, Join, leaving, removal from the group, missed notifications, and one screen share at a time. When the docs repo or a calls page is not available in the session, list the needed pages in the PR description or open an issue in `abinest/docs`; verify the page, the PR description or the issue names them

## 15. Integration

- [x] 15.1 Run `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm exec turbo run lint`; verify all pass

## 16. Pull request

- [ ] 16.1 Commit the remaining work, push the branch, and open a pull request against `main` that closes #48, with the title and description in English
