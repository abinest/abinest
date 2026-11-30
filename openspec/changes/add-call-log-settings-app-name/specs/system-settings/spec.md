# Spec Delta

## ADDED Requirements

### Requirement: Calls group
`calls` MUST have `enabled`, a boolean that defaults to `true`. It MUST be writable whether or not LiveKit is configured.

#### Scenario: Default on
- **WHEN** no `calls` row is stored
- **THEN** `calls.enabled` resolves to `true`

#### Scenario: Saved without LiveKit
- **WHEN** LiveKit is not configured and an admin patches `calls` with `{ "enabled": false }`
- **THEN** the system responds with `200` and `enabled` is `false`

### Requirement: Diagnostics group
`diagnostics` MUST have `logLevel`, one of `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `null`, defaulting to `null`. `silent` MUST be rejected.

#### Scenario: Default empty
- **WHEN** no `diagnostics` row is stored
- **THEN** `diagnostics.logLevel` resolves to `null`

#### Scenario: Silent is rejected
- **WHEN** an admin patches `diagnostics` with `logLevel` `"silent"`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no row changes

#### Scenario: Clearing the level
- **WHEN** a level is stored and an admin patches `diagnostics` with `logLevel` `null`
- **THEN** the response shows `logLevel` `null`

### Requirement: Calls and diagnostics need no database change
The `calls` and `diagnostics` groups MUST be stored as rows of the existing `system_settings` table with the keys `calls` and `diagnostics`. This change MUST NOT alter any Prisma model, field, enum, relation, index or constraint, MUST NOT add a migration, and MUST NOT backfill rows. A row MUST be created only by the group's first write.

#### Scenario: Upgrade
- **WHEN** an instance upgrades to this version
- **THEN** no migration runs for this change and `system_settings` gains no row

#### Scenario: First save
- **WHEN** an admin patches `calls` for the first time
- **THEN** one row with key `calls` is created and no other row changes

### Requirement: The runtime block reports whether calls are configured
The `runtime` block of `GET /system/settings` MUST include `callsConfigured`, which is `true` only when the LiveKit configuration is complete. It MUST NOT depend on `calls.enabled` and MUST NOT include any LiveKit value.

#### Scenario: Switched off but configured
- **WHEN** LiveKit is configured and `calls.enabled` is `false`
- **THEN** `runtime.callsConfigured` is `true`

#### Scenario: Not configured
- **WHEN** no `LIVEKIT_*` variable is set
- **THEN** `runtime.callsConfigured` is `false`

## MODIFIED Requirements

### Requirement: The group set is closed
The settings keys MUST be exactly `general`, `auth`, `mail`, `notifications`, `plugins`, `updates`, `calls`, and `diagnostics`. The API MUST NOT read or write any other key.

#### Scenario: Unknown group on write
- **WHEN** an admin sends `PATCH /system/settings/theme`
- **THEN** the system responds with `404` and `NOT_FOUND`, and no row changes
