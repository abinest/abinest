# Spec Delta

## ADDED Requirements

### Requirement: Files group
`files` MUST have `maxByteSize`, an integer from `1048576` to `2146435072` that defaults to `10485760`; `allowedExtensions`, `null` or a list, defaulting to `null`; and `maxAttachments`, `null` or an integer of at least 1, defaulting to `null`.

#### Scenario: Fresh install
- **WHEN** no `files` row is stored
- **THEN** it resolves to `{ "maxByteSize": 10485760, "allowedExtensions": null, "maxAttachments": null }`

#### Scenario: Above the ceiling
- **WHEN** an admin patches `files` with `maxByteSize` `2146435073`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no row changes

#### Scenario: Zero attachments
- **WHEN** an admin patches `files` with `maxAttachments` `0`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Limits cleared
- **WHEN** an admin patches `files` with `allowedExtensions` `null` and `maxAttachments` `null`
- **THEN** the response shows both as `null`

### Requirement: Allowed extensions are normalized values
A non-null `allowedExtensions` MUST hold 1 to 200 unique entries. Each entry MUST be 1 to 32 characters of lowercase letters, digits, `_`, `+` or `-`, starting with a letter or digit, with no dot. Any other value MUST be rejected with `422` and `VALIDATION_FAILED`.

#### Scenario: Empty list
- **WHEN** an admin patches `files` with `allowedExtensions` `[]`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Leading dot or uppercase
- **WHEN** an admin patches `files` with `allowedExtensions` `[".pdf"]` or `["PDF"]`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Duplicate
- **WHEN** an admin patches `files` with `allowedExtensions` `["pdf", "pdf"]`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Custom list
- **WHEN** an admin patches `files` with `allowedExtensions` `["pdf", "7z", "heic"]`
- **THEN** the response is `200` with that list

### Requirement: The files group needs no database change
The `files` group MUST be stored as a row of the existing `system_settings` table with the key `files`. This change MUST NOT alter any Prisma model, field, enum, relation, index, uniqueness, nullability, default or cascade, MUST NOT add a migration, and MUST NOT backfill rows. The row MUST be created only by the group's first write.

#### Scenario: Upgrade
- **WHEN** an instance upgrades to this version
- **THEN** no migration runs for this change and `system_settings` gains no row

#### Scenario: First save
- **WHEN** an admin patches `files` for the first time
- **THEN** one row with key `files` is created and no other row changes

## MODIFIED Requirements

### Requirement: The group set is closed
The settings keys MUST be exactly `general`, `auth`, `mail`, `notifications`, `plugins`, `updates`, `calls`, `diagnostics`, and `files`. The API MUST NOT read or write any other key.

#### Scenario: Unknown group on write
- **WHEN** an admin sends `PATCH /system/settings/theme`
- **THEN** the system responds with `404` and `NOT_FOUND`, and no row changes
