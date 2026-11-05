# Spec Delta

## MODIFIED Requirements

### Requirement: Thread room lists threads and replies in place

Opening `/rooms/:roomId` for an `ANNOUNCEMENT` room MUST list that room's threads, newest first, each in its own separated block. The panel MUST call this room a thread room. Each thread MUST show its author, an inert avatar, and a time label above its title, and MUST show its body when the body is non-empty. A horizontal rule MUST separate that root from its replies. Each reply MUST show an inert avatar, its author label, a time label, and its body. Each thread title MUST be a link to `/rooms/:roomId/messages/:rootId` for that root. Each thread MUST also show a separate visible control, named in the active locale, that is a link to the same path. Activating the title or that control MUST open that permalink. Activating “show all”, the reply control, a reply composer, or an edit control MUST NOT change the route. When the room is not archived, the post form MUST start closed behind a control that opens it inside a card, and that card MUST be closable from its top-right corner. A blank title MUST NOT be sent. Submitting a valid thread MUST show that thread above the confirmed threads before the write settles and MUST close the post form at submit. Each thread MUST show its three latest replies, with the newest at the bottom. When older replies exist, a control above those three MUST reveal the older replies above them. When the room is not archived, a horizontal rule on the thread MUST offer a reply control that opens a body-only composer. Submitting a valid reply MUST show that reply among the thread's replies before the write settles and MUST clear only that reply body. The thread post control and the reply control MUST NOT show a busy state for that send. The panel MUST NOT show a short-lived acknowledgement for either send. A failed thread or reply MUST keep its outgoing row, with the active-locale error code and a retry control, and MUST NOT show that error in the composer. An archived `ANNOUNCEMENT` room MUST show the same thread list, including the title and open-thread links, and MUST NOT show the post control or a reply control.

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

### Requirement: A message permalink opens the room focused on that message

Opening `/rooms/:roomId/messages/:messageId` MUST read the message by id. When the message's `roomId` differs from the path room, the panel MUST replace the location with `/rooms/:actualRoomId/messages/:messageId` and MUST focus there. An unknown message MUST show the active-locale message for `MESSAGE_NOT_FOUND` and MUST NOT show a composer. A room the caller cannot see MUST show the active-locale message for `ROOM_NOT_FOUND` and MUST NOT show a composer. For a `CHAT`, `PRIVATE`, or `GROUP` room, the panel MUST show the same room screen as `/rooms/:roomId` for that room, focused on that message. For an `ANNOUNCEMENT` room, the panel MUST show the isolated thread that contains that message and MUST NOT show that room's thread list. Opening `/rooms/:roomId` without a message id MUST keep the existing newest-page chat stream and the in-place thread list.

#### Scenario: Chat permalink stays on the message path

- **WHEN** a project member opens `/rooms/:roomId/messages/:messageId` for a chat message in that room
- **THEN** the panel stays on that path and focuses that message in the chat stream

#### Scenario: Announcement permalink hides the thread list

- **WHEN** a project member opens `/rooms/:roomId/messages/:messageId` for a message in an `ANNOUNCEMENT` room that has other threads
- **THEN** the panel stays on that path and does not show those other threads

#### Scenario: Wrong room in the path is replaced

- **WHEN** a project member opens `/rooms/:otherRoomId/messages/:messageId` and that message belongs to another visible room
- **THEN** the panel replaces the location with `/rooms/:actualRoomId/messages/:messageId` and focuses that message

#### Scenario: Unknown message

- **WHEN** a signed-in user opens `/rooms/:roomId/messages/:messageId` for an id that does not exist
- **THEN** the screen shows the active-locale message for `MESSAGE_NOT_FOUND` and no composer

#### Scenario: Selecting a thread on the room route stays put

- **WHEN** a project member on `/rooms/:roomId` activates show-all, the reply control, or an edit control on a thread
- **THEN** the route stays `/rooms/:roomId`

### Requirement: A thread permalink focuses the root or the reply

Opening a message permalink in an `ANNOUNCEMENT` room MUST show only the thread that contains the message, using the same thread block as the list (author, title, body, replies, and reply control when the room is not archived). Every reply in that thread MUST be loaded. The panel MUST NOT show other threads in that room and MUST NOT show the new-thread post control. When the message is a root, that root MUST be scrolled into view and visually distinguished. When the message is a reply, the panel MUST show that reply and MUST scroll to that reply and distinguish it. The route MUST remain `/rooms/:roomId/messages/:messageId`. The screen MUST offer a back control, named with the existing back-to-threads copy in the active locale, that opens `/rooms/:roomId` for that room. An archived thread room MUST still show that isolated thread that way and MUST NOT show a post control or a reply control.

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

### Requirement: A confirmed message time label copies its permalink

Each confirmed chat, private, group, thread-root, and thread-reply message MUST expose its time label as a link to `/rooms/:roomId/messages/:messageId` for that message. Activating the time label MUST copy the absolute URL (origin plus that path) to the clipboard, MUST show a short-lived acknowledgement in the active locale that names the copy, and MUST NOT change the route. A pending outbox row MUST NOT expose that link. Opening the link in a new browsing context MUST open that permalink.

#### Scenario: Time label copies the chat permalink

- **WHEN** a project member activates the time label of a confirmed chat message
- **THEN** the clipboard contains the absolute `/rooms/:roomId/messages/:messageId` URL for that message and a short-lived acknowledgement names the copy

#### Scenario: Time label copies without navigating

- **WHEN** a project member on `/rooms/:roomId` activates the time label of a confirmed thread root
- **THEN** the clipboard contains that root's absolute permalink, a short-lived acknowledgement names the copy, and the route stays `/rooms/:roomId`

#### Scenario: Pending row has no permalink

- **WHEN** a chat message is still in the outbox
- **THEN** that row's time label is not a permalink
