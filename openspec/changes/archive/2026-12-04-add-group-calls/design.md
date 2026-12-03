# Design

## Context

See proposal.md for motivation and the delta specs for the required behavior.

- `apps/api/src/calls/calls.service.ts` holds every call transition. Each one runs in a Prisma
  transaction and claims its change with a conditional `updateMany` on `Call.status`, for example
  `RINGING -> ACTIVE` on accept. `endCall()` moves the call to `ENDED`, sets `JOINED -> LEFT` and
  `RINGING -> MISSED`, writes the `CALL` message with `roomKind: "PRIVATE"`, and clears `hiddenAt` for
  every room participant. `publishEnded()` emits after commit, and `notifyMissed()` notifies only for
  `MISSED` and `CANCELLED` outcomes.
- `Call.liveRoomId` (unique) holds one live call per room. `CallParticipant.liveUserId` (unique) holds
  one joined call per user. Both stay as they are.
- `RealtimePublisher.emitCallUpdated(view)` sends to the users in `view.participants`.
  `listLive()` filters on the caller's participant state.
- `call-sweeper.service.ts` ends `RINGING` calls past `ringExpiresAt` from a local timer and a
  2-second database sweep, and ends `ACTIVE` calls whose media room disappeared.
- `livekit.client.ts` issues tokens, lists rooms and verifies webhooks. The webhook handles
  `participant_left` and `room_finished` only. LiveKit's `removeParticipant` disconnects a
  participant, but the SDK documents that they can reconnect with a token they still hold. Tokens live
  10 minutes.
- `rooms.service.ts` `removeParticipant()` locks the group (an `updateMany` on the `Room` row), writes
  the `PARTICIPANT_LEFT` or `PARTICIPANT_REMOVED` message and sets `leftAt`.
- Panel: `call.store.ts` keeps live calls keyed by id and drops an update only when its status rank is
  lower. `otherParticipantOf()` labels every call surface. `call-media.ts` keeps one `remoteScreen`
  (the last subscribed screen track wins, and any unsubscribe clears it). `RoomView.vue` renders
  `RoomCallButton` only for `PRIVATE` rooms.

## Goals / Non-Goals

**Goals:**
- Leave the private call path as it is. Group rules sit beside it and share its helpers.
- Keep the database as it is: no migration.
- Keep every group transition race-safe across API replicas.

**Non-Goals:**
- Enforcing one screen share on the server.
- Ringing people who are added during a call, or limiting the number of participants.

## Decisions

### D1. Lock the call row, then decide

Each group call transition starts by locking the call row with
`tx.call.updateMany({ where: { id, status: { not: "ENDED" } }, data: { updatedAt: new Date() } })`.
An ended call matches nothing, so its row stays untouched. Then the transition reads the participants,
applies the participant change and runs `settle()`:

```
status ACTIVE  and joined == 0   -> end COMPLETED
status RINGING and joined == 0   -> end CANCELLED
status RINGING and ringing == 0  -> end DECLINED
otherwise                        -> call stays live
```

Ending reuses `endCall()`: `JOINED -> LEFT` and `RINGING -> MISSED`.

The status-conditional `updateMany` is enough for private calls, because every change there moves
`Call.status`. In a group call, most changes touch only participants. Two of them can each see the
other still `JOINED`, and the call then stays live with nobody in it. The row lock makes them run one
at a time. The same update moves `updatedAt`, which the call view uses as its version (D6). Once the
lock is held, the transition writes `updatedAt` a second time: an update that waited for the lock
carries a time from before the wait, which can be older than the version already published. An
`UPDATE` takes the lock, so this needs no raw `SELECT ... FOR UPDATE`. Private transitions also move
`updatedAt` through Prisma's `@updatedAt`, because they update the call row.

Lock order is always `Call` before `Room`. Ending a call locks the call row and then updates the room
row, because `writeSystemMessage` increments the room's message sequence. A group removal therefore
locks the room's live call before it locks the group (D5). Otherwise a removal and the last hang-up
could deadlock. Call transitions take no other room lock, and read room membership without one.

Making every call transition lock the room first was considered and rejected. Updating the `Room` row
moves its `updatedAt`, which orders the directory, so that lock would need a raw
`SELECT ... FOR UPDATE`.

```mermaid
flowchart TD
  subgraph API["CallsService (one Prisma transaction)"]
    A[start / accept / join / decline / hangup / webhook / group leave] --> L["lock Call row<br/>(update updatedAt)"]
    L --> P[apply participant change<br/>JOINED / DECLINED / LEFT / MISSED]
    P --> S{settle}
    S -->|still live| K[commit]
    S -->|no one joined or ringing| E["endCall:<br/>JOINED->LEFT, RINGING->MISSED,<br/>CALL message with room kind,<br/>clear hiddenAt for active participants"]
    E --> K
  end
  K --> R["recipients:<br/>private -> call participants<br/>group -> active group participants (+ removed user)"]
  R --> U[call.updated to each recipient]
  K --> N[call.missed for every participant who became MISSED]
  K --> D{ended?}
  D -->|yes| M[directory.changed to active participants,<br/>message.created, unread]
  K --> X{someone removed from the group?}
  X -->|yes| LK[LiveKit removeParticipant]
```

### D2. One join path for accept and join in groups

`acceptGroup()` and `join()` share `joinGroupCall(tx, userId, callId, endActive)`. It locks the call,
requires status `RINGING` or `ACTIVE` (otherwise `CALL_ENDED`), and requires an active `GROUP` room
participant row (otherwise `CALL_NOT_FOUND`). It upserts the `CallParticipant` row to `JOINED` with
`joinedAt` now, `leftAt` null and `liveUserId` set, and moves a `RINGING` call to `ACTIVE` with
`answeredAt`. Accept adds one precondition: the participant must be `RINGING`, otherwise
`CALL_NOT_RINGING`.

The busy check reads `callParticipant.findUnique({ where: { liveUserId } })`, as accept does today. If
that call is the same call, the result is `CALL_BUSY`. If it is another call and `endActive` is set,
the user leaves it with that call's own rule: the private `endByHangUp()`, or the group leave. A
unique violation on `liveUserId` still maps to `CALL_BUSY`.

`POST /calls/:id/join` uses a strict DTO identical to the accept DTO. In the contracts, the join input
is an alias of the accept input.

### D3. Recipients are computed by the service

`emitCallUpdated(view, userIds)` takes the recipients explicitly.

- **Private calls:** the call participants, as today.
- **Group calls:** the active room participants (`leftAt: null`), read after commit. A group removal
  adds the removed user for that one event.

`listLive()` uses one `findMany` with an `OR`:

```
participants: some { userId, state in [RINGING, JOINED] }
room: { kind: GROUP, participants: some { userId, leftAt: null } }
```

The ended-call path uses the same active participant ids for `directory.changed`. `hiddenAt` is
cleared with `roomParticipant.updateMany({ where: { roomId, leftAt: null, hiddenAt: { not: null } } })`.
`CallRef` gains the room kind, so `writeSystemMessage` gets the real `roomKind`.

### D4. Media sessions are matched by join time

`createConnection(callId, userId, joinedAt)` writes `joinedAt.toISOString()` into the token's
metadata. The webhook compares the reported participant's metadata with the stored `joinedAt`.

- **`participant_left`:** applies only when the metadata matches. A token without metadata, issued
  before this change, counts as matching, so calls that are live during the upgrade still end.
- **`participant_joined`:** a new handled event. When the user's participation is not `JOINED`, or
  the metadata does not match, the API calls `removeParticipant`.
- **Group removal:** after the room transaction commits, the API calls `removeParticipant` directly.

`LiveKitClient` gains `removeParticipant(callId, userId)`. A not-found error and an unreachable server
are logged and ignored.

This rejects a stale `participant_left` without a schema change. A per-join session id column was
considered and rejected, because `joinedAt` already identifies the join.

### D5. Group membership changes call into the calls service

`CallsModule` exports `CallsService`, and `RoomsModule` imports `CallsModule`. The existing
`removeParticipant()` transaction calls it twice:

1. Before `lockGroup()`, `calls.lockRoomCall(tx, roomId)` locks the live call of that room, if there
   is one (D1 lock order).
2. After `leftAt` is set, `calls.leaveGroupCall(tx, roomId, userId)` looks the live call up again,
   sets the user's `JOINED` or `RINGING` row to `LEFT`, runs `settle()`, and returns what to publish.

The second lookup also finds a call that started after step 1. Locking that one happens while the room
is held, which is the reverse order. A deadlock then needs the new call to end within the same few
milliseconds, and that is preferred over leaving the removed user in it.

After commit, `RoomsService` calls `calls.publish(result)`, which emits the events (D1, D3), sends
notifications and disconnects the user from the media server.

### D6. Missed rings are tracked per participant

Every transition returns the user ids it moved to `MISSED`, and the publish step notifies exactly
those users. This replaces the outcome check, and gives the same result for private calls.

- **`roomKind`:** taken from the room.
- **`roomName`:** for a group, `groupDisplayName(room.name, activeParticipants, recipientId)`, the same
  name the directory shows that recipient. For a private room it is null.
- **Stored title:** names the group, as in "Missed call from Ada in Project Team".

The sweeper keeps its `RINGING` call query. A second query finds `ACTIVE` group calls whose
`ringExpiresAt` has passed and which still have a `RINGING` participant. The ring timer and the sweep
both call `timeout(callId)`, which branches on status: a `RINGING` call ends `MISSED`, and an
`ACTIVE` group call moves only its ringing participants to `MISSED`. The `(status, ringExpiresAt)`
index serves both queries.

### D7. Panel: one label, one version, one store path

- **Contracts:**
  - `callViewSchema` gains `roomKind` (`PRIVATE` or `GROUP`) and `updatedAt`.
  - `callMissedNotificationDataSchema` gains optional `roomKind` and nullable optional `roomName`, so
    rows stored before this change still parse.
  - `ErrorCode` gains `CALL_ENDED` (`409`).
- **Store versioning:** `apply()` drops a view whose `updatedAt` is older than the known one, in
  addition to the existing ended-call guard.
- **Releasing media:** when the user's participation in the call this tab holds is no longer
  `JOINED`, `apply()` releases the media.
- **Join:** the store gets `join(callId, input)` on the existing `connectTo()` path.
- **Labels:** a `useCallLabel()` composable returns the group's directory name for a group call, read
  from the directory query cache with an active-locale fallback, and `personLabel(peer)` for a private
  call. Every surface that uses `otherParticipantOf()` for a label switches to it. `CallIdentity` gets
  a group variant that shows the group icon used in the directory row instead of a person avatar.
- **`viewOf()`:** returns a new `joinable` kind with `left: boolean` for a live group call when the
  user is not `RINGING` or `JOINED` and this tab holds no media. `CallView.vue` renders it with Join or
  Rejoin, Open chat and Close.
- **Room header:** `RoomCallButton` takes the room kind. In a group it shows Start or Join.
  `RoomView.vue` renders it for `GROUP` rooms too.
- **Directory:** the group row in `DirectoryTree.vue` shows a phone mark when `callInRoom(room.id)` is
  set.
- **Tile layout:** `.call-view-tiles` becomes a CSS grid with
  `repeat(auto-fit, minmax(12rem, 1fr))`. Empty tracks collapse, so the two tiles of a 1:1 call stay
  side by side and fill the stage; `auto-fill` would keep them narrow.

### D8. One screen share in group calls, enforced by the panel

`connectCallMedia()` gets an `exclusiveShare` option, true for group calls.

- **Showing the latest share:** the session keeps remote screens in the order they started. The
  shown `remoteScreen` is the latest one, with its `userId`, so an unsubscribe of an older share no
  longer clears the newer one.
- **Takeover:** when a remote `ScreenShare` publication arrives (`TrackPublished`) while this tab is
  sharing and `exclusiveShare` is set, the session stops its own share and reports
  `shareReplacedBy: userId`. The call view shows that in a status notice.
- **Confirmation:** in `CallControls`, Share in a group call with a remote share opens an
  `NPopconfirm` that names the sharer. Its positive button calls `startScreenShare()` with nothing
  awaited before it, so the click still counts as the user action Safari requires.
- **Sharer name:** the screen stage label and `useCallShareMarks()` name the sharer through
  `remoteScreen.userId`, not through the other participant.

## Risks / Trade-offs

- **[Two shares start at once and both stop]** → Each tab sees the other's publication and stops
  itself. This is rare and recovered by sharing again. A deterministic tie-break was rejected, because
  it would need the two tabs to agree on which publication came first.
- **[A modified client ignores the takeover]** → Viewers still see only the latest share. Enforcing a
  single share on the server needs a share endpoint and LiveKit permission updates, which is out of
  scope.
- **[A call starts while a participant is being removed]** → `start()` reads membership without a
  lock, so a call committed after the second lookup in D5 can still include the removed user. Accept
  and join reject them, and their ring times out. If they started the call, they stay in it until they
  hang up. The window is a few milliseconds. Locking the room in `start()` was rejected for the reason
  in D1.
- **[Two users switch to each other's calls with `endActive` at once]** → Each transaction locks its
  target call and then the other one, so they can deadlock. PostgreSQL aborts one, which fails without
  writing anything and can be retried.
- **[LiveKit is unreachable while someone is removed]** → Their participation is already `LEFT`, so
  their panel releases the media on the `call.updated` it receives. A later reconnect with the old
  token is removed by the `participant_joined` check.
- **[Two transitions in the same millisecond share an `updatedAt`]** → The panel treats an equal
  `updatedAt` as current and applies it. Out-of-order delivery of two events within one millisecond can
  briefly show the earlier one, until the next update or reconnect.
- **[Large groups create many rows and notifications]** → One `CallParticipant` row and at most one
  notification per active participant per call. That is acceptable without a participant limit.
- **[A former participant with a stale panel]** → After removal they stop receiving events. Their
  panel drops the call on the next `GET /calls/live`, and the removal event already released the
  media.

## Migration Plan

- No database migration, environment variable, image or Compose change.
- The panel is served from the same image as the API, so the new contract fields ship together.
- Rollback means deploying the previous image. Group calls created meanwhile are ordinary `Call` rows:
  the previous version cannot start new group calls, but its sweeper and webhook still end the live
  ones.

## Manual verification

- Three people in a group: start, two answer, the third misses and gets a notification, then joins
  from the room header.
- Hang up as one of three: the view shows "You left the call", and Rejoin works.
- Remove a joined participant from the group: their call disconnects and their camera and screen
  capture stop.
- The directory call mark appears and disappears for every active participant, but not for a former
  one.
- Screen share takeover: the confirmation names the sharer, the earlier sharer sees the notice, and
  viewers switch to the new screen.
- The incoming card, call bar, directory banner and call view show the group name, both for a named
  and an unnamed group.
- A 1:1 call still behaves as before, including both sharing at once.
- Turkish locale for the new text.
