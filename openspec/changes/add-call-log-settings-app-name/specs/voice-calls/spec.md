# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Calls are enabled only by a complete LiveKit configuration`
- TO: `### Requirement: Calls need a complete LiveKit configuration and the calls setting`

- FROM: `### Requirement: Call writes are rejected while calls are disabled`
- TO: `### Requirement: Call writes are rejected while calls are unavailable`

## ADDED Requirements

### Requirement: Turning calls off leaves existing calls working
While calls are configured, turning `calls.enabled` off MUST NOT end or change any call. Accept (including `endActive`), decline, hang-up, `GET /calls/live`, `call.updated` events, verified webhooks, ring timeouts and the ending of calls without a media room MUST behave as while calls are enabled, also after an API restart with the setting off.

#### Scenario: Ringing call is accepted after the switch
- **WHEN** Ada's call to Bora is ringing, an admin turns calls off, and Bora accepts
- **THEN** the call is `ACTIVE` and Bora receives a media connection

#### Scenario: Live call is ended after the switch
- **WHEN** calls are turned off during an active call and Ada hangs up
- **THEN** the call is `ENDED` with outcome `COMPLETED`

#### Scenario: Reconcile after the switch
- **WHEN** calls are turned off during an active call and Ada's panel reconnects
- **THEN** `GET /calls/live` returns that call

#### Scenario: Restart while off
- **WHEN** the API restarts with calls turned off while a call is ringing
- **THEN** the call still ends as `MISSED` when it is not answered

#### Scenario: Lost webhook while off
- **WHEN** calls are turned off and an active call's media room closes without a webhook
- **THEN** the call is `ENDED` within 2 minutes

## MODIFIED Requirements

### Requirement: Calls need a complete LiveKit configuration and the calls setting
Calls are **configured** only when `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` are all non-empty. All three empty MUST mean not configured. Any other combination MUST fail boot naming the missing variables. `LIVEKIT_URL` MUST be a valid `http`, `https`, `ws` or `wss` URL. The API MUST NOT read `LIVEKIT_PUBLIC_URL`. Calls are **enabled** only when configured and `calls.enabled` is `true`.

#### Scenario: No LiveKit variables
- **WHEN** the API boots with none of the three variables set
- **THEN** it starts and calls are disabled

#### Scenario: Partial configuration
- **WHEN** the API boots with `LIVEKIT_URL` set and `LIVEKIT_API_SECRET` empty
- **THEN** boot fails naming the missing variables

#### Scenario: Leftover public URL
- **WHEN** the API boots with only `LIVEKIT_PUBLIC_URL` set
- **THEN** it starts and calls are disabled

#### Scenario: Setting cannot enable unconfigured calls
- **WHEN** no LiveKit variable is set and `calls.enabled` is `true`
- **THEN** calls are disabled

#### Scenario: Upgrade keeps calls on
- **WHEN** an instance with a complete LiveKit configuration and no `calls` row starts
- **THEN** calls are enabled

### Requirement: Caller reads whether calls are enabled
`GET /calls/config` MUST return `{ enabled }` as a boolean for any signed-in caller, `true` only when calls are enabled. A request without a valid session MUST be rejected with `401`. A write of `calls.enabled` MUST be reflected without a restart.

#### Scenario: Disabled instance
- **WHEN** a signed-in user reads the call config on an instance without LiveKit
- **THEN** the response is `{ "enabled": false }`

#### Scenario: Switched off
- **WHEN** LiveKit is configured and an admin turns `calls.enabled` off
- **THEN** the next read returns `{ "enabled": false }`

### Requirement: Call writes are rejected while calls are unavailable
When calls are not enabled, start MUST be rejected with `409` and `CALLS_DISABLED`, write nothing and emit nothing. When calls are not configured, accept, decline and hang-up MUST be rejected the same way, the webhook endpoint MUST respond `404`, and `GET /calls/live` MUST return an empty list.

#### Scenario: Start on a disabled instance
- **WHEN** a signed-in user starts a call while calls are disabled
- **THEN** the response is `409` with `CALLS_DISABLED` and no `Call` row exists

#### Scenario: Start after the switch
- **WHEN** LiveKit is configured, `calls.enabled` is `false`, and Ada starts a call
- **THEN** the response is `409` with `CALLS_DISABLED`, no `Call` row exists, and nobody is rung

#### Scenario: Switched back on
- **WHEN** an admin turns `calls.enabled` back on and Ada starts a call
- **THEN** the call starts without an API restart

#### Scenario: Hang-up without LiveKit
- **WHEN** calls are not configured and a user sends hang-up
- **THEN** the response is `409` with `CALLS_DISABLED`

### Requirement: Private room header offers a call
When calls are enabled, a `PRIVATE` room's header MUST show a call control with an active-locale accessible name, disabled while the room has a live call or the user is in a call. Otherwise it MUST be absent, as in other room kinds. The panel MUST re-read whether calls are enabled after an admin saves the setting in it, when its window regains focus, and after a start fails with `CALLS_DISABLED`.

#### Scenario: Disabled instance
- **WHEN** calls are disabled
- **THEN** no call control is shown in any room header

#### Scenario: Stale control
- **WHEN** calls were turned off elsewhere and a user activates a still visible call control
- **THEN** the panel shows the translated `CALLS_DISABLED` message and the control disappears

#### Scenario: Return to the window
- **WHEN** calls were turned off elsewhere and the user returns to the panel window
- **THEN** the call control disappears

#### Scenario: Incoming and held calls stay usable
- **WHEN** calls are turned off while a call is ringing or live
- **THEN** the incoming-call card, call bar, banner and call view keep their controls

### Requirement: The API proxies LiveKit signaling
While calls are configured, whatever `calls.enabled` holds, the API MUST forward HTTP requests and WebSocket upgrades for signaling paths under `/livekit/` to `LIVEKIT_URL`, without the `/livekit` prefix and with the query string unchanged. It MUST NOT require an abinest session or CSRF token, because LiveKit authorizes the join token. Nothing in a request MUST change the target server.

#### Scenario: Signaling socket
- **WHEN** a client opens a WebSocket on `/livekit/rtc/v1?access_token=t`
- **THEN** LiveKit receives an upgrade for `/rtc/v1?access_token=t` and messages pass in both directions

#### Scenario: Validation request
- **WHEN** a client requests `GET /livekit/rtc/v1/validate?access_token=t`
- **THEN** it receives the status and body LiveKit returns for `/rtc/v1/validate?access_token=t`

#### Scenario: LiveKit refuses the upgrade
- **WHEN** LiveKit answers a signaling upgrade with `401`
- **THEN** the client receives `401` and the connection is closed

#### Scenario: One side closes
- **WHEN** the client or LiveKit closes a signaling connection
- **THEN** the proxy closes the other side

#### Scenario: Reconnect after the switch
- **WHEN** calls are turned off during a call and that client opens a new signaling connection
- **THEN** it is forwarded to LiveKit

### Requirement: Only signaling paths are forwarded
The proxy MUST forward only the path `/livekit/rtc` and paths below it made of segments of letters and digits, evaluated after dot segments are resolved. Every other request or upgrade under `/livekit` MUST be answered with `404` without contacting LiveKit. While calls are not configured, every such request MUST be answered with `404`.

#### Scenario: Server API stays private
- **WHEN** a client requests `/livekit/twirp/livekit.RoomService/ListRooms`
- **THEN** the response is `404` and LiveKit receives nothing

#### Scenario: Traversal out of the signaling path
- **WHEN** a client requests `/livekit/rtc/%2e%2e/twirp/livekit.RoomService/ListRooms`
- **THEN** the response is `404` and LiveKit receives nothing

#### Scenario: Calls disabled
- **WHEN** a client requests `/livekit/rtc/validate` on an instance without LiveKit
- **THEN** the response is `404`
