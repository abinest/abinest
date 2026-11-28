# Design

## Context

See proposal.md for motivation and specs/ for the required behaviour.

- `stores/call.store.ts` owns every live call (`calls`), the call this tab holds media for
  (`localCallId`, `current`), mute, and the call that ended while held (`lastEnded`). Ended calls go
  into a plain, non-reactive `Map` (`ended`) that only guards against stale events.
- `lib/call-media.ts` is the only importer of `livekit-client`, which it loads lazily. Today it
  listens to `TrackSubscribed`, `TrackUnsubscribed` and `Disconnected` only, and returns
  `{ setMuted, disconnect }`.
- `composables/useCalls.ts` is mounted once in the shell. It applies `call.updated` events,
  reconciles with `GET /calls/live` on every connect, and handles unload.
- There is no `GET /calls/:id`. On the client, the only way to know a call is the live list plus
  whatever this tab saw end. Per the specs, that set is what decides "not found".
- Media lives in the store, not in a component, so a route can mount and unmount freely without
  touching audio.

## Goals / Non-Goals

**Goals:**
- One view component per call, reached by route and rendered from store state only.
- Media signals flow from LiveKit into the store as plain reactive data. Components never touch a
  LiveKit object.
- Tile layout keyed by participant, so later video and group calls change tile contents only.

**Non-Goals:**
- No new API endpoint, contract or schema change.
- No device selection, chat panel, or away-from-view video tile.
- No change to how calls start, ring, end or reconcile on the server.

## Decisions

### Route and layout
`/calls/:callId`, route name `call`, `meta.requiresAuth`, lazy `views/calls/CallView.vue`. It uses
the same fill content area as room routes, in three bands: a header strip (the peer's name, status
or elapsed time, connection quality), a stage of equal tiles that takes the remaining height and
stacks them when it is narrow, and a bottom bar for the controls. The bar keeps one height in every
state: live controls, Open chat and Close once ended, or the note for a call held elsewhere. It is
not a room route, so `isRoomRouteName` stays unchanged.

*Alternative:* a room-docked stage above the messages. Rejected because video and screen share need
the full content area.

### Navigating when the tab starts holding a call
`useCalls` watches `localCallId`. When it changes to a new non-null id, it calls
`router.push({ name: "call", params: { callId } })`, unless the route already shows that id. This
covers start, accept, End & accept from the card, and End & accept from the waiting notice, all from
one place. `localCallId` is set once the server accepts and the call is not already ended, before
the audio connects. A denied microphone or a rejected request therefore never navigates, while an
audio failure leaves the tab on the view in the ended state.

*Alternative:* navigate only after the audio connects. Rejected because "Calling…" would wait for
the media connection, and it needs a second store marker.

*Alternative:* push inside each caller (`RoomCallButton`, `IncomingCallDialog`,
`CallWaitingNotice`). Rejected because it is three copies of the rule and easy to miss in a fourth.

### Resolving what the view shows
A store getter `viewOf(callId)` returns a discriminated state. The checks run in this order, so a
call this tab holds or saw end shows even before the first load:

```
ended      the call is in endedCalls
loading    this tab is hanging the call up
held       localCallId === id and the call is live  -> outgoing (RINGING) | live
elsewhere  the call is live, own state is RINGING or JOINED, localCallId !== id
           -> sub-reason: ringing (own state RINGING) | other-device
loading    none of the above and !synced
missing    none of the above and synced
```

To support it:
- `ended` becomes a `shallowReactive(new Map())`, exposed read-only as `endedCalls`. It is cleared by
  `reset()` on sign-out, as now. It stays per tab and is not persisted, which is what the
  "ended call after reload redirects" scenario needs.
- `synced` is a ref that turns true after the first successful `sync()`, and false again on
  `reset()`.

`missing` makes the view `router.replace({ name: "dashboard" })`.

Two transient cases would otherwise read as `elsewhere`. While this tab hangs up, media is released
before the server confirms, so `viewOf` returns `loading` for that id until the request settles.
While this tab accepts, the realtime update can arrive before the response, so the view treats an
`other-device` result as loading while `joining` is true.

### Ended state vs the bar's end notice
The bar's 6-second end notice reads `lastEnded`. The view reads `endedCalls`, so dismissing the
notice never clears the view. When the view shows the ended state of the call in `lastEnded`, it calls
`dismissEnded()`, so leaving the view later does not pop up a stale notice.

### Close
If `router.options.history.state.back` (set by vue-router for in-app navigation) is non-null, Close
runs `router.back()`. Otherwise it runs `router.replace` to the call's room. "Open chat" always runs
`router.push` to the room.

### Media signals
`connectCallMedia` takes a listener and reports a small snapshot:

```ts
interface CallMediaSignals {
  speaking: ReadonlySet<string>;      // user ids (LiveKit identity === user id)
  remoteMuted: ReadonlySet<string>;   // remote participants whose microphone is muted
  quality: "excellent" | "good" | "poor" | "lost" | "unknown"; // local participant
  reconnecting: boolean;
}
```

It subscribes to `ActiveSpeakersChanged`, `TrackMuted` and `TrackUnmuted` (remote microphone only),
`ConnectionQualityChanged` (local participant only), and `Reconnecting` / `Reconnected`. It reads the
initial remote mute state on `TrackSubscribed` and on `ParticipantConnected`, so a peer who was muted
before we joined shows correctly, and it reads participants already in the room right after
connecting, because they emit no `ParticipantConnected`. `ParticipantDisconnected` drops that
participant's marks, and nothing is reported after disconnect. The store keeps one `signals` shallow ref, sets it from the listener while
the session is the current one, and resets it in `releaseMedia()`. The current user's own muted state
keeps coming from `muted`, not from LiveKit.

*Alternative:* expose the LiveKit `Room` and let components subscribe. Rejected because it leaks the
lazily loaded library into components and tests, and the snapshot is all the UI needs.

### Banner and bar suppression
A small composable `useCallViewRoute()` returns `shownCallId` (the route's `callId` when the route is
`call`, otherwise null). `CallView` also uses it, so that leaving the route never reads as an
unknown call.
- `DirectoryCallBanner` hides when `shownCallId === calls.current?.id`.
- `CallBar` hides the held row, the end notice and its "Calling…" announcer for that id, since the
  view carries all three, but keeps waiting callers.
- The held row's identity becomes a button. A live region inside a button is not reliably announced,
  so "Calling…" is announced from the bar's hidden announcer at every width.
- Both "open" actions push the `call` route. The i18n key `calls.openRoom` becomes `calls.openCall`
  ("Open the call with {name}"). Its only users are these two components.

### Components
- `views/calls/CallView.vue`: resolves the state, owns the redirect, heading, live region and
  controls.
- `components/call/CallTile.vue`: a borderless embedded `NCard` with a 112px avatar, label, a "You" tag,
  and ringing, speaking and muted adornments. Props are a participant, `self`, `ringing`, `speaking`
  and `muted`, so video can later replace the face without changing callers.
- `components/call/CallQuality.vue`: an icon and label. Poor and lost use the warning and error
  types.
- The live and outgoing controls reuse `CallControls` through its `dock` variant, which leaves the
  banner and call bar unchanged. In the outgoing state the hang-up button is
  labelled `calls.cancel`.
- `composables/useCallEndStatus.ts`: the declined, no-answer or ended text, shared by the view and
  the call bar.

```mermaid
flowchart LR
  LK[LiveKit Room] -- speakers / mute / quality / reconnect --> CM[call-media.ts]
  CM -- signals snapshot --> ST[(call.store)]
  WS[call.updated / GET /calls/live] --> UC[useCalls] --> ST
  ST -- localCallId set --> UC -- router.push call --> RT[/calls/:callId/]
  RT --> CV[CallView]
  ST -- viewOf / signals / muted --> CV
  CV --> TL[CallTile x N]
  CV --> CC[CallControls]
  CV --> CQ[CallQuality]
  ES[useCallEndStatus] --> CV
  ES --> CB
  ST --> DB[DirectoryCallBanner]
  ST --> CB[CallBar]
  RT -- shownCallId --> DB
  RT -- shownCallId --> CB
```

```mermaid
stateDiagram-v2
  [*] --> loading
  loading --> missing: synced, unknown id
  loading --> outgoing
  loading --> live
  loading --> elsewhere
  loading --> ended
  outgoing --> live: ACTIVE
  outgoing --> ended: DECLINED / MISSED / CANCELLED
  live --> reconnecting: Reconnecting
  reconnecting --> live: Reconnected
  reconnecting --> ended: Disconnected -> hang up
  live --> ended: hang up / peer left
  elsewhere --> live: accepted in this tab
  elsewhere --> ended
  missing --> [*]: replace dashboard
  ended --> [*]: Close / Open chat
```

### Accessibility
The view heading is the peer's label. One visually hidden `role="status"` region holds a
state-change phrase (calling, live, reconnecting, ended outcome). The elapsed time and speaking
indicator sit outside it. The speaking ring never animates, and the ringing pulse stops under
`prefers-reduced-motion`.

## Risks / Trade-offs

- [`ActiveSpeakersChanged` fires often] → The listener replaces one ref per event, and tiles compare
  by id. The cost is negligible for two people, and the set size grows only with group calls.
- [`history.state.back` is a vue-router state shape] → It is the documented field vue-router
  writes. If it is missing, the fallback is the room, which is always a valid target.
- [A deep link to an ended call redirects even though the user took part] → Accepted. The specs
  define "seen end in this tab", and there is no read endpoint for past calls. A call record already
  exists in the room's stream.
- [The watch-based navigation could fire on a reconnect that re-sets `localCallId`] → `localCallId`
  is only ever set in `connectTo`, so the watch is guarded by "changed to a different id" and by
  "route already shows it".
- [The view is open in two tabs] → Only the holding tab shows controls. The other shows the
  elsewhere state, consistent with the existing reconcile rule.

## Migration Plan

Panel-only and additive. Rolling back the panel build restores the banner-only behaviour. No data to
migrate.

## Manual verification

- Start a call from a private room: the call view opens with "Calling…" and the callee tile pulses.
  Cancel ends it, and Close returns to the room.
- Accept from the incoming card on a project page: the view opens. Leave for another page: the banner
  (wide) or call bar (narrow) shows the call. Activating it returns to the view.
- On the call view, the directory banner is absent on wide screens and no call bar shows on narrow
  screens. A second incoming call still appears in the call bar.
- Peer mutes: the muted adornment shows. Speaking rings follow who talks. Turn the network off
  briefly: reconnecting shows, then clears.
- Peer hangs up: the ended state stays with the duration. No end notice pops up after leaving.
- Open the call view URL in a second tab: elsewhere state, no controls. Open a random call id: you
  are redirected to the dashboard.
- Light and dark themes, reduced motion, and keyboard-only operation.
