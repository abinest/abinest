## RENAMED Requirements

- FROM: `### Requirement: Manifest engines declare core and SDK version ranges`
- TO: `### Requirement: Manifest engines declare one abinest range`

## ADDED Requirements

### Requirement: Manifest engines range
The manifest's engines range MUST be `engines.abinest`, or `engines.core` in the deprecated form. In the deprecated form, `engines.sdk` MUST NOT take part in any version check by the host, the registry catalog or the bundler commands. The host's abinest version MUST be the version of its `@abinest/api` package. The host MUST NOT read the `@abinest/plugin-sdk-server` version.

#### Scenario: New form
- **WHEN** `engines` is `{ "abinest": ">=0.3.0" }`
- **THEN** the manifest's engines range is `>=0.3.0`, declared by `engines.abinest`

#### Scenario: Deprecated form
- **WHEN** `engines` is `{ "core": "^0.2.0", "sdk": ">=99.0.0" }`
- **THEN** the manifest's engines range is `^0.2.0`, declared by `engines.core`, and `>=99.0.0` is not compared with any version

### Requirement: Host warns once about deprecated engines keys
When the host launches a plugin whose manifest uses `engines.core` and `engines.sdk`, it MUST log one warning that names the plugin and says to replace them with `engines.abinest`. The warning MUST be logged at most once per plugin for the life of the API process, whether or not the launch check accepts the range. The host MUST NOT log it for a plugin it does not launch, for a manifest with `engines.abinest`, or for a registry release.

#### Scenario: Boot launches a plugin with the old keys
- **WHEN** boot finds `hello` enabled with `engines` `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** one warning names `hello` and `engines.abinest`, and hello is started

#### Scenario: Reload does not repeat the warning
- **WHEN** watching is on and `hello`, whose manifest uses the old keys, is reloaded twice after boot
- **THEN** the API process has logged the deprecation warning for `hello` once

#### Scenario: Rejected plugin still warns
- **WHEN** boot finds `hello` enabled with `engines` `{ "core": "^0.1.0", "sdk": "^0.2.0" }`
- **THEN** one deprecation warning names `hello`, one error names `engines.core` and `0.2.0`, and hello is not started

#### Scenario: Disabled plugin is not warned about
- **WHEN** boot finds `hello` with `enabled` false and the old keys
- **THEN** no deprecation warning names `hello`

#### Scenario: New form is not warned about
- **WHEN** boot finds `hello` enabled with `engines` `{ "abinest": ">=0.3.0" }`
- **THEN** no deprecation warning names `hello`

#### Scenario: Registry release is not warned about
- **WHEN** an admin lists plugins and the registry index has a release whose manifest uses the old keys
- **THEN** no deprecation warning is logged for that release

### Requirement: Bundler warns about deprecated engines keys
`abinest build`, `abinest watch`, and `abinest pack` once the plugin passes its listing checks, MUST print one warning when `plugin.json` uses `engines.core` and `engines.sdk`. The warning MUST say to replace them with `engines.abinest` and that hosts older than `0.3.0` cannot read `engines.abinest`. The warning MUST NOT fail the command.

#### Scenario: Build with the old keys
- **WHEN** `abinest build` runs in a valid plugin root whose `engines` is `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** one warning names `engines.abinest` and `0.3.0`, the command exits 0 and `dist/index.js` is written

#### Scenario: Build with the new key
- **WHEN** `abinest build` runs in a valid plugin root whose `engines` is `{ "abinest": ">=0.3.0" }`
- **THEN** no deprecation warning is printed

### Requirement: Bundler reports manifest errors as text
When `plugin.json` does not satisfy the manifest rules, `abinest build`, `abinest watch` and `abinest pack` MUST exit non-zero with a message that lists each problem as text with the path of the field it concerns, not as a JSON dump. When the combination of `abinest`, `core` and `sdk` in `engines` is neither accepted form, the message MUST name both forms: `engines.abinest`, or `engines.core` with `engines.sdk`.

#### Scenario: Both engines forms
- **WHEN** `abinest build` runs with `engines` `{ "abinest": ">=0.3.0", "core": ">=0.3.0", "sdk": ">=0.3.0" }`
- **THEN** the command exits non-zero, the message names `engines.abinest` and `engines.core` with `engines.sdk`, and `dist/index.js` is not written by that run

#### Scenario: Invalid id
- **WHEN** `abinest build` runs with `id` `Hello`
- **THEN** the command exits non-zero and the message names `id` and is not JSON

### Requirement: Abinest bundler commands check the engines range against the SDK
`abinest build`, `abinest watch` and `abinest pack` MUST resolve `@abinest/plugin-sdk-server` from the plugin root, read its version, and fail when its `major.minor.patch` part is older than the lower bound of the manifest's engines range. The failure MUST exit non-zero before bundling, with a message that names the field the manifest declares, the range and the resolved version. An upper bound MUST NOT fail the check. `engines.sdk` MUST NOT be compared with any version.

#### Scenario: Build with a matching SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.3.0` and `engines.abinest` is `"^0.2.0"`
- **THEN** the command exits 0 and `dist/index.js` is written

#### Scenario: Build with a mismatched SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.2.0` and `engines.abinest` is `">=0.3.0"`
- **THEN** the command exits non-zero, the message names `engines.abinest`, `>=0.3.0` and `0.2.0`, and `dist/index.js` is not written by that run

#### Scenario: Deprecated form checks the core range
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.2.0` and `engines` is `{ "core": ">=0.3.0", "sdk": "^0.2.0" }`
- **THEN** the command exits non-zero and the message names `engines.core`, `>=0.3.0` and `0.2.0`

#### Scenario: Deprecated SDK range is not checked
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.3.0` and `engines` is `{ "core": "^0.2.0", "sdk": ">=99.0.0" }`
- **THEN** the command exits 0

#### Scenario: Watch with a mismatched SDK
- **WHEN** `abinest watch` starts in a plugin root whose resolved SDK version is older than the lower bound of the manifest's engines range
- **THEN** the command exits non-zero and does not enter watch mode

## REMOVED Requirements

### Requirement: Abinest bundler commands check the SDK range
**Reason**: The check compared the bundled SDK with `engines.sdk` and never compared `engines.core` with a version. `engines.sdk` is deprecated and no longer takes part in any check.
**Migration**: Replaced by "Abinest bundler commands check the engines range against the SDK", which compares the bundled SDK with `engines.abinest`, or with `engines.core` in the deprecated form. Set `engines.core` to the oldest abinest version the plugin needs, or switch to `engines.abinest`.

## MODIFIED Requirements

### Requirement: Manifest engines declare one abinest range
`plugin.json` `engines` MUST be a strict object in exactly one of two forms: `{ abinest }`, or the deprecated `{ core, sdk }`. Each value MUST be a valid semver range string. Any other combination of these keys, an unknown key, a missing `engines`, or a value that is not a string, is empty, or is not a valid semver range MUST fail parse. A parse failure MUST be handled like any other invalid manifest. Only the launch and bundler checks decide whether a valid range is accepted.

#### Scenario: New form accepted
- **WHEN** `engines` is `{ "abinest": ">=0.3.0" }`
- **THEN** the host accepts the manifest

#### Scenario: Deprecated form accepted
- **WHEN** `engines` is `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** the host accepts the manifest

#### Scenario: Caret and compound ranges accepted
- **WHEN** `engines` is `{ "abinest": "^0.3.0" }` or `{ "abinest": ">=0.2.0 <1.0.0" }`
- **THEN** the host accepts the manifest

#### Scenario: Wildcard range accepted
- **WHEN** `engines` is `{ "abinest": "*" }`
- **THEN** the host accepts the manifest

#### Scenario: Invalid range rejected
- **WHEN** `engines.abinest` or `engines.core` is `"not a range"` or `""` or `1`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Both forms rejected
- **WHEN** `engines` is `{ "abinest": ">=0.3.0", "core": ">=0.3.0", "sdk": ">=0.3.0" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Mixed keys rejected
- **WHEN** `engines` is `{ "abinest": ">=0.3.0", "sdk": ">=0.3.0" }` or `{ "abinest": ">=0.3.0", "core": ">=0.3.0" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Missing key rejected
- **WHEN** `engines` is `{ "core": "^0.2.0" }`, `{ "sdk": "^0.2.0" }` or `{}`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Unknown engines key rejected
- **WHEN** `engines` is `{ "abinest": ">=0.3.0", "node": ">=22" }`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Out-of-range declaration does not block start
- **WHEN** `engines.abinest` is `"^99.0.0"` and the rest of the manifest is valid
- **THEN** manifest parsing does not reject it: the plugin is discovered and its install row is upserted, and only the host launch check keeps it from starting

#### Scenario: Wildcard is discovered but not started
- **WHEN** the host's abinest version is `0.3.0` and `engines` is `{ "abinest": "*" }`
- **THEN** the plugin is discovered and its install row is upserted, and the host launch check rejects it as below the minimum supported version

### Requirement: Host checks engines lower bounds at launch
Before starting a plugin on boot, on enable through PATCH, or on reload, the host MUST check the manifest's engines range against its abinest version by the engines range lower-bound rule. If the range is rejected, the host MUST NOT start the plugin and MUST log one error naming the plugin, the field the manifest declares, the range, and the minimum supported version or the host's abinest version that caused it.

#### Scenario: Caret range starts on a later minor
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines` `{ "abinest": "^0.2.0" }`
- **THEN** hello is started

#### Scenario: Deprecated form uses the core range
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines` `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** hello is started

#### Scenario: SDK range newer than the host
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines` `{ "core": ">=0.2.0", "sdk": ">=0.4.0" }`
- **THEN** hello is started, because `engines.sdk` is not checked

#### Scenario: Range below the minimum supported version
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines.abinest` `"^0.1.0"`
- **THEN** hello is not started and an error names `hello`, `engines.abinest`, `^0.1.0` and the minimum supported version `0.2.0`

#### Scenario: Core range below the minimum supported version
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines` `{ "core": "^0.1.0", "sdk": "^0.2.0" }`
- **THEN** hello is not started and an error names `hello`, `engines.core`, `^0.1.0` and the minimum supported version `0.2.0`

#### Scenario: Range newer than the host
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines.abinest` `">=0.4.0"`
- **THEN** hello is not started and an error names `hello`, `engines.abinest`, `>=0.4.0` and the host version `0.3.0`

#### Scenario: Core range newer than the host
- **WHEN** the host's abinest version is `0.3.0` and hello declares `engines` `{ "core": ">=0.4.0", "sdk": "^0.2.0" }`
- **THEN** hello is not started and an error names `hello`, `engines.core`, `>=0.4.0` and the host version `0.3.0`

#### Scenario: Prerelease host is compared by its release part
- **WHEN** the host's abinest version is `0.3.0-rc.1` and hello declares `engines` `{ "abinest": ">=0.3.0" }`
- **THEN** hello is started, because the host version is compared as `0.3.0`

#### Scenario: Host reporting 0.0.0 is checked
- **WHEN** the host's abinest version is `0.0.0` and hello declares `engines.abinest` `"^0.2.0"`
- **THEN** hello is not started and no warning says the engines check is disabled

#### Scenario: Enable of an incompatible plugin
- **WHEN** an admin PATCHes hello with `enabled` true and hello's engines range is rejected
- **THEN** the row is `enabled` true, the response shows `running` false, and the API stays up

#### Scenario: Reload of an incompatible plugin
- **WHEN** a running hello is reloaded after its `plugin.json` changes `engines.abinest` to a range the host rejects
- **THEN** the old worker is stopped, no new worker is started, and `enabled` stays true

#### Scenario: Fixed manifest starts on the next reload
- **WHEN** hello was skipped as incompatible and its `plugin.json` is changed to an accepted range while watching is on
- **THEN** after the reload hello is running

### Requirement: Bundler SDK check is skipped when the SDK is unknown
When `@abinest/plugin-sdk-server` cannot be resolved from the plugin root, `abinest build`, `abinest watch` and `abinest pack` MUST print a warning that says the SDK could not be resolved, MUST skip the SDK lower-bound check, and MUST continue as if the check had passed. A resolved SDK MUST be checked whatever its version, including `0.0.0`.

#### Scenario: SDK not installed
- **WHEN** `abinest build` runs in a plugin root where `@abinest/plugin-sdk-server` cannot be resolved and `src/index.ts` does not import it
- **THEN** a warning says the SDK could not be resolved, the check is skipped, and the build exits 0

#### Scenario: Workspace-linked SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.0.0` and `engines.abinest` is `"^0.2.0"`
- **THEN** the command exits non-zero and the message names `engines.abinest`, `^0.2.0` and `0.0.0`

### Requirement: Bundler warns about a lower bound below the minimum supported version
`abinest build` and `abinest watch` MUST print a warning when the lower bound of the manifest's engines range is below the minimum supported version, naming the field, the range and the minimum supported version. The warning MUST NOT fail the command. `abinest pack` rejects such a range before it builds. `engines.sdk` MUST NOT be warned about.

#### Scenario: Build with an old range
- **WHEN** `abinest build` runs with `engines.abinest` `"^0.1.0"` and a resolved SDK version of `0.3.0`
- **THEN** a warning names `engines.abinest`, `^0.1.0` and `0.2.0`, and the command exits 0

#### Scenario: Build with a wildcard range
- **WHEN** `abinest build` runs with `engines.abinest` `"*"` and the resolved SDK version is `0.3.0`
- **THEN** a warning names `engines.abinest`, `*` and `0.2.0`, and the command exits 0

#### Scenario: Build with an old core range
- **WHEN** `abinest build` runs with `engines` `{ "core": "^0.1.0", "sdk": "^0.2.0" }` and the resolved SDK version is `0.3.0`
- **THEN** a warning names `engines.core`, `^0.1.0` and `0.2.0`, and the command exits 0

#### Scenario: Build with a wildcard SDK range
- **WHEN** `abinest build` runs with `engines` `{ "core": ">=0.2.0", "sdk": "*" }` and the resolved SDK version is `0.3.0`
- **THEN** no minimum-version warning is printed and the command exits 0
