# Proposal

## Why

A voice call has no screen of its own today. The directory banner and the call bar show the other
person's name, a timer, mute and hang-up, and nothing else: there is no way to see who is speaking,
whether the other person is muted, or why the audio went quiet. Video and screen share are on the
roadmap and will need a real stage to render into. A dedicated call view gives calls that room
without blocking the rest of the app, because it is an ordinary route inside the app shell.

## What Changes

- New route `/calls/:callId` inside the signed-in shell. The directory stays usable and nothing is
  drawn over other content. Leaving the route keeps the call and its audio, as today.
- The view has one state for each moment of a call:
  - **Calling…**, with the callee's tile ringing and a Cancel control.
  - **Live**, with elapsed time, mute and hang-up.
  - **Ended**, with the outcome and duration, a link to the call's room, and a Close control. The
    ended state stays until the user leaves.
  - **Elsewhere**, a read-only state for a live call this tab holds no media for (another tab or
    device, or an incoming call that is still ringing).
- A call id this tab does not know about after the calls have loaded is treated as not found, and
  the route redirects to the dashboard.
- Starting, accepting, or End & accept takes this tab to the call's view as soon as it begins
  holding the call.
- The view shows each participant as a tile built from the call's participant list, and shows live
  media signals: who is speaking, whether the other person is muted, this tab's connection quality,
  and a reconnecting state. All of these come from the media server connection the panel already
  holds. No API change is needed.
- The directory banner and the narrow-screen call bar stay as the call's "away" state. Activating
  the participant in either now opens the call view instead of the room. On the held call's own view
  they do not repeat the held call or its end notice. Waiting callers still appear in the call bar.
- Not in this change: picking the microphone or speaker, a room chat panel inside the view, and a
  floating video tile shown while away from the view. The tile arrives with video and screen share.

No persisted data, API endpoint, contract, environment variable or deployment file changes.

## Capabilities

### New Capabilities
- `call-view`: the panel's dedicated call route, covering its states, participant tiles, live media
  signals, navigation into and out of it, and how unknown calls are handled.

### Modified Capabilities
- `voice-calls`: "Caller sees one ringing state" now places the ringing, declined and no-answer
  states in the call view. "The call bar persists across routes" and "The directory shows the held
  call above the account menu" now open the call view instead of the room, and step aside on the
  held call's own view.

## Impact

- `apps/panel` only:
  - router: new `call` route.
  - `stores/call.store.ts`: reactive ended calls, first-sync readiness, media signal state.
  - `lib/call-media.ts`: forward LiveKit speaker, mute, quality and reconnect events.
  - `composables/useCalls.ts`: navigate when this tab starts holding a call.
  - new `views/calls/CallView.vue` and tile components under `components/call/`.
  - `CallBar.vue`, `DirectoryCallBanner.vue`: changes covered by the `voice-calls` deltas above.
  - locales `en` and `tr`.
  - `apps/panel/DESIGN.md`, Voice Calls section.
- No new dependencies: `livekit-client` already exposes the needed events.
- Self-hosters and plugin developers are not affected, so the `abinest/docs` repository needs no
  update.
- A changeset for `@abinest/panel` (minor).
