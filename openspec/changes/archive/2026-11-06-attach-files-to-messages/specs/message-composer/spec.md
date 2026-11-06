# Spec Delta

## MODIFIED Requirements

### Requirement: Compact composer submits a limited markdown body
The composer for a `CHAT`, `PRIVATE`, or `GROUP` room, and the composer that replies to a thread, MUST edit one body and MUST submit that body as markdown. The authoring set for a `CHAT` or `GROUP` room and for a thread reply MUST be bold, italic, inline code, a fenced code block, a link, a bullet list, an ordered list, a line break, a user mention, and the global `@everyone` mention. The authoring set for a `PRIVATE` room MUST contain the same constructs except user mention and `@everyone` insertion. A private-room composer MUST still parse and preserve recognized mention tokens loaded from an existing message for editing. A user mention MUST serialize as `@[Display](user:<id>)`. The global mention MUST serialize as `@everyone`. The member MUST be able to apply every construct available for that composer without a persistent formatting bar. The composer MUST NOT offer a control that inserts a heading, table, blockquote, image, or raw HTML. The composer MUST offer an attach control in the format icon row under the `message-attachments` capability. The field and the send control MUST stay on one row and MUST align with each other vertically. A persistent formatting bar MUST NOT add a second row. Pending attachment chips MUST sit in a rail inside the dock and MUST NOT count as a formatting bar.

A private-room composer MUST preserve recognized mention tokens that are loaded from an existing message for editing even though it does not expose mention discovery or insertion. Stored private-room messages MUST continue to render mentions under the shared message-rendering contract.

#### Scenario: Bold is submitted as markdown
- **WHEN** a member marks a word bold in a chat composer and sends it
- **THEN** the submitted body contains that word as markdown bold and does not contain an HTML tag

#### Scenario: Compact composer stays on one row
- **WHEN** the composer is shown for a chat, private, or group room, or for a thread reply
- **THEN** the field and the send control sit on one row and no persistent formatting bar sits above or below them

#### Scenario: User mention serializes with a stable id
- **WHEN** a member inserts a mention of participant Ada with id `u1` in a non-private composer and sends
- **THEN** the submitted body contains `@[Ada](user:u1)` (or the same id with Ada's display text)

#### Scenario: Everyone serializes as a literal token
- **WHEN** a member inserts `@everyone` from the mention popover in a non-private composer and sends
- **THEN** the submitted body contains the literal `@everyone`

#### Scenario: Private composer omits mention authoring
- **WHEN** a member composes a private-room message
- **THEN** the available authoring set has no user-mention or `@everyone` insertion control

#### Scenario: Existing private mention survives edit initialization
- **WHEN** a private message containing a recognized stored mention token is loaded into edit mode
- **THEN** the composer preserves the token for submission without exposing mention search or insertion

#### Scenario: Attach sits with format icons
- **WHEN** a member views a compact composer
- **THEN** an attach control sits in the format icon row and the field and send control stay on one row

### Requirement: Compact Enter sends and Shift+Enter breaks the line
In the compact composer, Enter MUST submit a valid payload and MUST NOT insert a line break, except when the caret is inside a fenced code block. A valid payload MUST be a trimmed body of 1 to 4000 characters, or at least one pending file with a body that does not exceed 4000 characters. Inside a fenced code block, Enter MUST insert a newline and MUST NOT submit. Shift+Enter MUST insert a line break and MUST NOT submit.

#### Scenario: Enter sends a paragraph
- **WHEN** a member presses Enter in a compact composer whose caret is in a non-empty paragraph outside a code block
- **THEN** the body is submitted and no line break is inserted at the caret

#### Scenario: Enter inside a code block inserts a newline
- **WHEN** a member presses Enter while the caret is inside a fenced code block in the compact composer
- **THEN** the code block gains a newline and no message is submitted

#### Scenario: Shift+Enter breaks the line
- **WHEN** a member presses Shift+Enter in the compact composer
- **THEN** the body gains a line break and no message is submitted

#### Scenario: Enter sends a file-only payload
- **WHEN** a member presses Enter in a compact composer whose body is empty and one pending file is in the rail
- **THEN** that payload is submitted and no line break is inserted

### Requirement: Length limits apply to the serialized markdown
The panel MUST apply the existing body limits to the trimmed markdown string, not to a separate rich-text document. A compact or reply body MUST be at most 4000 characters. A thread body MUST be at most 4000 characters. A compact or reply body whose trimmed markdown exceeds 4000 characters MUST NOT be submitted. A compact or reply body that trims to empty MUST NOT be submitted unless at least one pending file is in the rail. The field MUST show the existing validation message for an over-length body, and for an empty body with no pending files.

#### Scenario: Empty compact body is not sent
- **WHEN** a member submits a compact composer whose trimmed markdown is empty and that has no pending files
- **THEN** the panel does not send a message and the field shows validation

#### Scenario: Over-length markdown is not sent
- **WHEN** a member submits a body whose trimmed markdown is longer than 4000 characters
- **THEN** the panel does not send a message and the field shows validation

#### Scenario: Empty compact body with files is sent
- **WHEN** a member submits a compact composer whose trimmed markdown is empty and that has one pending file
- **THEN** the panel sends that payload with `fileIds`

### Requirement: Composer can edit one existing message
The compact composer for a `CHAT`, `PRIVATE`, or `GROUP` room, and the composer inside a thread card, MUST enter edit mode for at most one confirmed message at a time. Edit mode MUST load that message's stored markdown into the same rich field used for a new body, and for an announcement root MUST also load the stored title into the plain title field. The composer MUST show that the member is editing, MUST show enough of the target (the first line of the body, or the title for a root) for the member to know which message it is, and MUST offer a cancel control. Cancel MUST leave edit mode without sending a request, MUST restore the previous new-message draft, and MUST clear the edit target. A valid save MUST send the patch, MUST keep the save control busy until that write settles, MUST leave edit mode on success, and MUST restore the previous new-message draft. A failed save MUST keep edit mode, MUST keep the edited text, and MUST show the active-locale message for that error code in the composer. Enter in the compact edit field MUST submit the patch under the same code-block rules as a send. The authoring set, mention popover, and length limits MUST be the same as for create. A blank compact or reply body MUST NOT be sent unless that message already has attachments. A blank root title MUST NOT be sent. Edit mode MUST NOT enqueue an outbox send. Edit mode MUST NOT add, remove, or reorder attachments.

#### Scenario: Compact composer loads the body
- **WHEN** a member starts editing a chat message whose body is `merhaba`
- **THEN** the bottom composer shows that body, shows that the member is editing that message, and offers cancel

#### Scenario: Cancel restores the new-message draft
- **WHEN** a member had typed a new-message draft, starts editing, then cancels
- **THEN** no patch is sent and the composer shows the previous new-message draft

#### Scenario: Successful save restores the new-message draft
- **WHEN** a member had typed a new-message draft, starts editing, and the patch succeeds
- **THEN** the composer leaves edit mode and shows the previous new-message draft

#### Scenario: Failed save stays in edit mode
- **WHEN** a member submits an edit and the patch fails
- **THEN** the composer stays in edit mode with the edited text and shows the active-locale error in the composer

#### Scenario: Empty edit body is not sent
- **WHEN** a member submits a compact edit whose trimmed markdown is empty and that message has no attachments
- **THEN** the panel does not send a patch and the field shows validation

#### Scenario: Empty edit body with attachments is sent
- **WHEN** a member submits a compact edit whose trimmed markdown is empty and that message has attachments
- **THEN** the panel sends the patch and does not change those attachments

### Requirement: Compact composer can quote one confirmed message
The compact composer for a `CHAT`, `PRIVATE`, or `GROUP` room MUST enter quote mode for at most one confirmed message at a time. Quote mode MUST keep the same rich field and send control on one row. A dismissible quote banner MUST sit above that row and MUST show the target author's label and that target's `replyTo`-style first-line preview. The banner MUST NOT be a formatting bar. Starting quote mode MUST NOT insert a mention token for the target author and MUST NOT replace the current new-message draft. Cancel MUST leave quote mode without sending, MUST keep the draft, and MUST clear the quote target. Submitting a valid payload while quoting MUST send that body and any pending `fileIds` with the target's id as `parentId`, MUST clear the body and the attachment rail, MUST leave quote mode, and MUST leave the field editable. The composer MUST NOT be in edit mode and quote mode at the same time. Starting a quote MUST leave edit mode without sending a patch and MUST restore the previous new-message draft. Starting edit MUST clear the quote target. Quote mode MUST NOT be available when the composer is disabled. An outbox or in-flight row MUST NOT become a quote target.

#### Scenario: Reply opens the quote banner
- **WHEN** a member starts a quote of a confirmed chat message whose body is `bak su bug`
- **THEN** the compact composer shows a banner with that author and a first-line preview, the field and send control stay on one row, and the body is not prefilled with a mention

#### Scenario: Cancel keeps the draft
- **WHEN** a member had typed a new-message draft, starts a quote, then cancels the quote
- **THEN** no message is sent, the quote banner is gone, and the draft remains

#### Scenario: Send includes the parent
- **WHEN** a member in quote mode submits a valid body
- **THEN** the send includes that confirmed message's id as `parentId`, the field is cleared, and the banner is gone

#### Scenario: Quote leaves edit mode
- **WHEN** a member is editing a chat message and then starts a quote of another confirmed message
- **THEN** no patch is sent, the previous new-message draft is restored, and the composer shows the quote banner

#### Scenario: Edit clears the quote
- **WHEN** a member is quoting a message and then starts editing a confirmed own message
- **THEN** the quote banner is gone and the composer is in edit mode for that own message

#### Scenario: File-only quote send
- **WHEN** a member in quote mode submits an empty body with one pending file
- **THEN** the send includes that confirmed message's id as `parentId` and that `fileIds` array

## ADDED Requirements

### Requirement: Pending files stay local until send
The composer MUST keep a chosen file in the pending rail without uploading it. Submit MUST upload remaining pending files through `POST /files` and then enqueue the returned ids. Removing a pending file MUST drop it from the rail and MUST NOT leave a new stored object for that file. A failed upload MUST stay in the composer, MUST NOT enqueue, and MUST show `errors.*`.

#### Scenario: Attach does not upload
- **WHEN** a member attaches a PNG to a compact composer
- **THEN** the rail shows that file and no file upload request is sent

#### Scenario: Remove before send does not upload
- **WHEN** a member attaches a PNG and removes it before sending
- **THEN** the rail is empty and no stored file remains for that attach

#### Scenario: Send uploads then enqueues
- **WHEN** a member submits a compact composer with one pending PNG
- **THEN** that file is uploaded and the outbox entry has that file id
