# Spec Delta

## MODIFIED Requirements

### Requirement: Chat, private, and group rooms share one stream

Opening `/rooms/:roomId` for a `CHAT`, `PRIVATE`, or `GROUP` room MUST show that room's messages as one stream. The page title MUST be the room name for `CHAT` and `GROUP`, and the other participant's name for `PRIVATE`. Messages on screen MUST read oldest at the top and newest at the bottom. The first view MUST show the newest page. When more older messages exist, the user MUST be able to load them, and those messages MUST appear above the messages already shown. Each message MUST show its author label, a time label, and its body. The author label MUST be the author's name when present, and the author's email otherwise. The first message in a run from the same author MUST show one inert avatar. Later messages in that run MUST NOT repeat the avatar. The stream MUST fill the remaining page height, and the composer MUST stay at the bottom of the page. The message field and the send control MUST sit on one row and MUST align with each other vertically. The composer MUST accept only a body. It MUST NOT offer a title. A blank body MUST NOT be sent. Submitting a valid body MUST show that body at the bottom of the stream before the write settles and MUST leave the composer empty and editable. The send control MUST NOT show a busy state for that send and MUST stay able to submit another valid body. A draft typed after the submit MUST remain when that send settles. When the write succeeds, the server message MUST appear once at the bottom of the stream. The panel MUST NOT show a short-lived acknowledgement for that send. A failed send MUST keep the outgoing row in the stream with the active-locale error code and a retry control, and MUST NOT show that error in the composer. A room the caller cannot see MUST show the active-locale message for `ROOM_NOT_FOUND` on that screen and MUST NOT show a composer.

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

- **WHEN** a project member submits an empty body
- **THEN** the panel does not send a message

#### Scenario: Missing room stays on the screen

- **WHEN** a signed-in user opens a room they cannot see
- **THEN** the screen shows the active-locale message for `ROOM_NOT_FOUND` and no composer

### Requirement: Thread room lists threads and replies in place

Opening `/rooms/:roomId` for an `ANNOUNCEMENT` room MUST list that room's threads, newest first, each in its own separated block. The panel MUST call this room a thread room. Each thread MUST show its author, an inert avatar, and a time label above its title, and MUST show its body when the body is non-empty. A horizontal rule MUST separate that root from its replies. Each reply MUST show an inert avatar, its author label, a time label, and its body. Selecting a thread MUST NOT open another route. The post form MUST start closed behind a control that opens it inside a card, and that card MUST be closable from its top-right corner. A blank title MUST NOT be sent. Submitting a valid thread MUST show that thread above the confirmed threads before the write settles and MUST close the post form at submit. Each thread MUST show its three latest replies, with the newest at the bottom. When older replies exist, a control above those three MUST reveal the older replies above them. A horizontal rule on the thread MUST offer a reply control that opens a body-only composer. Submitting a valid reply MUST show that reply among the thread's replies before the write settles and MUST clear only that reply body. The thread post control and the reply control MUST NOT show a busy state for that send. The panel MUST NOT show a short-lived acknowledgement for either send. A failed thread or reply MUST keep its outgoing row, with the active-locale error code and a retry control, and MUST NOT show that error in the composer.

#### Scenario: Thread list separates roots

- **WHEN** a project member opens a thread room that has two threads
- **THEN** the screen shows the two threads, newest first, as separate blocks, and stays on `/rooms/:roomId`

#### Scenario: Older replies open above the latest

- **WHEN** a project member opens a thread that has more than three replies and chooses to show all
- **THEN** the three latest replies stay visible and the older replies appear above them, and the route stays unchanged

#### Scenario: Member posts a root

- **WHEN** a project member opens the post control and submits a title and an optional body
- **THEN** the new thread appears above the confirmed threads before the write settles, the post form closes, and the post control is not busy

#### Scenario: Member sends a reply

- **WHEN** a project member submits a non-blank reply on a thread
- **THEN** the reply appears among that thread's replies before the write settles, the reply field is empty and editable, and the reply control is not busy
