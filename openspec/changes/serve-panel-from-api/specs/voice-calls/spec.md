# Spec Delta

## MODIFIED Requirements

### Requirement: Calls are enabled only by a complete LiveKit configuration
The API MUST treat calls as enabled only when `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` are all non-empty. All three empty MUST mean calls are disabled. Any other combination MUST fail boot with an error naming the missing variables. `LIVEKIT_URL` MUST be a valid `http`, `https`, `ws` or `wss` URL. The API MUST NOT read `LIVEKIT_PUBLIC_URL`.

#### Scenario: No LiveKit variables
- **WHEN** the API boots with none of the three variables set
- **THEN** it starts and calls are disabled

#### Scenario: Partial configuration
- **WHEN** the API boots with `LIVEKIT_URL` set and `LIVEKIT_API_SECRET` empty
- **THEN** boot fails naming the missing variables

#### Scenario: Leftover public URL
- **WHEN** the API boots with only `LIVEKIT_PUBLIC_URL` set
- **THEN** it starts and calls are disabled

### Requirement: Media connection grants audio in one call only
A media connection MUST contain only a token for room name `call_<callId>` with identity equal to the user id, and MUST NOT contain a media server address. The token MUST allow publishing audio and subscribing, MUST NOT allow publishing video, screen share or data, MUST NOT grant room administration, and MUST expire within 10 minutes. Only start and accept MUST return one.

#### Scenario: Token scope
- **WHEN** Bora accepts a call
- **THEN** Bora's token names room `call_<callId>`, identity Bora's id, and audio-only publish rights

#### Scenario: No address in the response
- **WHEN** Ada starts a call
- **THEN** the media connection has a `token` field and no other field

### Requirement: Calls deploy behind an opt-in profile
`infra/docker/compose` MUST add a `livekit` service in profile `calls` using a pinned LiveKit server image and a committed `livekit.yaml`, publishing media TCP 7881 and UDP 7882. The `api` service MUST pass `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` defaulting to empty. The signaling port 7880 MUST NOT be published.

#### Scenario: Default start has no LiveKit
- **WHEN** a self-hoster starts compose without `--profile calls`
- **THEN** no LiveKit container runs and calls are disabled

#### Scenario: Calls without a second address
- **WHEN** a self-hoster starts compose with `--profile calls` and sets the three variables
- **THEN** calls connect through the application's address with no further proxy setting

### Requirement: Swarm publishes media ports on the host
`infra/docker/swarm` MUST add the `livekit` service with media TCP 7881 and UDP 7882 published in `mode: host` and a single replica, and MUST pass `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` to `api` defaulting to empty.

#### Scenario: Media ports bypass ingress
- **WHEN** the swarm stack is inspected
- **THEN** the LiveKit media ports use `mode: host`

### Requirement: Development compose runs LiveKit
`infra/docker/dev` MUST run a LiveKit server in development mode bound to localhost, and its header MUST list the matching `apps/api/.env` values for `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`.

#### Scenario: Local call
- **WHEN** a developer starts the dev compose and sets the listed values
- **THEN** the API boots with calls enabled

## ADDED Requirements

### Requirement: The API proxies LiveKit signaling
While calls are enabled, the API MUST forward HTTP requests and WebSocket upgrades for signaling paths under `/livekit/` to `LIVEKIT_URL`, without the `/livekit` prefix and with the query string unchanged. It MUST NOT require an abinest session or CSRF token, because LiveKit authorizes the join token. Nothing in a request MUST change the target server.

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

### Requirement: The signaling proxy reaches a secure or remote LiveKit
For a `https` or `wss` `LIVEKIT_URL` the proxy MUST connect with TLS, verify the certificate, and send the host of `LIVEKIT_URL` as both the server name and the `Host` header. A `http` or `ws` URL MUST be reached without TLS. A path in `LIVEKIT_URL` MUST prefix the forwarded path.

#### Scenario: Remote LiveKit behind a base path
- **WHEN** `LIVEKIT_URL` is `wss://media.example.com/lk` and a client requests `/livekit/rtc`
- **THEN** the proxy connects to `media.example.com` over TLS with that host name and requests `/lk/rtc`

### Requirement: Only signaling paths are forwarded
The proxy MUST forward only the path `/livekit/rtc` and paths below it made of segments of letters and digits, evaluated after dot segments are resolved. Every other request or upgrade under `/livekit` MUST be answered with `404` without contacting LiveKit. While calls are disabled, every such request MUST be answered with `404`.

#### Scenario: Server API stays private
- **WHEN** a client requests `/livekit/twirp/livekit.RoomService/ListRooms`
- **THEN** the response is `404` and LiveKit receives nothing

#### Scenario: Traversal out of the signaling path
- **WHEN** a client requests `/livekit/rtc/%2e%2e/twirp/livekit.RoomService/ListRooms`
- **THEN** the response is `404` and LiveKit receives nothing

#### Scenario: Calls disabled
- **WHEN** a client requests `/livekit/rtc/validate` on an instance without LiveKit
- **THEN** the response is `404`

### Requirement: The signaling proxy does not leak credentials
The proxy MUST NOT send the client's `Cookie` header to LiveKit and MUST NOT pass a `Set-Cookie` header from LiveKit to the client. The `Authorization` header MUST be forwarded unchanged. The API MUST NOT write a signaling request's query string or `Authorization` value to any log, including when forwarding fails.

#### Scenario: Signed-in caller
- **WHEN** a browser that holds the `sid` and `csrf` cookies opens a signaling connection
- **THEN** LiveKit receives neither cookie

#### Scenario: Failure is logged without the token
- **WHEN** forwarding `/livekit/rtc?access_token=secret` fails
- **THEN** no log line contains `secret`

### Requirement: An unreachable LiveKit fails only the signaling request
When LiveKit cannot be reached, or does not answer within 10 seconds, the proxy MUST answer the request or upgrade with `502` and close it. The API MUST keep serving all other requests and realtime connections. An established signaling connection MUST NOT be closed for being idle.

#### Scenario: LiveKit is down
- **WHEN** a signaling upgrade arrives while LiveKit is stopped
- **THEN** the client receives `502` and other API requests still succeed

#### Scenario: Quiet connection
- **WHEN** an established signaling connection carries no data for longer than 10 seconds
- **THEN** it stays open

### Requirement: The panel connects to media signaling on its own origin
The panel MUST connect a call's media to `/livekit` on the origin that served the page, using `wss` for a page served over `https` and `ws` for a page served over `http`.

#### Scenario: HTTPS installation
- **WHEN** Ada joins a call from `https://chat.example.com`
- **THEN** the panel connects to `wss://chat.example.com/livekit` with the token it received
