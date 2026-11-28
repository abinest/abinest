# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-call-view` from the current HEAD and verify `git branch --show-current` prints it

## 2. Media signals

- [x] 2.1 In `lib/call-media.ts`, add the `CallMediaSignals` snapshot and a listener parameter on `connectCallMedia`. Subscribe to `ActiveSpeakersChanged`, remote microphone `TrackMuted`/`TrackUnmuted` (initial state read on `TrackSubscribed` and `ParticipantConnected`), local `ConnectionQualityChanged`, and `Reconnecting`/`Reconnected`. Verify with new cases in `test/components/call-media.test.ts` that each event produces the expected snapshot.
- [x] 2.2 In `stores/call.store.ts`, hold a `signals` ref that is set only from the current session's listener and reset in `releaseMedia()`. Verify with `test/components/call-store.test.ts` that signals from a replaced or released session are ignored and reset.

## 3. Store state for the view

- [x] 3.1 Make `ended` a reactive map exposed as `endedCalls`, and add a `synced` flag that becomes true after the first successful `sync()` and is cleared by `reset()`. Verify with store tests for ended retention, `synced` after a sync and after a failed sync, and `reset()`.
- [x] 3.2 Add the `viewOf(callId)` getter returning `loading | outgoing | live | elsewhere (ringing | other-device) | ended | missing`, per design.md. Verify with a store test per state, including a call held by another tab and a `RINGING` participation.

## 4. Route and navigation

- [x] 4.1 Add the `call` route (`calls/:callId`, `requiresAuth`, lazy `views/calls/CallView.vue`) and the `useCallViewRoute()` composable returning `shownCallId`. Verify with a router test that a signed-out visit redirects to login.
- [x] 4.2 In `useCalls`, push the `call` route when `localCallId` changes to a new id that the route does not already show. Verify with `test/components/use-calls.test.ts` cases for start, accept, End & accept, a failed start (no navigation), and a second tab that holds no media (no navigation).

## 5. Call view

- [x] 5.1 Build `components/call/CallTile.vue` (avatar, label, "You" tag, ringing, speaking and muted adornments, static under reduced motion) and `components/call/CallQuality.vue` (an icon and label, with warning and error types for poor and lost). Verify with component tests for each adornment and quality level.
- [x] 5.2 Build `views/calls/CallView.vue`:
  - a tile per `RINGING`/`JOINED` participant, with the current user first
  - outgoing state with a Cancel-labelled hang-up
  - live state with elapsed time and `CallControls`
  - reconnecting status
  - ended state with outcome, duration, Open room and Close
  - elsewhere state with no controls
  - loading state, and `router.replace` to the dashboard for `missing`

  Verify with a new `test/components/call-view.test.ts` covering every scenario in `specs/call-view/spec.md`.
- [x] 5.3 Implement Close (`router.back()` when `history.state.back` is set, otherwise replace to the room) and `dismissEnded()` when the view shows the call held in `lastEnded`. Verify with call-view tests for both Close paths and for no end notice after leaving.
- [x] 5.4 Add the accessible heading (the peer's label) and one `role="status"` region for calling, live, reconnecting and ended changes, with elapsed time and speaking outside it. Verify with call-view tests that each transition updates the region once and timer ticks do not.
- [x] 5.5 Add the `en` and `tr` locale keys:
  - `calls.cancel`, `calls.openCall`, `calls.you`
  - `calls.elsewhere`, `calls.ringingHere`, `calls.reconnecting`
  - `calls.peerMuted`, `calls.quality.*`
  - `calls.duration`, `calls.close`, `calls.openChat`
  - `calls.ringing`, `calls.live`, `calls.loading`

  Verify with `test/lib/locales.spec.ts`.

## 6. Banner and call bar

- [x] 6.1 Make `DirectoryCallBanner` push the `call` route, use `calls.openCall` and remove `calls.openRoom`, and hide while `shownCallId` equals the held call. Verify by updating `test/components/directory-call-banner.test.ts` for the new target and the hidden-on-view case.
- [x] 6.2 Make `CallBar` open the call view from the held row, hide the held row and its end notice on that call's view, and keep showing waiting callers there. Verify by updating `test/components/call-bar.test.ts` with the narrow-screen-on-view, waiting-caller-on-view and return-from-bar scenarios.

## 7. Design doc and changeset

- [x] 7.1 Update the Voice Calls section of `apps/panel/DESIGN.md` with the call view (stage column, tiles, speaking ring, quality, states), and note that the banner and bar open the view and step aside on it. Verify that the section names `src/views/calls/` in its source list.
- [x] 7.2 Add `.changeset/call-view.md` with an `@abinest/panel` minor bump describing the call view in user terms. Verify with `pnpm changeset status`.

## 8. Verification

- [x] 8.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/panel` and verify all pass.
- [x] 8.2 Reread the diff and delete every added comment that fails `.claude/rules/comments.md`. Verify that no narrating comments remain in the changed files.

## 9. Pull request

- [ ] 9.1 Commit the remaining work, push the branch, and open a pull request against `main`
