# Spec Delta

## ADDED Requirements

### Requirement: Host does not recycle plugins on dist change
The host MUST NOT watch plugin files and MUST NOT stop then start a plugin because `dist/index.js` changed. A replaced dist MUST take effect only after the API process starts again.

#### Scenario: Same process keeps old handles
- **WHEN** hello is running and its `dist/index.js` is replaced without restarting the API process
- **THEN** a session GET to `/api/v1/ext/hello/ping` still uses the handle from the previous `start`

### Requirement: API scripts do not watch plugin files
The API `dev`, `start:debug`, `start`, and `start:prod` scripts MUST NOT watch `PLUGINS_DIR` or first-party plugin source. Production and test starts MUST NOT watch plugin source.

#### Scenario: Development start does not watch hello source
- **WHEN** the API `dev` script is running and hello `src` changes
- **THEN** the API process keeps running without restarting for that change

#### Scenario: Production does not watch plugin source
- **WHEN** the API is in production and hello `src` changes
- **THEN** the API process keeps running without restarting for that change

### Requirement: Abitrack watch only rebuilds dist
The plugin bundler command `abitrack watch` MUST bundle `src/index.ts` to ESM `dist/index.js` using the same rules as `build` and MUST rebuild that file when the plugin source changes. It MUST NOT signal the API host or write files outside that plugin root.

#### Scenario: Source save emits dist
- **WHEN** `abitrack watch` is running in a valid plugin root and `src/index.ts` changes
- **THEN** `dist/index.js` is rewritten and the process stays in watch mode

#### Scenario: Watch does not notify the host
- **WHEN** `abitrack watch` rebuilds `dist/index.js`
- **THEN** it does not write files outside that plugin root

## REMOVED Requirements

### Requirement: Hot reload does not migrate
**Reason**: In-process recycle (`stop` + `start` with `db.migrate` false) is removed. The next process start is a boot start, which already passes `db.migrate` true when `storage` is true.
**Migration**: None. Pending plugin migrations apply on the next process start, the same as any cold boot.
