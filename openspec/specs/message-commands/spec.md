# message-commands Specification

## Purpose

Defines how a member invokes a plugin command from a room message through a leading `<command:name>` token, how that invocation is validated and dispatched, and how the panel discovers the commands it can insert.

## Requirements

### Requirement: A leading command token invokes a command
A message body invokes a command only when the body, after leading whitespace, starts with a `command` token. The token id MUST be the command name. The invocation args MUST be the rest of the body after that token, trimmed, and MUST be the empty string when nothing follows. Args MUST be passed as stored, including any tokens in them. One body MUST invoke at most one command.

#### Scenario: Leading token with args
- **WHEN** a member posts `<command:hello> there <mention:u2>` to a `CHAT` room and hello owns `hello`
- **THEN** hello's handle receives name `hello` and args `there <mention:u2>`

#### Scenario: Token without args
- **WHEN** a member posts `<command:hello>` to a `CHAT` room and hello owns `hello`
- **THEN** hello's handle receives args equal to the empty string

#### Scenario: Second command token does not invoke
- **WHEN** a member posts `<command:hello> then <command:roll>` and both are registered
- **THEN** only `hello` is invoked and the second token is part of the args

### Requirement: Command tokens elsewhere do not invoke
A `command` token that is not at the start of the body MUST NOT invoke a command and MUST NOT be validated against the registered commands. Plain text that starts with `/` MUST NOT invoke a command.

#### Scenario: Mid-body reference does not dispatch
- **WHEN** a member posts `try <command:hello>` to a `CHAT` room and hello owns `hello`
- **THEN** the message is persisted and no plugin handle runs

#### Scenario: Typed slash is plain text
- **WHEN** a member posts the plain body `/hello there` to a `CHAT` room and hello owns `hello`
- **THEN** the message is persisted with that body and no plugin handle runs

#### Scenario: Mid-body reference to a removed command is accepted
- **WHEN** a member posts `try <command:gone>` and no running plugin registers `gone`
- **THEN** the message is persisted

### Requirement: Create rejects an invalid leading command token
On a create by an author whose role is not `BOT`, a body that starts with a `command` token MUST be rejected with `422` and `COMMAND_INVALID` when no running plugin registers that name, or when the room kind is not `CHAT` or `GROUP`. The message, its attachments claim and its `MessageMention` rows MUST NOT be persisted. This applies to chat, private, group, announcement root and announcement reply creates.

#### Scenario: Unknown leading command is rejected
- **WHEN** a member posts `<command:gone> x` to a `CHAT` room and no running plugin registers `gone`
- **THEN** the system responds with `422` and `COMMAND_INVALID` and no message is persisted

#### Scenario: Private room rejects a leading command
- **WHEN** a private-room participant posts `<command:hello>` while hello owns `hello`
- **THEN** the system responds with `422` and `COMMAND_INVALID` and no message is persisted

#### Scenario: Announcement reply rejects a leading command
- **WHEN** a member posts `<command:hello>` as an announcement reply while hello owns `hello`
- **THEN** the system responds with `422` and `COMMAND_INVALID` and no message is persisted

### Requirement: Chat and group commands dispatch after commit
After a `CHAT` or `GROUP` create whose body starts with a registered command token commits, and the author's role is not `BOT`, the system MUST invoke only that command's plugin handle with the name, args, room id, message id and author id. The create response MUST be the caller's message and MUST NOT wait for the handle or a plugin send. A create whose body does not start with a command token MUST NOT emit a command invocation.

#### Scenario: Command runs after chat post
- **WHEN** a member posts `<command:hello>` to a `CHAT` room and hello owns `hello` and is running
- **THEN** the response is that member's message and hello's handle runs after commit

#### Scenario: Group command runs
- **WHEN** a member posts `<command:hello> x` to a `GROUP` room and hello owns `hello`
- **THEN** hello's handle receives args `x`

#### Scenario: Plain post invokes nothing
- **WHEN** a member posts `hello world` to a `CHAT` room
- **THEN** no command invocation is emitted for that message

### Requirement: Bot-authored commands do not dispatch
A persisted message whose author's role is `BOT` MUST NOT invoke a plugin command handle, even when its body starts with a registered command token. Such a create MUST NOT be rejected for its leading command token.

#### Scenario: Plugin reply is not a command
- **WHEN** the hello persona sends body `<command:hello>` to a `CHAT` room
- **THEN** the message is persisted and no plugin command handle runs

### Requirement: Content patches do not dispatch or validate commands
A content patch MUST NOT invoke a command and MUST NOT validate command tokens, including a command token at the start of the new body.

#### Scenario: Edited command does not rerun
- **WHEN** the author patches a message that starts with `<command:hello>` to change its args
- **THEN** the patch succeeds and hello's handle does not run

#### Scenario: Edit keeps a removed command
- **WHEN** the author patches a message that starts with `<command:gone>` after `gone` was unregistered
- **THEN** the patch succeeds

### Requirement: Command handle failure does not roll back the caller message
If a plugin command handle throws, or a plugin send from that handle fails, the system MUST leave the caller's committed message unchanged, MUST NOT fail the create HTTP response, and MUST NOT take down the API.

#### Scenario: Handle throws
- **WHEN** a member posts `<command:hello>` and hello's handle throws
- **THEN** the create response is that member's message and the API stays up

#### Scenario: Send fails after handle
- **WHEN** a member posts `<command:hello>` and hello's send is rejected
- **THEN** the caller's message remains and no plugin message is persisted

### Requirement: Caller lists command candidates for a visible room
A signed-in caller who can see a room MUST be able to list command candidates with `GET /api/v1/rooms/:id/command/search` and an optional `q` of at most 64 characters. The response MUST be `{ commands }`, each with `name` and `description` (string or null). It MUST list commands registered by running plugins, ordered by name, at most 20. When `q` is non-empty, it MUST list only names starting with `q`, case-insensitively.

#### Scenario: Empty query lists registered commands
- **WHEN** a participant of a `CHAT` room requests command candidates with no query while hello registers `hello` with description `Say hello`
- **THEN** the response includes `{ name: "hello", description: "Say hello" }`

#### Scenario: Query filters by prefix
- **WHEN** the caller requests candidates with `q` `he` while `hello` and `roll` are registered
- **THEN** the response lists `hello` and not `roll`

#### Scenario: Non-dispatching room lists nothing
- **WHEN** the caller requests command candidates for a `PRIVATE` or `ANNOUNCEMENT` room they can see
- **THEN** the response is `{ commands: [] }`

#### Scenario: Hidden room
- **WHEN** a signed-in user who cannot see the room requests command candidates
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

#### Scenario: Anonymous request
- **WHEN** the request has no valid session
- **THEN** the system responds with `401`
