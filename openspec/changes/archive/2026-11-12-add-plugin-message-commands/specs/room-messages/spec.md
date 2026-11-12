# Spec Delta

## ADDED Requirements

### Requirement: Chat and group posts dispatch a matching slash command after commit
After a successful `CHAT` or `GROUP` message create commits, if the author's role is not `BOT` and the trimmed body matches `/` plus a registered command name (optional args after whitespace), the system MUST invoke only that command's plugin handle. The create HTTP response MUST be the caller's message and MUST NOT wait for the handle or a plugin send. `PRIVATE` and `ANNOUNCEMENT` creates MUST NOT dispatch. An unknown `/token` MUST persist as a normal message and MUST NOT dispatch.

#### Scenario: Hello command after chat post
- **WHEN** a project member posts body `/hello` to a `CHAT` room and hello owns `hello` and is running
- **THEN** the response is that member's message and hello's handle runs after commit

#### Scenario: Args are passed
- **WHEN** a project member posts `/hello Kutay` to a `CHAT` room and hello owns `hello`
- **THEN** hello's handle receives args `Kutay` and the stored message body is `/hello Kutay`

#### Scenario: Unknown slash stays a message
- **WHEN** a project member posts `/shrug` and no plugin registered `shrug`
- **THEN** the message is persisted and no plugin handle runs

#### Scenario: Private room does not dispatch
- **WHEN** a private-room participant posts `/hello`
- **THEN** the message is persisted and hello's handle does not run

#### Scenario: Announcement does not dispatch
- **WHEN** a project member posts `/hello` as an announcement reply
- **THEN** the message is persisted and hello's handle does not run

### Requirement: Bot-authored messages do not dispatch commands
A persisted message whose author's role is `BOT` MUST NOT invoke a plugin command handle, even when its body matches a registered slash command.

#### Scenario: Plugin reply is not a command
- **WHEN** the hello persona sends body `/hello` to a `CHAT` room
- **THEN** no plugin command handle runs for that message

### Requirement: Command handle failure does not roll back the caller message
If a plugin command handle throws, or a plugin send from that handle fails, the system MUST leave the caller's committed message unchanged, MUST NOT fail the create HTTP response, and MUST NOT take down the API.

#### Scenario: Handle throws
- **WHEN** a member posts `/hello` and hello's handle throws
- **THEN** the create response is that member's message and the API stays up

#### Scenario: Send fails after handle
- **WHEN** a member posts `/hello` and hello's send is rejected
- **THEN** the caller's `/hello` message remains and no plugin message is persisted
