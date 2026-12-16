## ADDED Requirements

### Requirement: Engines range lower bound and minimum supported version
The lower bound of an engines range MUST be the lowest version the range matches, compared by its `major.minor.patch` part. The minimum supported version MUST be `0.2.0`. A range MUST be accepted against a version exactly when its lower bound is at or above the minimum supported version and at or below that version's `major.minor.patch` part. The upper bound of a range MUST NOT affect acceptance. A range that matches no version MUST be rejected as below the minimum supported version.

#### Scenario: Caret range accepted on a later minor
- **WHEN** the range is `^0.2.0` and the version is `0.3.0`
- **THEN** the range is accepted

#### Scenario: Lower bound equal to the version
- **WHEN** the range is `>=0.3.0` and the version is `0.3.0`
- **THEN** the range is accepted

#### Scenario: Lower bound below the minimum supported version
- **WHEN** the range is `^0.1.0`, `*`, `<1.0.0` or `>=0.1.0`
- **THEN** the range is rejected as below the minimum supported version for every version

#### Scenario: Lower bound newer than the version
- **WHEN** the range is `>=0.4.0` and the version is `0.3.0`
- **THEN** the range is rejected as newer than the version

#### Scenario: Range that matches no version
- **WHEN** the range is `>1.0.0 <0.5.0`
- **THEN** the range is rejected as below the minimum supported version

#### Scenario: Alternatives use the lowest one
- **WHEN** the range is `^0.2.0 || ^1.0.0` and the version is `0.3.0`
- **THEN** the range is accepted, and `^0.1.0 || ^0.2.0` is rejected as below the minimum supported version

#### Scenario: Prerelease parts are ignored
- **WHEN** the range is `>=0.3.0-beta.1` and the version is `0.3.0-rc.2`
- **THEN** the range is accepted, because both are compared as `0.3.0`

### Requirement: Manifest engines declare core and SDK version ranges
`plugin.json` `engines` MUST be a strict object with required `core` and `sdk`, each a string that is a valid semver range. A range that is not a string, is empty, or is not a valid semver range MUST fail parse, as MUST a missing key or an unknown key. A parse failure MUST be handled like any other invalid manifest. Whether a valid range is accepted MUST be decided only by the host launch check and the bundler checks, not by manifest parsing.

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

#### Scenario: Wildcard is discovered but not started
- **WHEN** the host core and SDK versions are `0.3.0` and `engines` is `{ "core": "*", "sdk": "*" }`
- **THEN** the plugin is discovered and its install row is upserted, and the host launch check rejects it as below the minimum supported version

### Requirement: Host checks engines lower bounds at launch
Before starting a plugin on boot, on enable through PATCH, or on reload, the host MUST check `engines.core` against its `@abinest/api` version and `engines.sdk` against its `@abinest/plugin-sdk-server` version by the engines range lower-bound rule. If either is rejected, the host MUST NOT start the plugin and MUST log one error per rejected field naming the plugin, field and range, plus the minimum supported version or the host version that caused it.

#### Scenario: Caret range starts on a later minor
- **WHEN** the host core and SDK versions are `0.3.0` and hello declares `engines` `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** hello is started

#### Scenario: Core range below the minimum supported version
- **WHEN** the host core and SDK versions are `0.3.0` and hello declares `engines.core` `"^0.1.0"`
- **THEN** hello is not started and an error names `hello`, `engines.core`, `^0.1.0` and the minimum supported version `0.2.0`

#### Scenario: Core range newer than the host
- **WHEN** the host core version is `0.3.0` and hello declares `engines.core` `">=0.4.0"`
- **THEN** hello is not started and an error names `hello`, `engines.core`, `>=0.4.0` and the host core version `0.3.0`

#### Scenario: SDK range newer than the host
- **WHEN** the host SDK version is `0.3.0`, `engines.core` is accepted and hello declares `engines.sdk` `">=0.4.0"`
- **THEN** hello is not started and an error names `hello`, `engines.sdk`, `>=0.4.0` and the host SDK version `0.3.0`

#### Scenario: Prerelease host is compared by its release part
- **WHEN** the host core and SDK versions are `0.3.0-rc.1` and hello declares `engines` `{ "core": ">=0.3.0", "sdk": ">=0.3.0" }`
- **THEN** hello is started, because the host versions are compared as `0.3.0`

#### Scenario: Host reporting 0.0.0 is checked
- **WHEN** the host core version is `0.0.0` and hello declares `engines.core` `"^0.2.0"`
- **THEN** hello is not started and no warning says the engines check is disabled

#### Scenario: Enable of an incompatible plugin
- **WHEN** an admin PATCHes hello with `enabled` true and hello's engines are not satisfied
- **THEN** the row is `enabled` true, the response shows `running` false, and the API stays up

#### Scenario: Reload of an incompatible plugin
- **WHEN** a running hello is reloaded after its `plugin.json` changes `engines.core` to a range the host does not satisfy
- **THEN** the old worker is stopped, no new worker is started, and `enabled` stays true

#### Scenario: Fixed manifest starts on the next reload
- **WHEN** hello was skipped as incompatible and its `plugin.json` is changed to a satisfied range while watching is on
- **THEN** after the reload hello is running

### Requirement: Bundler warns about a lower bound below the minimum supported version
`abinest build` and `abinest watch` MUST print a warning for each of `engines.core` and `engines.sdk` whose lower bound is below the minimum supported version, naming the field, the range and the minimum supported version. The warning MUST NOT fail the command. `abinest pack` rejects such a range before it builds.

#### Scenario: Build with an old core range
- **WHEN** `abinest build` runs with `engines.core` `"^0.1.0"` and a satisfied `engines.sdk`
- **THEN** a warning names `engines.core`, `^0.1.0` and `0.2.0`, and the command exits 0

#### Scenario: Build with a wildcard SDK range
- **WHEN** `abinest build` runs with `engines.sdk` `"*"` and the resolved SDK version is `0.3.0`
- **THEN** a warning names `engines.sdk`, `*` and `0.2.0`, and the command exits 0

## MODIFIED Requirements

### Requirement: Abinest bundler commands check the SDK range
`abinest build`, `abinest watch` and `abinest pack` MUST resolve `@abinest/plugin-sdk-server` from the plugin root, read its version, and fail when its `major.minor.patch` part is older than the lower bound of `engines.sdk`. The failure MUST exit non-zero before bundling, with a message that names `engines.sdk`, the range and the resolved version. An upper bound of `engines.sdk` MUST NOT fail the check. These commands MUST NOT compare `engines.core` with any version.

#### Scenario: Build with a matching SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.3.0` and `engines.sdk` is `"^0.2.0"`
- **THEN** the command exits 0 and `dist/index.js` is written

#### Scenario: Build with a mismatched SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.2.0` and `engines.sdk` is `">=0.3.0"`
- **THEN** the command exits non-zero, the message names `engines.sdk`, `>=0.3.0` and `0.2.0`, and `dist/index.js` is not written by that run

#### Scenario: Watch with a mismatched SDK
- **WHEN** `abinest watch` starts in a plugin root whose resolved SDK version is older than the lower bound of `engines.sdk`
- **THEN** the command exits non-zero and does not enter watch mode

#### Scenario: Core range is not checked by the CLI
- **WHEN** `abinest build` runs with `engines.core` `">=99.0.0"` and a satisfied `engines.sdk`
- **THEN** the command exits 0

### Requirement: Bundler SDK check is skipped when the SDK is unknown
When `@abinest/plugin-sdk-server` cannot be resolved from the plugin root, `abinest build`, `abinest watch` and `abinest pack` MUST print a warning that says the SDK could not be resolved, MUST skip the SDK lower-bound check, and MUST continue as if the check had passed. A resolved SDK MUST be checked whatever its version, including `0.0.0`.

#### Scenario: SDK not installed
- **WHEN** `abinest build` runs in a plugin root where `@abinest/plugin-sdk-server` cannot be resolved and `src/index.ts` does not import it
- **THEN** a warning says the SDK could not be resolved, the check is skipped, and the build exits 0

#### Scenario: Workspace-linked SDK
- **WHEN** `abinest build` runs in a plugin root whose resolved SDK version is `0.0.0` and `engines.sdk` is `"^0.2.0"`
- **THEN** the command exits non-zero and the message names `engines.sdk`, `^0.2.0` and `0.0.0`

## REMOVED Requirements

### Requirement: Manifest engines declare core and SDK ranges
**Reason**: Its rule that `*` is satisfied by every version no longer holds under the lower-bound rule.
**Migration**: Replaced by "Manifest engines declare core and SDK version ranges", which keeps the parse rules unchanged.

### Requirement: Host enforces manifest engines at launch
**Reason**: The host no longer checks that its version satisfies the full range.
**Migration**: Replaced by "Host checks engines lower bounds at launch". Plugins should declare `>=` ranges whose lower bound is at or above `0.2.0`.

### Requirement: Unversioned host skips the engines check
**Reason**: Every workspace package carries a real version, so no supported build reports `0.0.0`, and the bypass let any plugin start on such a host.
**Migration**: None for self-hosters. A host that reports `0.0.0` now applies the engines check like any other version.
