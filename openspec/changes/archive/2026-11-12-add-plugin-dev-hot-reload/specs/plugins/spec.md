# Spec Delta

## MODIFIED Requirements

### Requirement: Boot starts enabled plugins
After upsert, the host MUST call `start` for each install whose `enabled` is true and whose `dist/index.js` exists. A missing entry, invalid export, or thrown `start` MUST leave the API up, MUST leave `enabled` unchanged, and MUST NOT serve routes for that plugin.

#### Scenario: Enabled plugin starts
- **WHEN** boot finds `hello` enabled with a valid `dist/index.js`
- **THEN** that plugin's `start` runs during boot and the API stays up

#### Scenario: Failed start does not crash the API
- **WHEN** `hello` is enabled and `start` throws
- **THEN** the API still listens and `GET /api/v1/ext/hello/ping` is not served by that plugin

## ADDED Requirements

### Requirement: Start loads the current dist entry
Each `start` MUST import the plugin's on-disk `dist/index.js` as a new module and MUST NOT reuse a previously imported export from this process. A later `start` after `stop` MUST serve the dist that exists at that later `start`.

#### Scenario: Enable after dist replacement
- **WHEN** hello is stopped, its `dist/index.js` is replaced with a handler that returns a different JSON body, and an admin enables hello
- **THEN** a session GET to `/api/v1/ext/hello/ping` returns that new body without restarting the API

### Requirement: Development recycles an enabled plugin when dist changes
When the API process is in the development environment, the host MUST watch `dist/index.js` for each enabled plugin under the configured plugins directory. On a change it MUST `stop` then `start` that plugin without restarting the API process. Production and test environments MUST NOT watch.

#### Scenario: Dist change reloads routes
- **WHEN** the API is in development, hello is enabled and running, and hello `dist/index.js` is replaced with a handler that returns a different JSON body
- **THEN** a later session GET to `/api/v1/ext/hello/ping` returns that new body and the API process is still the same

#### Scenario: Dist change does not start a disabled plugin
- **WHEN** the API is in development, hello is disabled, and hello `dist/index.js` changes
- **THEN** hello stays not running and `/api/v1/ext/hello/ping` is not handled by hello

#### Scenario: Failed recycle leaves the API up
- **WHEN** the API is in development, hello is enabled, and a dist change makes `start` throw
- **THEN** the API still listens, hello `enabled` is unchanged, and `/api/v1/ext/hello/ping` is not served by hello

### Requirement: Abitrack watch rebuilds dist
The plugin bundler command `abitrack` MUST accept `watch` in addition to `build`. In watch mode it MUST bundle `src/index.ts` to ESM `dist/index.js` using the same rules as `build`, and MUST rebuild that file when the plugin source changes.

#### Scenario: Source save emits dist
- **WHEN** `abitrack watch` is running in a valid plugin root and `src/index.ts` changes
- **THEN** `dist/index.js` is rewritten and the process stays in watch mode
