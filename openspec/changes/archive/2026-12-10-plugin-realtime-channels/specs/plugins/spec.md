# Spec Delta

## MODIFIED Requirements

### Requirement: Worker plugin context keeps the author-facing shape
The context passed to `start` in a worker MUST expose `pluginId`, `version`, `root`, `db`, `log`, `routes.register`, `commands.register`, `messages.send`, `embeds.create`, `realtime.registerChannel`, `realtime.publish`, `realtime.kick` and `realtime.close`. It MUST NOT expose `embeds.publish`. `log` calls MUST reach the host log with the `[plugin:<id>]` prefix. `messages.send`, `embeds.create`, `realtime.publish`, `realtime.kick` and `realtime.close` MUST resolve with the host's result or reject with the host's error. `routes.register`, `commands.register` and `realtime.registerChannel` MUST remain synchronous from the plugin's point of view.

#### Scenario: Log reaches the host
- **WHEN** a plugin calls `app.log.info("hi")` in its worker
- **THEN** the host logs `[plugin:<id>] hi` at info level

#### Scenario: Send resolves through the host
- **WHEN** a plugin awaits `app.messages.send` for an allowed room
- **THEN** the message is persisted as the persona author and the awaited value is the host's result

#### Scenario: Embed create resolves through the host
- **WHEN** a plugin awaits `app.embeds.create` for a visible non-archived `CHAT` room
- **THEN** the awaited value holds the new embed `id`

#### Scenario: Publish rejects through the host
- **WHEN** a plugin awaits `app.realtime.publish` for a channel it never registered
- **THEN** the awaited call rejects and no event is delivered

#### Scenario: No embed publish
- **WHEN** a plugin reads `app.embeds.publish`
- **THEN** it is `undefined`

### Requirement: Registrations are committed atomically after start
Routes, commands, room types and realtime channels registered during `start` MUST be collected in the worker and sent to the host only after `start` returns. The host MUST validate every collected registration with the existing path, auth, duplicate, command-name, room-type and channel rules and MUST commit them all or none. If any is invalid or conflicts, `start` MUST fail, no route, command, room type or channel of that plugin MUST be registered, and the worker MUST be terminated. A registration made outside `start` MUST fail.

#### Scenario: One bad route rejects all
- **WHEN** a plugin registers `GET /ok` and then `POST /x` with `auth` `public` during `start`
- **THEN** the plugin is not running and neither `/ok` nor `/x` is served

#### Scenario: Valid set is committed together
- **WHEN** hello `start` registers `GET /ping`, `GET /calls`, and command `hello` and returns
- **THEN** all three are served only after the plugin is running

#### Scenario: Bad room type rejects routes too
- **WHEN** a plugin registers `GET /ok` and room type `Board` during `start`
- **THEN** the plugin is not running, `/ok` is not served, and it has no room type

#### Scenario: Bad channel rejects routes too
- **WHEN** a plugin registers `GET /ok` and an unscoped channel `session` without `authorize` during `start`
- **THEN** the plugin is not running, `/ok` is not served, and it has no channel

#### Scenario: Late registration fails
- **WHEN** a handler calls `app.routes.register` after `start` has returned
- **THEN** the call throws in the worker and no route is added

#### Scenario: Late channel registration fails
- **WHEN** a handler calls `app.realtime.registerChannel` after `start` has returned
- **THEN** the call throws in the worker and no channel is added
