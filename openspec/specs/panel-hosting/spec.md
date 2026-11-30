# panel-hosting Specification

## Purpose

Defines how the API serves the panel from its own origin: which requests get panel files, how they are cached and compressed, which paths the panel calls, and how an open tab recovers after a new build is deployed.

## Requirements

### Requirement: The API serves the panel build when one is present
When a panel build is installed with the API, the API MUST answer `GET` and `HEAD` requests for its files from the same origin as the API, without a session. When no panel build is installed, the API MUST start normally and serve no panel file.

#### Scenario: Open the application
- **WHEN** a browser without a session requests `/` on an installation that includes a panel build
- **THEN** the response is `200` with the panel's HTML document

#### Scenario: Static file from the build
- **WHEN** a client requests a file the panel build contains, such as `/favicon.svg` or a notification sound
- **THEN** the response is `200` with that file and its content type

#### Scenario: API without a panel build
- **WHEN** the API runs without a panel build and a client requests `/`
- **THEN** the API started successfully and the response is `404`

### Requirement: Panel routes fall back to the HTML document
For a `GET` or `HEAD` request that matches no panel file and is outside `/api`, `/socket.io`, `/livekit` and `/assets`, the API MUST return the panel's HTML document with `200`. A path belongs to a prefix only when it equals the prefix or continues it with `/`.

#### Scenario: Deep link
- **WHEN** a browser requests `/rooms/r1/messages/m1` directly
- **THEN** the response is `200` with the panel's HTML document

#### Scenario: Path that only starts with a reserved word
- **WHEN** a browser requests `/apiary`
- **THEN** the response is `200` with the panel's HTML document

### Requirement: Reserved paths and missing assets never return the HTML document
A request under `/api`, `/socket.io`, `/livekit` or `/assets`, and a request whose method is not `GET` or `HEAD`, MUST NOT receive the panel's HTML document. Matching of these prefixes MUST ignore letter case. An unknown API route MUST keep returning a `404` problem response, and a missing file under `/assets/` MUST return `404`.

#### Scenario: Unknown API route
- **WHEN** a client requests `GET /api/v1/does-not-exist`
- **THEN** the response is `404` with an `application/problem+json` body

#### Scenario: Asset of an older build
- **WHEN** a client requests a file under `/assets/` that the installed build does not contain
- **THEN** the response is `404` and its body is not the HTML document

#### Scenario: Write to a panel route
- **WHEN** a client sends `POST /rooms/r1`
- **THEN** the response is `404` and its body is not the HTML document

### Requirement: Panel responses are cached by file kind
A successful response for a file under `/assets/` MUST carry `Cache-Control: public, max-age=31536000, immutable`. Every other panel file, including the HTML document returned by the fallback, MUST carry `Cache-Control: no-cache` and a validator, so that an unchanged file is answered with `304`.

#### Scenario: Fingerprinted asset
- **WHEN** a client requests an existing file under `/assets/`
- **THEN** the response allows it to be cached for one year as immutable

#### Scenario: HTML through the fallback
- **WHEN** a browser requests `/projects`
- **THEN** the response carries `Cache-Control: no-cache`

#### Scenario: Revalidation
- **WHEN** a client repeats a request for `/` with the validator it received and the build is unchanged
- **THEN** the response is `304`

### Requirement: Text files are served precompressed
The panel build MUST include Brotli and gzip variants of its HTML, JavaScript, CSS, SVG and JSON files of at least 256 bytes. The API MUST send a variant only to a client whose `Accept-Encoding` allows it, with the matching `Content-Encoding`, the original content type and `Vary: Accept-Encoding`.

#### Scenario: Client accepts Brotli
- **WHEN** a client that accepts `br` requests a JavaScript asset
- **THEN** the response has `Content-Encoding: br` and a JavaScript content type

#### Scenario: Client accepts no encoding
- **WHEN** a client without `Accept-Encoding` requests the same asset
- **THEN** the response has no `Content-Encoding` and carries the original bytes

### Requirement: The panel calls its own origin on fixed paths
The panel MUST call the API at `/api/v1` and open its realtime connection at `/socket.io` on the origin that served the page. It MUST NOT load a runtime configuration script, and no build or runtime setting MUST change these addresses.

#### Scenario: Built document
- **WHEN** the built HTML document is inspected
- **THEN** it references no `env.js`

#### Scenario: Another host name
- **WHEN** the same build is opened at two different host names
- **THEN** each page calls the API and realtime endpoint of the host that served it

### Requirement: The development server forwards the same paths
The panel's development server MUST forward `/api`, `/socket.io` and `/livekit`, including WebSocket upgrades on the last two, to the local API, so that the panel uses the same paths in development as in a deployed installation.

#### Scenario: Development call
- **WHEN** a developer runs the API and the panel development server with LiveKit configured and joins a call
- **THEN** the signaling connection goes to `/livekit` on the development server's origin and reaches LiveKit through the API

### Requirement: Unknown WebSocket upgrades are closed
The API MUST accept WebSocket upgrades only for the realtime endpoint under `/socket.io/` and for the LiveKit signaling proxy under `/livekit/`. An upgrade request for any other path MUST be answered with `404` and its connection closed, without waiting for a timeout.

#### Scenario: Unknown upgrade path
- **WHEN** a client requests a WebSocket upgrade on `/anything`
- **THEN** the response is `404` and the connection is closed

#### Scenario: Slow upstream is not cut off by the realtime endpoint
- **WHEN** LiveKit answers a signaling upgrade after two seconds
- **THEN** the upgrade succeeds

### Requirement: A tab recovers after a new panel build is deployed
When a lazily loaded part of the panel fails to load and the server now serves a panel build other than the one the tab is running, the panel MUST load, as a full page, the destination of the navigation in progress, or the current address when none is in progress.

#### Scenario: Navigation after a deploy
- **WHEN** a new build was deployed and a tab running the old one navigates to a page whose code it has not loaded yet
- **THEN** the browser loads that destination from the new build

### Requirement: Other load failures do not reload the page
The panel MUST NOT reload because of a load failure when the served build is the one the tab is running, or when the served build cannot be read. A tab that has reloaded onto the served build therefore MUST NOT reload again for the same failure.

#### Scenario: Broken plugin script
- **WHEN** a plugin's panel script fails to load and no new build was deployed
- **THEN** the page does not reload

#### Scenario: Server unreachable
- **WHEN** part of the panel fails to load while the server cannot be reached
- **THEN** the page does not reload
