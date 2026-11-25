# Spec Delta

## MODIFIED Requirements

### Requirement: plugin.json manifest
A plugin root MUST contain `plugin.json` as a strict object with required `id` (1 to 64 characters matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`), required `version` matching `major.minor.patch` with no prerelease, required `engines`, optional `persona` as a strict object with required `name` (trimmed 1 to 120 characters), optional `storage` boolean, and optional `ui` boolean. Unknown fields MUST fail parse. The file MUST NOT require `entry`, permissions, or contributions.

#### Scenario: Valid hello manifest
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1", "engines": { "core": "^0.1.0", "sdk": "^0.1.0" } }`
- **THEN** the host accepts it

#### Scenario: Valid persona
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1", "engines": { "core": "^0.1.0", "sdk": "^0.1.0" }, "persona": { "name": "Hello" } }`
- **THEN** the host accepts it

#### Scenario: Valid storage
- **WHEN** `plugin.json` has a valid `id`, `version` and `engines`, and `storage` is `true` or `false`
- **THEN** the host accepts it

#### Scenario: Valid ui
- **WHEN** `plugin.json` has a valid `id`, `version` and `engines`, and `ui` is `true` or `false`
- **THEN** the host accepts it

#### Scenario: Extra field rejected
- **WHEN** `plugin.json` includes a field other than `id`, `version`, `engines`, `persona`, `storage`, and `ui`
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

#### Scenario: Missing engines rejected
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1" }`
- **THEN** the host rejects the manifest and does not start that plugin

## ADDED Requirements

### Requirement: Manifest engines declare core and SDK ranges
`plugin.json` `engines` MUST be a strict object with required `core` and `sdk`, each a string that is a valid semver range. A range that is not a string, is empty, or is not a valid semver range MUST fail parse, as MUST a missing key or an unknown key. The host and the CLI MUST only validate these ranges. They MUST NOT compare them with any host, core, or SDK version, and an out-of-range but valid declaration MUST NOT stop a plugin from starting.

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
- **THEN** the host starts the plugin as it would for any valid manifest
