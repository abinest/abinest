# Spec Delta

## MODIFIED Requirements

### Requirement: plugin.json manifest
A plugin root MUST contain `plugin.json` as a strict object with required `id` (1 to 64 characters matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`), required `version` matching `major.minor.patch` with no prerelease, optional `persona` as a strict object with required `name` (trimmed 1 to 120 characters), optional `storage` boolean, and optional `ui` boolean. Unknown fields MUST fail parse. The file MUST NOT require `entry`, permissions, or contributions.

#### Scenario: Valid hello manifest
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1" }`
- **THEN** the host accepts it

#### Scenario: Valid persona
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1", "persona": { "name": "Hello" } }`
- **THEN** the host accepts it

#### Scenario: Valid storage
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1", "storage": true }` or `{ "id": "hello", "version": "0.0.1", "storage": false }`
- **THEN** the host accepts it

#### Scenario: Valid ui
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1", "ui": true }` or `{ "id": "hello", "version": "0.0.1", "ui": false }`
- **THEN** the host accepts it

#### Scenario: Extra field rejected
- **WHEN** `plugin.json` includes a field other than `id`, `version`, `persona`, `storage`, and `ui`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid id rejected
- **WHEN** `id` is `Hello` or `hello_plugin`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid persona rejected
- **WHEN** `persona` is `true` or `{ "name": "Hello", "avatar": "x" }` or `{ "name": "" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid storage rejected
- **WHEN** `storage` is `"yes"` or `1`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid ui rejected
- **WHEN** `ui` is `"yes"` or `1`
- **THEN** the host rejects the manifest and does not start that plugin

### Requirement: Abinest watch only rebuilds dist
The plugin bundler command `abinest watch` MUST bundle `src/index.ts` to ESM `dist/index.js` using the same rules as `build` and MUST rebuild that file when the plugin source changes. When the manifest sets `ui` true it MUST also rebuild the panel entry under the panel entry build rules when panel source changes. It MUST NOT signal the API host or write files outside that plugin root.

#### Scenario: Source save emits dist
- **WHEN** `abinest watch` is running in a valid plugin root and `src/index.ts` changes
- **THEN** `dist/index.js` is rewritten and the process stays in watch mode

#### Scenario: Panel source save emits ui
- **WHEN** `abinest watch` is running in a plugin root whose manifest sets `ui` true and a `.vue` file imported by `src/ui.ts` changes
- **THEN** `dist/ui.js` is rewritten and the process stays in watch mode

#### Scenario: Watch does not notify the host
- **WHEN** `abinest watch` rebuilds `dist/index.js` or `dist/ui.js`
- **THEN** it does not write files outside that plugin root

### Requirement: Hello lists persisted calls
Hello MUST register session `GET /calls`. A signed-in caller MUST receive `200` JSON `{ data }` where `data` is at most 50 `HelloCall` objects newest `createdAt` first, each with `id`, `roomId`, `messageId`, `userId`, `args`, and `createdAt`. When the query has a `roomId` string of 1 to 64 characters, `data` MUST include only calls with that `roomId`. Any other `roomId` value MUST be treated as an uncaught handler throw. A missing session MUST receive `401` and the handler MUST NOT run.

#### Scenario: Caller reads calls
- **WHEN** a signed-in user GETs `/api/v1/ext/hello/calls` after one hello command
- **THEN** `data` has one object whose `messageId` is that command message id

#### Scenario: Caller filters by room
- **WHEN** hello was invoked once in room A and once in room B, and a signed-in user GETs `/api/v1/ext/hello/calls?roomId=<A>`
- **THEN** `data` has exactly the room A call

#### Scenario: Invalid room filter fails
- **WHEN** a signed-in user GETs `/api/v1/ext/hello/calls?roomId=` or `/api/v1/ext/hello/calls?roomId=a&roomId=b`
- **THEN** the system responds with `500` `problem+json` and does not leak the throw message

#### Scenario: Anonymous calls rejected
- **WHEN** `GET /api/v1/ext/hello/calls` has no valid session
- **THEN** the system responds with `401` and hello does not read `hello_calls`

### Requirement: Hello proves command and send
The hello plugin MUST declare `persona.name` `Hello`, MUST set `storage` true, MUST set `ui` true, MUST call `runPrismaMigration` at the beginning of `start`, MUST keep session `GET /ping`, MUST register command `hello`, MUST persist a `HelloCall` for that invocation, MUST send a non-empty body to the command's room from that handle, MUST expose session `GET /calls`, and MUST register one `room.header.actions` component from its panel entry.

#### Scenario: Hello command replies
- **WHEN** a project member posts `/hello` in a `CHAT` room while hello is running with a persona
- **THEN** the create response is that member's message and a later message in that room is authored by the hello persona

#### Scenario: Hello command is recorded
- **WHEN** a project member posts `/hello` in a `CHAT` room while hello is running
- **THEN** `GET /api/v1/ext/hello/calls` with that member's session includes a row for that message

#### Scenario: Hello is listed as a panel entry
- **WHEN** hello is built and running
- **THEN** `GET /api/v1/plugins/ui` lists hello

## ADDED Requirements

### Requirement: Abinest build bundles the panel entry
When the manifest sets `ui` true, `abinest build` MUST bundle `src/ui.ts` with Vue single-file component support to ESM `dist/ui.js` for the browser. It MUST emit `dist/ui.css` when the entry has styles and MUST NOT leave a stale `dist/ui.css` when it has none. A missing `src/ui.ts` MUST fail the build. When `ui` is omitted or false the build MUST NOT write `dist/ui.js` or `dist/ui.css`.

#### Scenario: UI plugin build emits the panel entry
- **WHEN** `abinest build` runs in hello with `ui` true and `src/ui.ts` imports a `.vue` file with a `<style scoped>` block
- **THEN** `dist/index.js`, `dist/ui.js` and `dist/ui.css` exist

#### Scenario: Missing ui source fails
- **WHEN** `abinest build` runs with `ui` true and no `src/ui.ts`
- **THEN** the command exits non-zero and names the missing file

#### Scenario: Server-only plugin has no panel entry
- **WHEN** `abinest build` runs in a plugin whose manifest omits `ui`
- **THEN** no `dist/ui.js` is written

### Requirement: Panel entry uses the host's Vue and Naive UI
The panel entry build MUST NOT include its own copy of `vue` or `naive-ui`. Imports of `vue` and `naive-ui` MUST read the host's shared instances at runtime. Imports of other `vue/*` or `@vue/*` modules MUST fail the build. Other dependencies MUST be bundled into `dist/ui.js`.

#### Scenario: Vue is not bundled
- **WHEN** hello's panel entry is built
- **THEN** `dist/ui.js` does not contain the Vue runtime and its `vue` imports read the host's shared instance

#### Scenario: Private Vue package import fails
- **WHEN** `src/ui.ts` imports `@vue/reactivity`
- **THEN** `abinest build` exits non-zero

### Requirement: Hello room header shows that room's calls
Hello's `room.header.actions` component MUST render an icon button with an accessible label. Opening it MUST show the shown room's `/hello` calls from `GET /calls?roomId=<roomId>`, newest first, with each call's args and time. It MUST show an empty state when there are none and an error message when the request fails.

#### Scenario: Room calls are shown
- **WHEN** `/hello world` was posted in the shown room and the user opens hello's header button
- **THEN** the popover lists a call with args `world`

#### Scenario: Empty room
- **WHEN** the shown room has no hello calls and the user opens the button
- **THEN** the popover shows an empty state

#### Scenario: Request failure
- **WHEN** `GET /api/v1/ext/hello/calls` fails while the popover is open
- **THEN** the popover shows an error message and the room view keeps working
