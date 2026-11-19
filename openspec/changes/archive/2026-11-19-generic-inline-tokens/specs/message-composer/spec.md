# Spec Delta

## MODIFIED Requirements

### Requirement: Compact composer submits a limited markdown body
The composer for a `CHAT`, `PRIVATE`, or `GROUP` room, and the composer that replies to a thread, MUST edit one body and MUST submit that body as markdown. The authoring set for a `CHAT` or `GROUP` room and for a thread reply MUST be bold, italic, inline code, a fenced code block, a link, a bullet list, an ordered list, a line break, a user mention, and the global everyone mention. The compact composer of a `CHAT` or `GROUP` room MUST also offer a leading command reference. The authoring set for a `PRIVATE` room MUST contain the same constructs except user mention, everyone mention and command insertion. A private-room composer MUST still parse and preserve recognized mention tokens loaded from an existing message for editing. A user mention MUST serialize as `<mention:<id>>`. The global mention MUST serialize as `<mention:everyone>`. A command reference MUST serialize as `<command:<name>>`. Typed text MUST serialize so that it never forms a token, under the `message-inline-tokens` capability. The member MUST be able to apply every construct available for that composer without a persistent formatting bar. The composer MUST NOT offer a control that inserts a heading, table, blockquote, image, or raw HTML. The composer MUST offer an attach control in the format icon row under the `message-attachments` capability. The field and the send control MUST stay on one row and MUST align with each other vertically. A persistent formatting bar MUST NOT add a second row. Pending attachment chips MUST sit in a rail inside the dock and MUST NOT count as a formatting bar.

A private-room composer MUST preserve recognized mention tokens that are loaded from an existing message for editing even though it does not expose mention discovery or insertion. Stored private-room messages MUST continue to render mentions under the shared message-rendering contract.

#### Scenario: Bold is submitted as markdown
- **WHEN** a member marks a word bold in a chat composer and sends it
- **THEN** the submitted body contains that word as markdown bold and does not contain an HTML tag

#### Scenario: Compact composer stays on one row
- **WHEN** the composer is shown for a chat, private, or group room, or for a thread reply
- **THEN** the field and the send control sit on one row and no persistent formatting bar sits above or below them

#### Scenario: User mention serializes with a stable id
- **WHEN** a member inserts a mention of participant Ada with id `u1` in a non-private composer and sends
- **THEN** the submitted body contains `<mention:u1>`

#### Scenario: Everyone serializes as a literal token
- **WHEN** a member inserts `@everyone` from the mention popover in a non-private composer and sends
- **THEN** the submitted body contains `<mention:everyone>` and does not contain the literal text `@everyone`

#### Scenario: Command serializes as a leading token
- **WHEN** a member inserts command `hello` from the command popover in a chat composer, types `there`, and sends
- **THEN** the submitted body is `<command:hello> there`

#### Scenario: Typed token text is escaped
- **WHEN** a member types `<mention:u1>` as plain text in a chat composer and sends
- **THEN** the submitted body does not contain a raw `<mention:u1>` token

#### Scenario: Private composer omits mention authoring
- **WHEN** a member composes a private-room message
- **THEN** the available authoring set has no user-mention, everyone-mention or command insertion control

#### Scenario: Existing private mention survives edit initialization
- **WHEN** a private message containing a recognized stored mention token is loaded into edit mode
- **THEN** the composer preserves the token for submission without exposing mention search or insertion

#### Scenario: Attach sits with format icons
- **WHEN** a member views a compact composer
- **THEN** an attach control sits in the format icon row and the field and send control stay on one row

### Requirement: The same renderer shows the subset everywhere
The message stream, a thread root body, and a thread reply body MUST render stored markdown with one renderer. A real-time message appended to the open room MUST use that same renderer. The panel MUST NOT mount an editor for each message. Bold, italic, inline code, a fenced code block, an allowed link, a bullet list, an ordered list, a line break, a user mention token, the everyone mention token, and a command token MUST be visible as those constructs. A user mention MUST show the label from that message's mention views, or the user id when no label is known, and MUST NOT execute script from the token. An empty body MUST render nothing. A body with no markdown marks MUST render as that text.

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
- **WHEN** a stored body contains `<mention:u1>` and the message's mention views label `u1` as Ada
- **THEN** the stream shows a mention for Ada and does not navigate as a normal http link

#### Scenario: Everyone mention is visible
- **WHEN** a stored body contains `<mention:everyone>`
- **THEN** the stream shows an everyone mention

#### Scenario: Literal everyone stays text
- **WHEN** a stored body contains the text `@everyone` and no mention token
- **THEN** the stream shows the text `@everyone` and no everyone mention tag

#### Scenario: Command token is visible
- **WHEN** a stored body is `<command:hello> there`
- **THEN** the stream shows a `/hello` chip followed by `there`

## ADDED Requirements

### Requirement: Slash at the start opens a command popover
In the compact composer of a `CHAT` or `GROUP` room, typing `/` as the first character of an empty field MUST open a command popover fed by the room's command candidates. It MUST filter as the member types. Choosing a candidate MUST insert a command chip and a space at the start and close the popover. While open, Enter MUST select and MUST NOT submit, and Escape MUST close it and keep the typed text.

#### Scenario: Slash opens commands
- **WHEN** a member types `/` into an empty chat composer while hello registers `hello`
- **THEN** a popover lists `hello`

#### Scenario: Choosing inserts a chip
- **WHEN** the member chooses `hello` from the command popover
- **THEN** the field starts with a `/hello` chip followed by a space and the popover closes

#### Scenario: Enter selects while open
- **WHEN** the command popover is open and the member presses Enter on a highlighted candidate
- **THEN** that command is inserted and the message is not submitted

#### Scenario: Escape keeps typed text
- **WHEN** the member types `/hel` and presses Escape
- **THEN** the popover closes and the field holds the text `/hel`

### Requirement: Slash elsewhere stays plain text
Typing `/` MUST stay ordinary text and MUST NOT call the command candidate API when the field is not empty before it, when the composer is in edit mode, in a `PRIVATE` room composer, in the thread post form, or in a thread reply composer. A command chip loaded from an existing message into edit mode MUST be preserved on save.

#### Scenario: Mid-text slash is text
- **WHEN** a member types `a/b` in a chat composer
- **THEN** no command popover opens

#### Scenario: Private room slash is text
- **WHEN** a member types `/` into an empty private-room composer
- **THEN** no command popover opens and no command candidate request is sent

#### Scenario: Edit mode keeps the chip
- **WHEN** a member edits a message whose body is `<command:hello> there` and changes `there` to `world`
- **THEN** the patch body is `<command:hello> world` and typing `/` in that field opens no popover
