# Spec Delta

## ADDED Requirements

### Requirement: Shell identity controls are person-profile hotspots
The following controls MUST be person-profile hotspots and MUST follow the person-profile hover and activation rules: the lead avatar and author label on a chat, private, or group message; the avatar and author label on a thread root and on a thread reply, including on the isolated thread screen; the face on a visible Direct row; the face and title on a `PRIVATE` room header; the face and label on each roster-drawer row; the face on a Spotlight people row. Activating a Direct row outside its face MUST still open that private room. Activating a Spotlight people row outside its face MUST still open or reuse that private room and close the dialog. Activating a Direct face or a Spotlight people face MUST stop the parent row from opening the room. Group header stacked faces MUST remain the roster control and MUST NOT be person-profile hotspots. Workspace room rows MUST NOT be person-profile hotspots.

#### Scenario: Chat author opens the person dialog
- **WHEN** a member activates a lead-row author name in a chat room
- **THEN** the person-profile dialog opens for that author and the room route is unchanged

#### Scenario: Direct face does not steal the row
- **WHEN** a member activates the face on a Direct row
- **THEN** the person-profile dialog opens for that peer and the panel does not navigate to the private room

#### Scenario: Direct row still opens the room
- **WHEN** a member activates a Direct row outside the face
- **THEN** the panel opens that private room

#### Scenario: Spotlight face does not steal the row
- **WHEN** a member activates the face on a Spotlight people row
- **THEN** the person-profile dialog opens for that person, the Spotlight dialog stays open, and no private-room write starts

#### Scenario: Group stack still opens the roster
- **WHEN** a member activates the stacked faces in a group header
- **THEN** the roster drawer opens and the person-profile dialog does not

## MODIFIED Requirements

### Requirement: Chat, private, and group rooms share one stream
Opening `/rooms/:roomId` for a `CHAT`, `PRIVATE`, or `GROUP` room MUST show that room's messages as one stream. The page title MUST be the room name for `CHAT` and `GROUP`, and the other participant's name for `PRIVATE`. Messages on screen MUST read oldest at the top and newest at the bottom. The first view MUST show the newest page. When more older messages exist, the user MUST be able to load them, and those messages MUST appear above the messages already shown. Each message MUST show its author label, a time label, and its body. The author label MUST be the author's name when present, and the author's email otherwise. The first message in a run from the same author MUST show one avatar. That avatar and the author label MUST be person-profile hotspots. Later messages in that run MUST NOT repeat the avatar. The stream MUST fill the remaining page height. When the `CHAT` room is not archived, the composer MUST stay at the bottom of the page. The message field and the send control MUST sit on one row and MUST align with each other vertically. The composer MUST accept only a body. It MUST NOT offer a title. A blank body MUST NOT be sent. Submitting a valid body MUST show that body at the bottom of the stream before the write settles and MUST leave the composer empty and editable. The send control MUST NOT show a busy state for that send and MUST stay able to submit another valid body. A draft typed after the submit MUST remain when that send settles. When the write succeeds, the server message MUST appear once at the bottom of the stream. The panel MUST NOT show a short-lived acknowledgement for that send. A failed send MUST keep the outgoing row in the stream with the active-locale error code and a retry control, and MUST NOT show that error in the composer. A room the caller cannot see MUST show the active-locale message for `ROOM_NOT_FOUND` on that screen and MUST NOT show a composer. An archived `CHAT` room MUST show the same stream and MUST NOT show a composer.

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

#### Scenario: Archived chat has no composer
- **WHEN** a project member opens a chat room whose `archivedAt` is set
- **THEN** the screen shows that room's messages and no composer

### Requirement: Thread room lists threads and replies in place
Opening `/rooms/:roomId` for an `ANNOUNCEMENT` room MUST list that room's threads, newest first, each in its own separated block. The panel MUST call this room a thread room. Each thread MUST show its author, an avatar, and a time label above its title, and MUST show its body when the body is non-empty. A horizontal rule MUST separate that root from its replies. Each reply MUST show an avatar, its author label, a time label, and its body. Those avatars and author labels MUST be person-profile hotspots. Each thread title MUST be a link to `/rooms/:roomId/messages/:rootId` for that root. Each thread MUST also show a separate visible control, named in the active locale, that is a link to the same path. Activating the title or that control MUST open that permalink. Activating “show all”, the reply control, a reply composer, or an edit control MUST NOT change the route. When the room is not archived, the post form MUST start closed behind a control that opens it inside a card, and that card MUST be closable from its top-right corner. A blank title MUST NOT be sent. Submitting a valid thread MUST show that thread above the confirmed threads before the write settles and MUST close the post form at submit. Each thread MUST show its three latest replies, with the newest at the bottom. When older replies exist, a control above those three MUST reveal the older replies above them. When the room is not archived, a horizontal rule on the thread MUST offer a reply control that opens a body-only composer. Submitting a valid reply MUST show that reply among the thread's replies before the write settles and MUST clear only that reply body. The thread post control and the reply control MUST NOT show a busy state for that send. The panel MUST NOT show a short-lived acknowledgement for either send. A failed thread or reply MUST keep its outgoing row, with the active-locale error code and a retry control, and MUST NOT show that error in the composer. An archived `ANNOUNCEMENT` room MUST show the same thread list, including the title and open-thread links, and MUST NOT show the post control or a reply control.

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

### Requirement: Group and thread rooms show a read-only roster drawer
Opening `/rooms/:roomId` for a `GROUP` or `ANNOUNCEMENT` room MUST offer one header control that opens a right-side drawer listing that room's roster from the successful room read. A `GROUP` header MUST keep the stacked faces (at most three) and the member count, and that control MUST activate the drawer. An `ANNOUNCEMENT` header MUST show the member count as that control. Stacked faces MUST use each participant's `avatarUpdatedAt` the same way other room faces do. The drawer MUST list every roster person with an avatar, the name when it is non-blank and the email otherwise, and the compact shared public-status indicator. Each listed person's avatar and label MUST be person-profile hotspots. A `GROUP` row whose `role` is `OWNER` MUST show an owner label in the active locale. An `ANNOUNCEMENT` row MUST NOT show a project membership role. The list MUST follow the room payload order. The drawer MUST NOT offer add, remove, leave, search, or a control that opens a private room. Activating a listed person MUST open the person-profile dialog for that person and MUST NOT change the route. Dismissing the drawer MUST close it and MUST NOT change the route. A `CHAT` or `PRIVATE` room MUST NOT show this control or this drawer. An archived `GROUP` or `ANNOUNCEMENT` room MUST still offer the drawer. The control MUST have an accessible name in the active locale that names the roster. While the viewport is narrower than 1024px, this drawer MUST remain a right-side overlay and MUST NOT replace the left directory drawer.

#### Scenario: Group header opens the drawer
- **WHEN** a participant activates the group header faces or member count
- **THEN** a right-side drawer lists every group participant with avatar, label, compact public status, and an owner label on each `OWNER`

#### Scenario: Thread header shows a count and opens the drawer
- **WHEN** a project member opens an announcement room with five project members and activates the member count
- **THEN** the header shows that count and the right-side drawer lists those five people without a project role label

#### Scenario: Chat and private stay without a roster drawer
- **WHEN** the caller opens a `CHAT` room or a `PRIVATE` room
- **THEN** the header does not offer the roster control and no roster drawer is shown

#### Scenario: Drawer does not manage membership
- **WHEN** the roster drawer is open
- **THEN** it has no add, remove, or leave control and activating a row does not open a private room

#### Scenario: Roster row opens the person dialog
- **WHEN** a member activates a listed person in the roster drawer
- **THEN** the person-profile dialog opens for that person, the roster stays open, and the route is unchanged

#### Scenario: Archived thread still lists members
- **WHEN** the caller opens an archived announcement room
- **THEN** the roster control remains and the drawer lists the current project members

#### Scenario: Narrow viewport keeps both drawers
- **WHEN** the viewport is narrower than 1024px and the caller opens the roster drawer
- **THEN** the roster is a right-side overlay and the directory still opens only from the existing left-edge control
