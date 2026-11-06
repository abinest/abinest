# Spec Delta

## MODIFIED Requirements

### Requirement: Outgoing rows show loading, success, and failure beside the time
A queued or in-flight entry MUST show a loading mark beside its time label. The time label MUST use the client time captured at submit until the server message replaces it. A chat entry MUST render after that room's confirmed messages, in submit order. A reply entry MUST render after that thread's visible replies, in submit order, including when the thread is showing only its latest replies. A thread-root entry MUST render above that room's confirmed threads, with the later submission above the earlier one. The outgoing row MUST show the caller's author label. On a chat, private, or group stream it MUST join the author run, showing an avatar only when the previous visible row has a different author, except that a quoted chat entry MUST start an author run and MUST show the quote bar. A thread root and a thread reply MUST each show an avatar. Those avatars and author labels MUST be person-profile hotspots. The row MUST render its body with the same message renderer as a confirmed message. When the write succeeds, the entry MUST leave the outbox, the server message MUST appear once, and that message MUST show a success mark beside its server time label until reload or sign-out. A confirmed message that this session did not just send MUST NOT show a success mark. A failed entry MUST remain in its outgoing place with a failure mark, the active-locale message for the error code, and a retry control. The panel MUST NOT show the raw server detail. The panel MUST NOT offer a control that discards the failed entry. Retry MUST send the same text again, including the same `parentId` when the entry is a chat quote, MUST show the loading mark on that same row, and MUST leave the composer draft unchanged. The loading, success, and failure marks, and the retry control, MUST have accessible names in the active locale.

#### Scenario: A loading mark sits beside the time
- **WHEN** a member submits a valid chat body
- **THEN** that row appears at the bottom of the stream with a loading mark beside its time label before the write settles

#### Scenario: A quoted outgoing row shows the quote bar
- **WHEN** a member submits a valid chat body while quoting a confirmed message
- **THEN** the outgoing row shows that quote bar and a loading mark before the write settles

#### Scenario: Success replaces the outgoing row
- **WHEN** that write succeeds
- **THEN** one server message remains at the bottom, its time label uses the server time, and a success mark sits beside that time

#### Scenario: An older message has no success mark
- **WHEN** the member opens a room whose messages were already stored
- **THEN** those messages show a time label and no success mark

#### Scenario: Failure stays on the row and retry uses the same text
- **WHEN** a send fails and the member chooses retry
- **THEN** the same row shows the active-locale error code and a retry control, then returns to the loading mark, and the composer draft is unchanged

#### Scenario: Retry keeps the parent
- **WHEN** a quoted chat send fails and the member chooses retry
- **THEN** the retry sends the same body and the same `parentId`

#### Scenario: A pending reply stays visible among the latest replies
- **WHEN** a member submits a valid reply on a thread that is showing only its three latest replies
- **THEN** the outgoing reply appears under those replies with a loading mark beside its time

#### Scenario: Pending thread roots sit above confirmed threads
- **WHEN** a member submits two valid thread titles before either write settles
- **THEN** both appear above the confirmed threads, the later submission above the earlier one
