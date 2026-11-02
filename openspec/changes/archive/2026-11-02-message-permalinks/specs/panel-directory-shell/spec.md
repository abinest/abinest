# Spec Delta

## ADDED Requirements

### Requirement: A message permalink opens the room focused on that message
Opening `/rooms/:roomId/messages/:messageId` MUST show the same room screen as `/rooms/:roomId` for that room, focused on that message. The panel MUST read the message by id. When the message's `roomId` differs from the path room, the panel MUST replace the location with `/rooms/:actualRoomId/messages/:messageId` and MUST focus there. An unknown message MUST show the active-locale message for `MESSAGE_NOT_FOUND` and MUST NOT show a composer. A room the caller cannot see MUST show the active-locale message for `ROOM_NOT_FOUND` and MUST NOT show a composer. Selecting a thread on `/rooms/:roomId` MUST still not open another route. Opening `/rooms/:roomId` without a message id MUST keep the existing newest-page chat stream and the in-place thread list.

#### Scenario: Chat permalink stays on the message path
- **WHEN** a project member opens `/rooms/:roomId/messages/:messageId` for a chat message in that room
- **THEN** the panel stays on that path and focuses that message in the chat stream

#### Scenario: Wrong room in the path is replaced
- **WHEN** a project member opens `/rooms/:otherRoomId/messages/:messageId` and that message belongs to another visible room
- **THEN** the panel replaces the location with `/rooms/:actualRoomId/messages/:messageId` and focuses that message

#### Scenario: Unknown message
- **WHEN** a signed-in user opens `/rooms/:roomId/messages/:messageId` for an id that does not exist
- **THEN** the screen shows the active-locale message for `MESSAGE_NOT_FOUND` and no composer

#### Scenario: Selecting a thread on the room route stays put
- **WHEN** a project member on `/rooms/:roomId` selects a thread
- **THEN** the route stays `/rooms/:roomId`

### Requirement: A chat permalink is an around window with a live strip
Opening a message permalink in a `CHAT`, `PRIVATE`, or `GROUP` room MUST NOT walk from the newest page down to that message. The stream MUST show at most 20 older committed messages, then the focused message, then at most 20 newer committed messages. When older messages exist beyond that window, a control above the window MUST load the next older page above. When newer committed messages exist between the window and the room tip, a control below the window MUST load the next newer page below. Messages that arrive after that landing MUST appear in a separate live strip below the newer control, not inside the around window, until a newer page meets those live messages. The focused message MUST be scrolled into view and visually distinguished. When the focused message is already the newest committed message, the newer control MUST be absent and later live messages MUST append below it. An archived room MUST use the same window and MUST NOT show a composer. Opening `/rooms/:roomId` MUST still show the newest page first with only an older-load control.

#### Scenario: Old chat message opens a window, not the whole tail
- **WHEN** a project member opens a chat permalink whose message is older than the newest page
- **THEN** the stream shows up to 20 messages older than it, that message, up to 20 newer messages, a newer-load control when more newer committed messages exist, and does not show every message from that message through the current tip as one walk

#### Scenario: Live messages stay below the gap
- **WHEN** a newer message is committed after the member landed on a chat permalink that still has newer committed messages beyond the window
- **THEN** that new message appears in the live strip below the newer-load control and not adjacent to the focused message

#### Scenario: Newest message has no newer control
- **WHEN** a project member opens a chat permalink for the room's newest committed message
- **THEN** the stream shows older context and that message, and has no newer-load control

### Requirement: A thread permalink focuses the root or the reply
Opening a message permalink in an `ANNOUNCEMENT` room MUST show that room's thread list focused on the thread that contains the message. When the message is a root, that thread block MUST be scrolled into view and visually distinguished. When the message is a reply, the panel MUST reveal that reply (including replies older than the default latest three) and MUST scroll to that reply and distinguish it. The route MUST remain `/rooms/:roomId/messages/:messageId`. An archived thread room MUST still focus that way and MUST NOT show a post control or a reply control.

#### Scenario: Root permalink focuses the thread
- **WHEN** a project member opens a permalink for a thread root
- **THEN** that thread is on screen, distinguished, and the path still includes that message id

#### Scenario: Reply permalink reveals the reply
- **WHEN** a project member opens a permalink for a reply that is not among the three latest replies
- **THEN** that reply is visible, distinguished, and the path still includes that reply id

### Requirement: A confirmed message time label copies its permalink
Each confirmed chat, private, group, thread-root, and thread-reply message MUST expose its time label as a link to `/rooms/:roomId/messages/:messageId` for that message. Activating the time label MUST copy the absolute URL (origin plus that path) to the clipboard, MUST put the panel on that path when it is not already there, and MUST show a short-lived acknowledgement in the active locale that names the copy. A pending outbox row MUST NOT expose that link. Opening the link in a new browsing context MUST open that permalink.

#### Scenario: Time label copies the chat permalink
- **WHEN** a project member activates the time label of a confirmed chat message
- **THEN** the clipboard contains the absolute `/rooms/:roomId/messages/:messageId` URL for that message and a short-lived acknowledgement names the copy

#### Scenario: Pending row has no permalink
- **WHEN** a chat message is still in the outbox
- **THEN** that row's time label is not a permalink
