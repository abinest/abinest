## MODIFIED Requirements

### Requirement: The group set is closed
The settings keys MUST be exactly `general`, `auth`, `mail`, `notifications`, `plugins`, `updates`, `calls`, `diagnostics`, `files`, `access`, and `passwordPolicy`. The API MUST NOT read or write any other key.

#### Scenario: Unknown group on write
- **WHEN** an admin sends `PATCH /system/settings/theme`
- **THEN** the system responds with `404` and `NOT_FOUND`, and no row changes

## ADDED Requirements

### Requirement: Password policy group
`passwordPolicy` MUST have `minLength` (integer 8 to 128, default `8`), `requireUppercase`, `requireLowercase`, `requireDigit` and `requireSymbol` (booleans, default `false`), `historyCount` (integer 0 to 24, default `5`) and `expiryDays` (integer 1 to 3650 or `null`, default `90`). Any other value MUST be rejected with `422` and `VALIDATION_FAILED`. The group has no secret fields.

#### Scenario: Fresh install
- **WHEN** no `passwordPolicy` row is stored
- **THEN** it resolves to `{ "minLength": 8, "requireUppercase": false, "requireLowercase": false, "requireDigit": false, "requireSymbol": false, "historyCount": 5, "expiryDays": 90 }`

#### Scenario: Out of range
- **WHEN** an admin patches `passwordPolicy` with `minLength` `7`, `historyCount` `25` or `expiryDays` `0`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no row changes

#### Scenario: Partial write
- **WHEN** an admin patches `passwordPolicy` with only `requireDigit` `true`
- **THEN** the response shows `requireDigit` `true` and the other fields unchanged

#### Scenario: Expiry off
- **WHEN** an admin patches `passwordPolicy` with `expiryDays` `null`
- **THEN** the response is `200` with `expiryDays` `null`

### Requirement: The password policy group needs no settings table change
The `passwordPolicy` group MUST be stored as a row of the existing `system_settings` table with the key `passwordPolicy`, and the row MUST be created only by the group's first write. The database changes of this capability are defined by the `password-policy` capability, not by the settings table.

#### Scenario: First save
- **WHEN** an admin patches `passwordPolicy` for the first time
- **THEN** one row with key `passwordPolicy` is created and no other row changes
