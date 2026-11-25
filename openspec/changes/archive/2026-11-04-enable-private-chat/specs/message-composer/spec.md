# message-composer Spec Delta

## MODIFIED Requirements

### Requirement: Compact composer submits a limited markdown body
The composer for a `CHAT`, `PRIVATE`, or `GROUP` room, and the composer that replies to a thread, MUST edit one body and MUST submit that body as markdown. The authoring set for a `CHAT` or `GROUP` room and for a thread reply MUST be bold, italic, inline code, a fenced code block, a link, a bullet list, an ordered list, a line break, a user mention, and the global `@everyone` mention. The authoring set for a `PRIVATE` room MUST contain the same constructs except user mention and `@everyone` insertion. A private-room composer MUST still parse and preserve recognized mention tokens loaded from an existing message for editing. A user mention MUST serialize as `@[Display](user:<id>)`. The global mention MUST serialize as `@everyone`. The member MUST be able to apply every construct available for that composer without a persistent formatting bar. The composer MUST NOT offer a control that inserts a heading, table, blockquote, image, or raw HTML. The field and the send control MUST stay on one row and MUST align with each other vertically. A persistent formatting bar MUST NOT add a second row.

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

### Requirement: At-sign opens a mention popover in the rich field
In a non-private compact or thread body field, typing `@` MUST open a mention popover fed by the room's mention candidates. The popover MUST list `@everyone` and up to five other participants when the query is empty, then filter as the member types. The caller's own user MUST NOT appear. Choosing a candidate MUST insert the corresponding stable token and close the popover. The popover MUST work in both composer densities. While the popover is open, Enter MUST select the highlighted candidate and MUST NOT submit the message. In a `PRIVATE` room composer, typing `@` MUST remain ordinary text and MUST NOT open a mention popover, call the mention-candidate API, or offer `@everyone`. Disabling private mention discovery MUST NOT change backend mention parsing, validation, indexing, notification, or stored-message rendering.

#### Scenario: At opens candidates
- **WHEN** a member types `@` in a non-private chat composer for a room they can see
- **THEN** a popover shows `@everyone` and at most five other participants

#### Scenario: Typing filters the list
- **WHEN** the member continues typing after `@` with text that matches one participant
- **THEN** the popover user list shows that match and hides non-matching users

#### Scenario: Choosing inserts a token
- **WHEN** the member chooses Ada from the popover
- **THEN** the field contains a user mention token for Ada's id and the popover closes

#### Scenario: Enter selects while open
- **WHEN** the mention popover is open and the member presses Enter on a highlighted candidate
- **THEN** that candidate is inserted and the message is not submitted

#### Scenario: Private at-sign stays plain text
- **WHEN** a member types `@` in a private-room composer
- **THEN** no mention popover opens, no member-search request is sent, and the text remains editable

#### Scenario: Stored private mention still renders
- **WHEN** a private message already contains a valid recognized mention token
- **THEN** the message renderer displays it using the same mention rendering as other room kinds
