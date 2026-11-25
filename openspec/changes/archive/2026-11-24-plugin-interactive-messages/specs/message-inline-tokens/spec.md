# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Plugin tokens are inserted only by the host
The composer MUST store a `plugin` token only for an embed that a composer action handler inserted into the draft. Typed `<plugin:id>` text MUST be stored in an escaped form like other typed token text. In the editor, an inserted or loaded plugin token MUST show as one atomic chip labelled with the embed kind in brackets, and MUST serialize back to the same `<plugin:id>` token.

#### Scenario: Typed plugin text stays text
- **WHEN** a member types the characters `<plugin:cm3x>` into a chat composer outside code and sends
- **THEN** the stored body holds no plugin token and the stream shows the typed characters

#### Scenario: Edit keeps the card
- **WHEN** a member opens edit mode on their message `Lunch? <plugin:cm3x>` and saves without touching the chip
- **THEN** the stored body still holds `<plugin:cm3x>`
