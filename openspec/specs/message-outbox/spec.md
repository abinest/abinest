# message-outbox Specification

## Purpose

Defines how a sent chat message, thread root and thread reply are queued in memory for the duration of the session, and how the uploading, success and error states appear on the row.

## Requirements

### Requirement: One session outbox holds chat, thread, and reply drafts
The panel MUST keep one outbox for the signed-in user. The outbox MUST accept a chat, private, or group body, a thread title with an optional body, and a thread reply body. Each of those entries MAY also remember an ordered list of claimed `fileIds` together with enough local name, MIME type, and preview data to render outgoing chips or image previews. A chat, private, or group entry MAY remember a quote `parentId` and enough of the quoted author label and body preview to render the outgoing quote bar. Each entry MUST remember its room, its submitted text, the caller's name and email at submit time, and the client time of the submit. A reload MUST drop queued entries, in-flight entries, and success marks, and MUST keep that user's failed entries with their retry control, including a failed chat quote's `parentId` and quote preview and that entry's `fileIds`. Signing out MUST drop every entry, including failed entries, and every success mark. Switching rooms MUST keep entries for every room, and each room MUST show only its own entries. The outbox MUST NOT persist file bytes in `localStorage`.

#### Scenario: A chat body enters the outbox
- **WHEN** a member submits a valid body in a chat, private, or group room
- **THEN** the outbox holds that body for that room with the caller's name and email

#### Scenario: A quoted chat body enters the outbox
- **WHEN** a member submits a valid body while quoting a confirmed chat message
- **THEN** the outbox holds that body for that room together with that message's id as `parentId`

#### Scenario: A thread and a reply enter the same outbox
- **WHEN** a member submits a valid thread title and, on a thread, a valid reply body
- **THEN** both entries are in the same outbox, each on its own room and, for the reply, its own thread

#### Scenario: Reload keeps a failed quote
- **WHEN** a quoted chat send has failed and the member reloads the panel
- **THEN** that failed row is still in its room with the retry control and still quotes the same parent

#### Scenario: Reload keeps a failed entry
- **WHEN** a send has failed and the member reloads the panel
- **THEN** that failed row is still in its room with the retry control, and success marks from before the reload are gone

#### Scenario: Sign-out drops the outbox
- **WHEN** the member signs out
- **THEN** outgoing entries, including failed entries, and success marks are gone

#### Scenario: Another room keeps its entries
- **WHEN** a member leaves a room that still has an outgoing entry and opens a different room
- **THEN** the first room's entry is still there when the member returns, and the second room does not show it

#### Scenario: File-only chat enters the outbox
- **WHEN** a member submits a chat composer whose body is empty and that has one pending file
- **THEN** the outbox holds that room entry with that `fileIds` list

#### Scenario: Reload keeps failed fileIds
- **WHEN** a chat send with `fileIds` has failed and the member reloads the panel
- **THEN** that failed row still has those `fileIds` and the retry control

### Requirement: Each room sends one entry at a time
Within one room the panel MUST have at most one outgoing entry in flight. Later entries in that room MUST stay visible in submit order and MUST start only after the in-flight entry settles. A failed entry MUST stay visible and MUST NOT block later entries in that room. An entry in another room MUST be able to be in flight while the first room has its own in-flight entry.

#### Scenario: Two chat bodies stay in submit order
- **WHEN** a member submits two valid chat bodies in one room before either write settles
- **THEN** both rows appear at the bottom in submit order and only the first write is in flight

#### Scenario: A failure lets the next entry proceed
- **WHEN** the first of those two writes fails and the second has not started
- **THEN** the first row stays failed and the second write starts

#### Scenario: Another room does not wait
- **WHEN** one room has a write in flight and the member submits a valid body in a different room
- **THEN** the second room's write is in flight while the first room's write is still in flight

### Requirement: Outgoing rows show loading, success, and failure beside the time
A queued or in-flight entry MUST show a loading mark beside its time label. The time label MUST use the client time captured at submit until the server message replaces it. A chat entry MUST render after that room's confirmed messages, in submit order. A reply entry MUST render after that thread's visible replies, in submit order, including when the thread is showing only its latest replies. A thread-root entry MUST render above that room's confirmed threads, with the later submission above the earlier one. The outgoing row MUST show the caller's author label. On a chat, private, or group stream it MUST join the author run, showing an avatar only when the previous visible row has a different author, except that a quoted chat entry MUST start an author run and MUST show the quote bar. A thread root and a thread reply MUST each show an avatar. Those avatars and author labels MUST be person-profile hotspots. The row MUST render its body with the same message renderer as a confirmed message. When the entry has pending files, the row MUST show image previews and file chips under the `message-attachments` capability. When the write succeeds, the entry MUST leave the outbox, the server message MUST appear once, and that message MUST show a success mark beside its server time label until reload or sign-out. A confirmed message that this session did not just send MUST NOT show a success mark. A failed entry MUST remain in its outgoing place with a failure mark, the active-locale message for the error code, and a retry control. The panel MUST NOT show the raw server detail. The panel MUST NOT offer a control that discards the failed entry. Retry MUST send the same text again, including the same `parentId` when the entry is a chat quote and the same `fileIds` when the entry has attachments, MUST show the loading mark on that same row, and MUST leave the composer draft unchanged. The loading, success, and failure marks, and the retry control, MUST have accessible names in the active locale.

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

#### Scenario: Retry keeps fileIds
- **WHEN** a chat send with `fileIds` fails and the member chooses retry
- **THEN** the retry sends the same body and the same `fileIds`

### Requirement: Realtime and the HTTP response produce one message
When a `message.created` event matches the single in-flight entry in that room, the panel MUST retire that entry and MUST show one copy of the server message with the success mark. A match MUST be the caller's own message, in the same room, with the same body, and with the same title when the entry is a thread root. A reply match MUST also be a reply on the same thread. A chat match MUST also have the same `parentId` as the entry, treating a missing quote target as empty `parentId`. When the in-flight entry has `fileIds`, a match MUST also have the same attachment file ids in the same order. A later HTTP response with that same message id MUST NOT add a second copy. An event from another author MUST leave the in-flight entry in place. An outgoing entry that the server has not confirmed MUST NOT move the room read cursor. When a reply or a thread root succeeds before that list has any loaded page, the server message MUST still appear.

#### Scenario: The live event arrives before the HTTP response
- **WHEN** the caller's matching `message.created` event arrives while that entry is in flight, and the HTTP response arrives later with the same message id
- **THEN** the outgoing entry is gone and the stream shows one copy of that message with a success mark

#### Scenario: A quoted send matches on parentId
- **WHEN** the caller has a quoted chat entry in flight and a `message.created` event arrives with the same body and the same `parentId`
- **THEN** the outgoing entry is gone and the stream shows one copy of that quoted message

#### Scenario: Someone else's message leaves the entry in flight
- **WHEN** another author creates a message in the room while the caller's entry is in flight
- **THEN** the caller's outgoing entry stays in place with its loading mark

#### Scenario: An unconfirmed entry does not mark the room read
- **WHEN** an outgoing chat entry is visible in the active room and the server has not confirmed it
- **THEN** the panel does not mark the room read through that entry

#### Scenario: A reply appears when the reply list was empty
- **WHEN** a reply write succeeds before that thread's replies have loaded
- **THEN** the server reply is visible on the thread

#### Scenario: File-only send matches on fileIds
- **WHEN** the caller has a file-only chat entry in flight and a `message.created` event arrives with an empty body and the same attachment ids
- **THEN** the outgoing entry is gone and the stream shows one copy of that message

### Requirement: Invalid drafts never enter the outbox
A chat or reply body whose trimmed markdown exceeds 4000 characters, a thread title that is blank or longer than 120 characters, and a chat or reply whose trimmed body is empty and that has no pending files MUST NOT enter the outbox and MUST NOT be sent. The field MUST show the existing validation message.

#### Scenario: An empty chat body stays in the composer
- **WHEN** a member submits a chat composer whose trimmed markdown is empty and that has no pending files
- **THEN** the outbox gains no entry and the field shows validation

#### Scenario: A file-only chat enters the outbox
- **WHEN** a member submits a chat composer whose trimmed markdown is empty and that has one pending file
- **THEN** the outbox holds that entry
