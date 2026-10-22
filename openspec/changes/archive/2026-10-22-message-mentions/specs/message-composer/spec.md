# Spec Delta

## MODIFIED Requirements

### Requirement: Compact composer submits a limited markdown body
The composer for a `CHAT`, `PRIVATE`, or `GROUP` room, and the composer that replies to a thread, MUST edit one body and MUST submit that body as markdown. The authoring set MUST be bold, italic, inline code, a fenced code block, a link, a bullet list, an ordered list, a line break, a user mention, and the global `@everyone` mention. A user mention MUST serialize as `@[Display](user:<id>)`. The global mention MUST serialize as `@everyone`. The member MUST be able to apply each of those constructs without a persistent formatting bar. The composer MUST NOT offer a control that inserts a heading, table, blockquote, image, or raw HTML. The field and the send control MUST stay on one row and MUST align with each other vertically. A persistent formatting bar MUST NOT add a second row.

#### Scenario: Bold is submitted as markdown
- **WHEN** a member marks a word bold in a chat composer and sends it
- **THEN** the submitted body contains that word as markdown bold and does not contain an HTML tag

#### Scenario: Compact composer stays on one row
- **WHEN** the composer is shown for a chat, private, or group room, or for a thread reply
- **THEN** the field and the send control sit on one row and no persistent formatting bar sits above or below them

#### Scenario: User mention serializes with a stable id
- **WHEN** a member inserts a mention of participant Ada with id `u1` and sends
- **THEN** the submitted body contains `@[Ada](user:u1)` (or the same id with Ada's display text)

#### Scenario: Everyone serializes as a literal token
- **WHEN** a member inserts `@everyone` from the mention popover and sends
- **THEN** the submitted body contains the literal `@everyone`

### Requirement: The same renderer shows the subset everywhere
The message stream, a thread root body, and a thread reply body MUST render stored markdown with one renderer. A real-time message appended to the open room MUST use that same renderer. The panel MUST NOT mount an editor for each message. Bold, italic, inline code, a fenced code block, an allowed link, a bullet list, an ordered list, a line break, a user mention token, and `@everyone` MUST be visible as those constructs. A user mention MUST show the display text from the token and MUST NOT execute script from the token. An empty body MUST render nothing. A body with no markdown marks MUST render as that text.

#### Scenario: Stream shows bold
- **WHEN** a chat message body is `**merhaba**`
- **THEN** the stream shows merhaba in bold

#### Scenario: Thread reply uses the same rendering
- **WHEN** a thread reply body is `` `kod` ``
- **THEN** the reply shows kod as inline code

#### Scenario: A live message uses the same rendering
- **WHEN** a `message.created` event appends a body of `**merhaba**` to the open room
- **THEN** that row shows merhaba in bold

#### Scenario: Plain text stays plain
- **WHEN** a stored body is `merhaba` with no markdown marks
- **THEN** the screen shows the text merhaba

#### Scenario: User mention is visible
- **WHEN** a stored body contains `@[Ada](user:u1)`
- **THEN** the stream shows a mention for Ada and does not navigate as a normal http link

#### Scenario: Everyone mention is visible
- **WHEN** a stored body contains `@everyone`
- **THEN** the stream shows an everyone mention

## ADDED Requirements

### Requirement: At-sign opens a mention popover in the rich field
In the compact and thread body fields, typing `@` MUST open a mention popover fed by the room's mention candidates. The popover MUST list `@everyone` and up to five other participants when the query is empty, then filter as the member types. The caller's own user MUST NOT appear. Choosing a candidate MUST insert the corresponding stable token and close the popover. The popover MUST work in both composer densities. While the popover is open, Enter MUST select the highlighted candidate and MUST NOT submit the message.

#### Scenario: At opens candidates
- **WHEN** a member types `@` in a chat composer for a room they can see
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
