# Spec Delta

## ADDED Requirements

### Requirement: Access group
`access` MUST have `registration` (`open`, `invitation` or `closed`, default `open`), `allowedEmailDomains` (`null` or a list, default `null`), `projectCreation` (`everyone` or `admins`, default `everyone`) and `maxJoinLinkDuration` (`unlimited`, `30d`, `7d`, `1d` or `1h`, default `unlimited`). Any other value MUST be rejected with `422` and `VALIDATION_FAILED`.

#### Scenario: Fresh install
- **WHEN** no `access` row is stored
- **THEN** it resolves to `{ "registration": "open", "allowedEmailDomains": null, "projectCreation": "everyone", "maxJoinLinkDuration": "unlimited" }`

#### Scenario: Unknown mode
- **WHEN** an admin patches `access` with `registration` `"approval"`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no row changes

#### Scenario: Partial write
- **WHEN** an admin patches `access` with only `projectCreation` `admins`
- **THEN** the response shows `projectCreation` `admins` and the other fields unchanged

### Requirement: Allowed email domains are normalized values
A non-null `allowedEmailDomains` MUST hold 1 to 100 unique entries. Each entry MUST be a lowercase domain name of at most 253 characters: two or more dot-separated labels of letters, digits and `-`, where no label starts or ends with `-`. An entry with `@`, a wildcard, uppercase or surrounding spaces MUST be rejected with `422` and `VALIDATION_FAILED`.

#### Scenario: Empty list
- **WHEN** an admin patches `access` with `allowedEmailDomains` `[]`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Not a bare domain
- **WHEN** an admin patches `access` with `allowedEmailDomains` `["@acme.com"]`, `["*.acme.com"]` or `["ACME.com"]`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Duplicate
- **WHEN** an admin patches `access` with `allowedEmailDomains` `["acme.com", "acme.com"]`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Valid list
- **WHEN** an admin patches `access` with `allowedEmailDomains` `["acme.com", "mail.acme.com"]`
- **THEN** the response is `200` with that list

### Requirement: The access group needs no database change
The `access` group MUST be stored as a row of the existing `system_settings` table with the key `access`. This change MUST NOT alter any Prisma model, field, enum, relation, index, uniqueness, nullability, default or cascade, MUST NOT add a migration, and MUST NOT backfill rows. The row MUST be created only by the group's first write. Changing `maxJoinLinkDuration` MUST NOT rewrite any `join_tokens` row.

#### Scenario: Upgrade
- **WHEN** an instance upgrades to this version
- **THEN** no migration runs for this change and `system_settings` gains no row

#### Scenario: First save
- **WHEN** an admin patches `access` for the first time
- **THEN** one row with key `access` is created and no other row changes

#### Scenario: Limit change leaves tokens untouched
- **WHEN** an admin patches `access` with `maxJoinLinkDuration` `7d` while join tokens exist
- **THEN** every `join_tokens` row keeps its stored `expiresAt` and `revokedAt`

## MODIFIED Requirements

### Requirement: The group set is closed
The settings keys MUST be exactly `general`, `auth`, `mail`, `notifications`, `plugins`, `updates`, `calls`, `diagnostics`, `files`, and `access`. The API MUST NOT read or write any other key.

#### Scenario: Unknown group on write
- **WHEN** an admin sends `PATCH /system/settings/theme`
- **THEN** the system responds with `404` and `NOT_FOUND`, and no row changes
