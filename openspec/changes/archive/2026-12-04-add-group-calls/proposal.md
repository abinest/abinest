# Proposal

## Why

Members of a group room cannot talk by voice. Calls work only in private rooms: a start in any other
room kind is rejected with `409 ROOM_KIND_INVALID`, and the panel shows the call control only in
private rooms. The call model already stores any number of participants, but the call rules assume
two people: the first accept wins, and a decline, a hang-up or a participant leaving the media room
ends the whole call. Tracks issue #48.

## What Changes

- Any active participant of a group room can start a call there. Every other active participant is
  rung for 30 seconds. The ring follows the 1:1 rules: it sounds whatever the room's mute state, and
  is silent only in do-not-disturb.
- Several people can accept the same ringing call. Someone still ringing when the call becomes active
  keeps ringing until the ring times out, and then becomes missed while the call goes on.
- While a group call is live, every active participant of the group can join it, including people
  who missed or declined the ring, left the call, or were added to the group during the call. This
  uses a new `POST /calls/:id/join` endpoint. `POST /calls/:id/accept` still means answering a ring.
- Declining, hanging up or leaving the media room affects only that person. The call ends when no
  joined participant is left: completed when someone besides the caller joined, otherwise cancelled
  (the caller hung up), declined (nobody is left ringing) or missed (the ring timed out).
- A participant who leaves the group or is removed from it is also removed from the call and
  disconnected from the media server, and cannot reconnect with a token they already hold.
- `call.updated` events and `GET /calls/live` reach every active participant of the group. Former
  participants of the group see nothing, matching the frozen view of a left group.
- Ending a call clears `hiddenAt` only for active participants, so it does not unarchive a left
  group. The ended-call message is written with the room's real kind.
- Everyone whose ring is missed gets a `call.missed` notification whatever the call's outcome. In a
  group its text names the group: "Ada called in Project Team".
- The call message in a group room reads the same for every viewer: who started the call, and its
  duration or outcome.
- In the panel, the room header of a group offers Start, or Join while the group has a live call, and
  the group's directory row shows that a call is live. The call view, call bar, directory banner and
  incoming call card show the group's name. Tiles are laid out as a grid.
- Someone who leaves a live group call sees "You left the call" with Rejoin, Open chat and Close. An
  active group participant who opens the view of a live group call they are not in sees who is in it
  and a Join control.
- Camera and screen share work in group calls. Only one participant shares at a time: starting a
  share while someone else shares asks for confirmation that names the current sharer, and the
  earlier share stops once the new one starts. The person whose share stopped is told why.
- The call view adds `roomKind` and `updatedAt`, so the panel can tell a group call apart and drop an
  older update of the same call.
- A new error code `CALL_ENDED` for joining a call that has ended.
- New text in English and Turkish, and a Bruno request for the join endpoint.
- 1:1 calls behave as before.
- Database: none. The existing `Call` and `CallParticipant` tables already hold any number of
  participants. No migration, no backfill.

## Capabilities

### New Capabilities

- `group-calls`: how a call in a group room rings, is answered, joined, left and ended, who can see
  it, how leaving the group removes someone from it, and how the panel offers and labels it.

### Modified Capabilities

- `voice-calls`: the start, accept, decline, hang-up, timeout, media room, event, live list, ending,
  missed notification and room header requirements change from private-only to private and group
  rules. The call view gains `roomKind` and `updatedAt`. Join also returns a media connection.
- `call-view`: a live group call of the user's group is no longer an unknown call, and the view
  offers Join or Rejoin when the user is not in that call.
- `call-screen-share`: simultaneous shares stay in 1:1 calls only. A group call has one share at a
  time with a confirmed takeover.
- `room-system-messages`: `CALL` messages can occur in group rooms, and a group's call record reads
  the same for every viewer.
- `notification-inbox`: a `call.missed` row from a group call names the group.

## Impact

- `apps/api/src/calls`: `calls.service.ts`, `call-sweeper.service.ts`, `calls.controller.ts`, a join
  DTO, `calls.mapper.ts`, `livekit.client.ts` (participant removal, join metadata), webhook handling,
  and their tests in `apps/api/test/calls`.
- `apps/api/src/rooms/rooms.service.ts`: leaving or removal ends the user's group call participation.
- `apps/api/src/realtime/realtime.publisher.ts`: group call recipients.
- `packages/contracts`: `CallView` fields, a join input, `call.missed` data fields, `CALL_ENDED`.
- `apps/panel`: call store and media session (sharer tracking, takeover), `RoomCallButton`,
  `CallView`, `CallBar`, `DirectoryCallBanner`, `IncomingCallDialog`, `CallIdentity`,
  `CallControls`, `SystemMessageRow`, `NotificationBell`, the directory group row, `en` and `tr`
  locales, panel tests.
- `bruno/calls`: a join request.
- A changeset for `@abinest/contracts`, `@abinest/api` and `@abinest/panel`.
- `abinest/docs`: the calls pages describe group calls. No environment variable, image, Compose or
  Swarm change.
- Out of scope: call recording, participant limits, a waiting room, ringing people who are added
  during a call, and showing a group call on a tab or device that does not hold it beyond what 1:1
  calls show.
