# Spec Delta

## MODIFIED Requirements

### Requirement: Chat, private, and group rooms share one stream
Opening `/rooms/:roomId` for a `CHAT`, `PRIVATE`, or `GROUP` room MUST show that room's messages as one stream. The page title MUST be the room name for `CHAT` and `GROUP`, and the other participant's name for `PRIVATE`. Messages on screen MUST read oldest at the top and newest at the bottom. The first view MUST show the newest page. When more older messages exist, the user MUST be able to load them, and those messages MUST appear above the messages already shown. Each message MUST show its author label, a time label, its body, and its attachments below the body under the `message-attachments` capability. The author label MUST be the author's name when present, and the author's email otherwise. The first message in a run from the same author MUST show one avatar. That avatar and the author label MUST be person-profile hotspots. Later messages in that run MUST NOT repeat the avatar. The stream MUST fill the remaining page height. When the `CHAT` room is not archived, the composer MUST stay at the bottom of the page. The message field and the send control MUST sit on one row and MUST align with each other vertically. The composer MUST accept a body and pending files. It MUST NOT offer a title. A blank body MUST NOT be sent unless at least one pending file has a file id. Submitting a valid payload MUST show that body and pending files at the bottom of the stream before the write settles and MUST leave the composer empty and editable. The send control MUST NOT show a busy state for that send and MUST stay able to submit another valid payload. A draft typed after the submit MUST remain when that send settles. When the write succeeds, the server message MUST appear once at the bottom of the stream. The panel MUST NOT show a short-lived acknowledgement for that send. A failed send MUST keep the outgoing row in the stream with the active-locale error code and a retry control, and MUST NOT show that error in the composer. A room the caller cannot see MUST show the active-locale message for `ROOM_NOT_FOUND` on that screen and MUST NOT show a composer. An archived `CHAT` room MUST show the same stream and MUST NOT show a composer.

#### Scenario: Chat opens on the newest messages
- **WHEN** a project member opens a chat room that has more than one page of messages
- **THEN** the stream shows the newest page with the latest message at the bottom and offers a way to load older messages above

#### Scenario: Member sends a body
- **WHEN** a project member submits a non-blank body in a chat, private, or group room
- **THEN** the body appears at the bottom of the stream before the write settles, the composer is empty and editable, and the send control is not busy

#### Scenario: A draft typed during the send remains
- **WHEN** a project member submits a non-blank body, types a new draft while that send is in flight, and the send then succeeds
- **THEN** the new draft remains in the composer and one copy of the sent message remains at the bottom of the stream

#### Scenario: Blank body is not sent
- **WHEN** a project member submits an empty body and has no pending files
- **THEN** the panel does not send a message

#### Scenario: Missing room stays on the screen
- **WHEN** a signed-in user opens a room they cannot see
- **THEN** the screen shows the active-locale message for `ROOM_NOT_FOUND` and no composer

#### Scenario: Archived chat has no composer
- **WHEN** a project member opens a chat room whose `archivedAt` is set
- **THEN** the screen shows that room's messages and no composer

#### Scenario: File-only send appears in the stream
- **WHEN** a project member submits an empty body with one pending file id in a chat room
- **THEN** that outgoing row appears at the bottom with the file preview before the write settles

#### Scenario: Confirmed image sits under the body
- **WHEN** a chat message has a PNG attachment
- **THEN** the stream shows that image below the body

### Requirement: Thread room lists threads and replies in place
Opening `/rooms/:roomId` for an `ANNOUNCEMENT` room MUST list that room's threads, newest first, each in its own separated block. The panel MUST call this room a thread room. Each thread MUST show its author, an avatar, and a time label above its title, MUST show its body when the body is non-empty, and MUST show its attachments below the body under the `message-attachments` capability. A horizontal rule MUST separate that root from its replies. Each reply MUST show an avatar, its author label, a time label, its body, and its attachments. Those avatars and author labels MUST be person-profile hotspots. Each thread title MUST be a link to `/rooms/:roomId/messages/:rootId` for that root. Each thread MUST also show a separate visible control, named in the active locale, that is a link to the same path. Activating the title or that control MUST open that permalink. Activating “show all”, the reply control, a reply composer, or an edit control MUST NOT change the route. When the room is not archived, the post form MUST start closed behind a control that opens it inside a card, and that card MUST be closable from its top-right corner. A blank title MUST NOT be sent. Submitting a valid thread MUST show that thread above the confirmed threads before the write settles and MUST close the post form at submit. Each thread MUST show its three latest replies, with the newest at the bottom. When older replies exist, a control above those three MUST reveal the older replies above them. When the room is not archived, a horizontal rule on the thread MUST offer a reply control that opens a body-only composer that also accepts pending files. Submitting a valid reply MUST show that reply among the thread's replies before the write settles and MUST clear only that reply body and its pending files. The thread post control and the reply control MUST NOT show a busy state for that send. The panel MUST NOT show a short-lived acknowledgement for either send. A failed thread or reply MUST keep its outgoing row, with the active-locale error code and a retry control, and MUST NOT show that error in the composer. An archived `ANNOUNCEMENT` room MUST show the same thread list, including the title and open-thread links, and MUST NOT show the post control or a reply control.

#### Scenario: Thread list separates roots
- **WHEN** a project member opens a thread room that has two threads
- **THEN** the screen shows the two threads, newest first, as separate blocks, and stays on `/rooms/:roomId`

#### Scenario: Title opens the thread permalink
- **WHEN** a project member on `/rooms/:roomId` activates a thread title
- **THEN** the panel opens `/rooms/:roomId/messages/:rootId` for that root

#### Scenario: Open control opens the thread permalink
- **WHEN** a project member on `/rooms/:roomId` activates the separate open-thread control on a thread
- **THEN** the panel opens `/rooms/:roomId/messages/:rootId` for that root

#### Scenario: Older replies open above the latest
- **WHEN** a project member opens a thread that has more than three replies and chooses to show all
- **THEN** the three latest replies stay visible and the older replies appear above them, and the route stays unchanged

#### Scenario: Member posts a root
- **WHEN** a project member opens the post control and submits a title and an optional body
- **THEN** the new thread appears above the confirmed threads before the write settles, the post form closes, and the post control is not busy

#### Scenario: Member sends a reply
- **WHEN** a project member submits a non-blank reply on a thread
- **THEN** the reply appears among that thread's replies before the write settles, the reply field is empty and editable, and the reply control is not busy

#### Scenario: Archived thread room has no post control
- **WHEN** a project member opens a thread room whose `archivedAt` is set
- **THEN** the screen shows that room's threads and neither a post control nor a reply control

#### Scenario: Thread root shows an attached image
- **WHEN** a thread root has a PNG attachment
- **THEN** that block shows the image below the body

#### Scenario: File-only reply
- **WHEN** a project member submits an empty reply body with one pending file id
- **THEN** that reply appears among the thread's replies with the file preview before the write settles

### Requirement: A thread permalink focuses the root or the reply
Opening a message permalink in an `ANNOUNCEMENT` room MUST show only the thread that contains the message, using the same thread block as the list (author, title, body, attachments, replies, and reply control when the room is not archived). Every reply in that thread MUST be loaded. The panel MUST NOT show other threads in that room and MUST NOT show the new-thread post control. When the message is a root, that root MUST be scrolled into view and visually distinguished. When the message is a reply, the panel MUST show that reply and MUST scroll to that reply and distinguish it. The route MUST remain `/rooms/:roomId/messages/:messageId`. The screen MUST offer a back control, named with the existing back-to-threads copy in the active locale, that opens `/rooms/:roomId` for that room. An archived thread room MUST still show that isolated thread that way and MUST NOT show a post control or a reply control.

#### Scenario: Root permalink focuses the thread
- **WHEN** a project member opens a permalink for a thread root
- **THEN** that thread is the only thread on screen, distinguished, other threads in the room are absent, the new-thread post control is absent, and the path still includes that message id

#### Scenario: Reply permalink reveals the reply
- **WHEN** a project member opens a permalink for a reply that is not among the three latest replies
- **THEN** that reply is visible, distinguished, other threads in the room are absent, and the path still includes that reply id

#### Scenario: Back returns to the thread list
- **WHEN** a project member on an announcement permalink activates the back control
- **THEN** the panel opens `/rooms/:roomId` for that room and shows that room's thread list

#### Scenario: Archived isolated thread has no reply control
- **WHEN** a project member opens a permalink in a thread room whose `archivedAt` is set
- **THEN** the isolated thread is on screen and neither a post control nor a reply control is shown

#### Scenario: Isolated thread shows attachments
- **WHEN** a project member opens a permalink for a thread whose root has an attached PNG
- **THEN** that isolated thread shows the image below the body
