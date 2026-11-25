# Spec Delta

## MODIFIED Requirements

### Requirement: Plugin registers slash commands at start
A running plugin MUST register slash commands only during `start` through AppCtx. Each command MUST have a `name` matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` of 1 to 64 characters and a `handle` function. A command MAY have a `description`. When present, it MUST be a string of 1 to 200 characters after trimming, and any other value MUST fail that `start`. Duplicate `name` across running plugins MUST fail that `start`, MUST leave that plugin not running, and MUST NOT keep that plugin's routes or commands. `stop` MUST drop that plugin's commands. A command is invoked only through a leading `<command:name>` token under the `message-commands` capability.

#### Scenario: Hello registers hello
- **WHEN** hello `start` registers command name `hello`
- **THEN** a later body starting with `<command:hello>` in a chat room is owned by hello

#### Scenario: Description reaches candidates
- **WHEN** hello `start` registers command `hello` with description `Say hello`
- **THEN** command candidates for a chat room list `hello` with description `Say hello`

#### Scenario: Blank description fails start
- **WHEN** a plugin registers a command with description `"  "`
- **THEN** that plugin is not running and none of its commands are registered

#### Scenario: Duplicate command fails start
- **WHEN** a second enabled plugin registers command name `hello` while hello is running
- **THEN** that second plugin is not running and hello still owns `hello`

#### Scenario: Stop clears commands
- **WHEN** hello is disabled after registering `hello`
- **THEN** a body starting with `<command:hello>` is not dispatched to hello

### Requirement: Hello command persists a call
When command `hello` handles a slash invocation, hello MUST insert one `HelloCall` with that command's `roomId`, `messageId`, `userId`, and `args` (empty string when the remainder is empty) before sending the persona body. A persist failure MUST NOT persist the persona message.

#### Scenario: Slash hello writes a row
- **WHEN** a project member posts `<command:hello>` in a `CHAT` room while hello is running
- **THEN** one `hello_calls` row exists with that room id, that member message id, that member user id, and empty `args`

#### Scenario: Args are stored
- **WHEN** a project member posts `<command:hello> there` in a `CHAT` room while hello is running
- **THEN** the new `HelloCall.args` is `there`

### Requirement: Hello proves command and send
The hello plugin MUST declare `persona.name` `Hello`, MUST set `storage` true, MUST set `ui` true, MUST call `runPrismaMigration` at the beginning of `start`, MUST keep session `GET /ping`, MUST register command `hello`, MUST persist a `HelloCall` for that invocation, MUST send a non-empty body to the command's room from that handle, MUST expose session `GET /calls`, and MUST register one `room.header.actions` component from its panel entry.

#### Scenario: Hello command replies
- **WHEN** a project member posts `<command:hello>` in a `CHAT` room while hello is running with a persona
- **THEN** the create response is that member's message and a later message in that room is authored by the hello persona

#### Scenario: Hello command is recorded
- **WHEN** a project member posts `<command:hello>` in a `CHAT` room while hello is running
- **THEN** `GET /api/v1/ext/hello/calls` with that member's session includes a row for that message

#### Scenario: Hello is listed as a panel entry
- **WHEN** hello is built and running
- **THEN** `GET /api/v1/plugins/ui` lists hello

### Requirement: Command handler failure is contained
A slash-command `handle` that throws, rejects, exceeds `PLUGIN_INVOKE_TIMEOUT_MS`, or runs after its worker died MUST be logged by the host and MUST NOT fail the message that triggered it, MUST NOT stop the API, and MUST NOT affect other commands.

#### Scenario: Throwing command
- **WHEN** a user sends `<command:hello>` and the handler throws
- **THEN** the user's message remains persisted, the error is logged, and the API stays up

### Requirement: Hello room header shows that room's calls
Hello's `room.header.actions` component MUST render an icon button with an accessible label. Opening it MUST show the shown room's `/hello` calls from `GET /calls?roomId=<roomId>`, newest first, with each call's args and time. It MUST show an empty state when there are none and an error message when the request fails.

#### Scenario: Room calls are shown
- **WHEN** `<command:hello> world` was posted in the shown room and the user opens hello's header button
- **THEN** the popover lists a call with args `world`

#### Scenario: Empty room
- **WHEN** the shown room has no hello calls and the user opens the button
- **THEN** the popover shows an empty state

#### Scenario: Request failure
- **WHEN** `GET /api/v1/ext/hello/calls` fails while the popover is open
- **THEN** the popover shows an error message and the room view keeps working
