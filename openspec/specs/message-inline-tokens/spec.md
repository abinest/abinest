# message-inline-tokens Specification

## Purpose

Defines the single `<kind:id>` grammar for references stored inside a message body, which parts of a body can hold one, and how known and unknown kinds render.

## Requirements

### Requirement: Stored references use one inline token grammar
A reference stored in a message body MUST be written as `<kind:id>`. `kind` MUST match `^[a-z][a-z0-9-]{0,31}$`. `id` MUST be 1 to 128 characters from `A-Z`, `a-z`, `0-9`, `_` and `-`. The token MUST have no whitespace inside it. Text that does not match the grammar exactly MUST NOT be a token. The known kinds MUST be `mention`, `command` and `plugin`.

#### Scenario: Mention token is recognized
- **WHEN** a stored body is `hi <mention:u1>`
- **THEN** the body holds one token of kind `mention` with id `u1`

#### Scenario: Plugin token is recognized
- **WHEN** a stored body is `Lunch? <plugin:cm3x>`
- **THEN** the body holds one token of kind `plugin` with id `cm3x`

#### Scenario: Malformed text is not a token
- **WHEN** a stored body is `<mention: u1>` or `<Mention:u1>` or `<mention:>`
- **THEN** the body holds no token

### Requirement: Tokens inside code are plain text
A token-shaped sequence inside an inline code span, a fenced code block or an indented code block MUST NOT be a token. The API, the renderer and the editor MUST agree on which sequences are tokens for the same body.

#### Scenario: Inline code is not indexed
- **WHEN** a member posts a body whose only token-shaped text is `` `<mention:u2>` `` and `u2` is another room participant
- **THEN** no `MessageMention` row is stored and the stream shows `<mention:u2>` as inline code

#### Scenario: Fenced code is not a command
- **WHEN** a body is a fenced code block whose first line is `<command:hello>`
- **THEN** no command is dispatched and the stream shows the line as code

### Requirement: Escaped text is not a token
A `<` written as the entity `&lt;` or escaped as `\<` MUST NOT start a token. When a member types token-shaped text into the composer outside code, the submitted body MUST store it in one of these escaped forms, so typed text never becomes a token. Only a reference that the member inserts from a popover MUST be stored as a token.

#### Scenario: Typed mention text stays text
- **WHEN** a member types the characters `<mention:u2>` into a chat composer outside code and sends
- **THEN** the stored body does not hold a mention token, no `MessageMention` row is stored, and the stream shows the typed characters

#### Scenario: Entity form renders as text
- **WHEN** a stored body is `&lt;mention:u1&gt;`
- **THEN** the stream shows `<mention:u1>` as text and shows no mention tag

### Requirement: Unknown kinds render as their source text
A token whose kind is not a known kind MUST render as its literal source text. It MUST NOT be removed, MUST NOT be activatable, and MUST NOT be indexed or dispatched.

#### Scenario: Unknown kind stays visible
- **WHEN** a stored body is `see <issue:12>`
- **THEN** the stream shows the text `see <issue:12>`

### Requirement: Command tokens render as command chips
A `command` token MUST render as an inert chip labelled `/` followed by the token id. The chip MUST render the same way whether or not a plugin currently registers that command. It MUST NOT navigate and MUST NOT dispatch when activated.

#### Scenario: Leading command chip
- **WHEN** a stored body is `<command:hello> there`
- **THEN** the stream shows a `/hello` chip followed by `there`

#### Scenario: Removed plugin keeps the chip
- **WHEN** a stored body starts with `<command:hello>` and no running plugin registers `hello`
- **THEN** the stream still shows a `/hello` chip

### Requirement: Plugin tokens are inserted only by the host
The composer MUST store a `plugin` token only for an embed that a composer action handler inserted into the draft. Typed `<plugin:id>` text MUST be stored in an escaped form like other typed token text. In the editor, an inserted or loaded plugin token MUST show as one atomic chip labelled with the embed kind in brackets, and MUST serialize back to the same `<plugin:id>` token.

#### Scenario: Typed plugin text stays text
- **WHEN** a member types the characters `<plugin:cm3x>` into a chat composer outside code and sends
- **THEN** the stored body holds no plugin token and the stream shows the typed characters

#### Scenario: Edit keeps the card
- **WHEN** a member opens edit mode on their message `Lunch? <plugin:cm3x>` and saves without touching the chip
- **THEN** the stored body still holds `<plugin:cm3x>`
