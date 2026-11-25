# Spec Delta

## MODIFIED Requirements

### Requirement: Manifest engines declare core and SDK ranges
`plugin.json` `engines` MUST be a strict object with required `core` and `sdk`, each a string that is a valid semver range. A range that is not a string, is empty, or is not a valid semver range MUST fail parse, as MUST a missing key or an unknown key. A parse failure MUST be handled like any other invalid manifest. Whether a valid range is satisfied MUST be decided only by the host launch check and the bundler SDK check, not by manifest parsing. The range `*` MUST be accepted and MUST be satisfied by every version.

#### Scenario: Caret and compound ranges accepted
- **WHEN** `engines` is `{ "core": ">=0.1.0 <1.0.0", "sdk": "^0.1.0" }`
- **THEN** the host accepts the manifest

#### Scenario: Wildcard range accepted
- **WHEN** `engines` is `{ "core": "*", "sdk": "*" }`
- **THEN** the host accepts the manifest

#### Scenario: Invalid range rejected
- **WHEN** `engines.core` is `"not a range"` or `""` or `1`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Missing key rejected
- **WHEN** `engines` is `{ "core": "^0.1.0" }` or `{ "sdk": "^0.1.0" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Unknown engines key rejected
- **WHEN** `engines` is `{ "core": "^0.1.0", "sdk": "^0.1.0", "node": ">=22" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Out-of-range declaration does not block start
- **WHEN** `engines.core` is `"^99.0.0"` and the rest of the manifest is valid
- **THEN** manifest parsing does not reject it: the plugin is discovered and its install row is upserted, and only the host launch check keeps it from starting

#### Scenario: Wildcard satisfies a snapshot host
- **WHEN** the host core and SDK versions are `0.2.0-snapshot-20261117` and `engines` is `{ "core": "*", "sdk": "*" }`
- **THEN** the engines check passes for that plugin

### Requirement: Boot starts enabled plugins
After upsert, the host MUST start a worker and call `start` for each install whose `enabled` is true, whose manifest `engines` are satisfied by the host, and whose `dist/index.js` exists. Unsatisfied engines, a missing entry, invalid export, thrown `start`, or `start` exceeding `PLUGIN_START_TIMEOUT_MS` MUST leave the API up, MUST leave `enabled` unchanged, MUST terminate that worker if one was started, and MUST NOT serve routes for that plugin.

#### Scenario: Enabled plugin starts
- **WHEN** boot finds `hello` enabled with satisfied engines and a valid `dist/index.js`
- **THEN** that plugin's `start` runs once in a new worker of this process

#### Scenario: Failed start does not crash the API
- **WHEN** `hello` is enabled and `start` throws
- **THEN** the API still listens and `GET /api/v1/ext/hello/ping` is not served by that plugin

#### Scenario: Start times out
- **WHEN** `hello` `start` does not settle within `PLUGIN_START_TIMEOUT_MS`
- **THEN** its worker is terminated, `running` is false, and the API stays up

#### Scenario: Incompatible plugin is not started at boot
- **WHEN** boot finds `hello` enabled with `engines.core` `"^99.0.0"` on a host whose core version is `0.1.0`
- **THEN** no worker is started for `hello`, its install row exists with `enabled` unchanged, the admin list shows `running` false, and the API stays up

### Requirement: Install initializes a persona user when the manifest asks
When a valid manifest with `persona` is upserted, that install's `personaUserId` is null, and the plugin is about to be started because its install is enabled and its engines are satisfied, the host MUST create one `User` with role `BOT` in the same Prisma transaction as setting `personaUserId`. The user MUST use manifest `name`, lowercase email `{pluginId}@bot.example.com`, `emailVerified` true, and an unusable password hash that MUST NOT be logged.

#### Scenario: First hello persona
- **WHEN** boot upserts hello with `persona.name` `Hello` and the install has null `personaUserId`
- **THEN** one `BOT` user exists with email `hello@bot.example.com` and name `Hello`, and the install's `personaUserId` is that user

#### Scenario: Manifest without persona
- **WHEN** a valid plugin has no `persona` field
- **THEN** no user is created for that plugin and `personaUserId` stays null

#### Scenario: Incompatible plugin gets no persona
- **WHEN** boot upserts hello with `persona.name` `Hello`, a null `personaUserId`, and `engines.core` that the host version does not satisfy
- **THEN** no user is created for hello and `personaUserId` stays null

### Requirement: Persona user is reused and kept
A later upsert of a plugin that already has `personaUserId` MUST reuse that user. When the plugin is about to be started, the host MUST update only that user's `name` from the current manifest. An incompatible plugin MUST NOT change the persona user. Disable MUST NOT delete the user. A failed persona create MUST skip `start` for that plugin and MUST leave the API up.

#### Scenario: Reconcile reuses persona
- **WHEN** hello already has a persona user and boot upserts hello again with `persona.name` `Hello Bot`
- **THEN** no second user is created, `personaUserId` is unchanged, and that user's name is `Hello Bot`

#### Scenario: Disable keeps persona
- **WHEN** an admin disables hello whose persona user has authored messages
- **THEN** that user row still exists and those messages keep that `authorId`

#### Scenario: Failed persona create skips start
- **WHEN** hello has `persona` and creating the BOT user throws
- **THEN** hello is not running and the API stays up

#### Scenario: Incompatible plugin keeps the persona name
- **WHEN** hello has a persona user named `Hello`, its manifest now has `persona.name` `Hello Bot`, and its engines are not satisfied
- **THEN** the persona user's name stays `Hello` and hello is not running

## ADDED Requirements

### Requirement: Host enforces manifest engines at launch
Before starting a plugin on boot, on enable through PATCH, or on reload, the host MUST check `engines.core` against its own `@abinest/api` version and `engines.sdk` against its installed `@abinest/plugin-sdk-server` version. Each version MUST be compared by its `major.minor.patch` part only, without prerelease or build tags. If either range is not satisfied, the host MUST NOT start the plugin and MUST log a warning naming the plugin, field, range and host version.

#### Scenario: Matching ranges start
- **WHEN** the host core and SDK versions are `0.1.0` and hello declares `engines` `{ "core": "^0.1.0", "sdk": "^0.1.0" }`
- **THEN** hello is started

#### Scenario: Core range not satisfied
- **WHEN** the host core version is `0.1.0` and hello declares `engines.core` `"^0.2.0"`
- **THEN** hello is not started and a warning names `hello`, `engines.core`, `^0.2.0` and `0.1.0`

#### Scenario: SDK range not satisfied
- **WHEN** the host SDK version is `0.1.0` and hello declares `engines.sdk` `">=0.3.0"`
- **THEN** hello is not started and a warning names `hello`, `engines.sdk`, `>=0.3.0` and `0.1.0`

#### Scenario: Snapshot host is compared by its release part
- **WHEN** the host core and SDK versions are `0.1.0-snapshot-20261117` and hello declares `engines` `{ "core": "^0.1.0", "sdk": "^0.1.0" }`
- **THEN** hello is started, because the host versions are compared as `0.1.0`

#### Scenario: Snapshot of the next minor does not satisfy the previous line
- **WHEN** the host core version is `0.2.0-snapshot-20261117` and hello declares `engines.core` `"^0.1.0"`
- **THEN** hello is not started, because the host core version is compared as `0.2.0`

#### Scenario: Enable of an incompatible plugin
- **WHEN** an admin PATCHes hello with `enabled` true and hello's engines are not satisfied
- **THEN** the row is `enabled` true, the response shows `running` false, and the API stays up

#### Scenario: Reload of an incompatible plugin
- **WHEN** a running hello is reloaded after its `plugin.json` changes `engines.core` to a range the host does not satisfy
- **THEN** the old worker is stopped, no new worker is started, and `enabled` stays true

#### Scenario: Fixed manifest starts on the next reload
- **WHEN** hello was skipped as incompatible and its `plugin.json` is changed to a satisfied range while watching is on
- **THEN** after the reload hello is running

### Requirement: Incompatible plugin leaves no side effects
When the host launch check rejects a plugin, the host MUST NOT create the plugin's Postgres schema, MUST NOT start a worker, and MUST NOT register routes or slash commands for it. The install row MUST be kept and its `enabled` value MUST NOT change.

#### Scenario: No schema for an incompatible storage plugin
- **WHEN** hello has `storage` true, `p_hello` does not exist, and hello's engines are not satisfied
- **THEN** `p_hello` still does not exist after boot

#### Scenario: No routes for an incompatible plugin
- **WHEN** hello's engines are not satisfied at boot
- **THEN** a session GET to `/api/v1/ext/hello/ping` is not handled by hello

### Requirement: Unversioned host skips the engines check
When the host core version is exactly `0.0.0`, with no prerelease or build tag, the host MUST skip both the core and the SDK check for every plugin and MUST log one warning per process that the engines check is disabled for an unversioned build. Any other version, including a prerelease of `0.0.0`, MUST be checked.

#### Scenario: Workspace host starts an out-of-range plugin
- **WHEN** the host core version is `0.0.0` and hello declares `engines.core` `"^0.1.0"`
- **THEN** hello is started and the process has logged the disabled-check warning once

#### Scenario: Prerelease host is checked
- **WHEN** the host core version is `0.0.0-snapshot-20261117` and hello declares `engines.core` `"^0.1.0"`
- **THEN** hello is not started

### Requirement: Abinest bundler commands check the SDK range
`abinest build`, `abinest watch` and `abinest pack` MUST resolve `@abinest/plugin-sdk-server` from the plugin root, read its version, and check `engines.sdk` against its `major.minor.patch` part. An unsatisfied range MUST exit non-zero before bundling, with a message that names `engines.sdk`, the range and the resolved version. These commands MUST NOT check `engines.core`.

#### Scenario: Build with a matching SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.1.0` and `engines.sdk` is `"^0.1.0"`
- **THEN** the command exits 0 and `dist/index.js` is written

#### Scenario: Build with a mismatched SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.3.0` and `engines.sdk` is `"^0.1.0"`
- **THEN** the command exits non-zero, the message names `engines.sdk`, `^0.1.0` and `0.3.0`, and `dist/index.js` is not written by that run

#### Scenario: Watch with a mismatched SDK
- **WHEN** `abinest watch` starts in a plugin root whose resolved SDK version does not satisfy `engines.sdk`
- **THEN** the command exits non-zero and does not enter watch mode

#### Scenario: Core range is not checked by the CLI
- **WHEN** `abinest build` runs with `engines.core` `"^99.0.0"` and a satisfied `engines.sdk`
- **THEN** the command exits 0

### Requirement: Bundler SDK check is skipped when the SDK is unknown
When `@abinest/plugin-sdk-server` cannot be resolved from the plugin root, or its resolved version is exactly `0.0.0`, `abinest build`, `abinest watch` and `abinest pack` MUST print a warning that names the reason, MUST skip the SDK range check, and MUST continue as if the check had passed.

#### Scenario: SDK not installed
- **WHEN** `abinest build` runs in a plugin root where `@abinest/plugin-sdk-server` cannot be resolved and `src/index.ts` does not import it
- **THEN** a warning says the SDK could not be resolved, the check is skipped, and the build exits 0

#### Scenario: Workspace-linked SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.0.0` and `engines.sdk` is `"^0.1.0"`
- **THEN** a warning says the SDK is unversioned, the check is skipped, and the build exits 0
