# Spec Delta

## ADDED Requirements

### Requirement: Sign-in protection fields of the security group
`maxFailedLogins` MUST be an integer from 3 to 10 (default `5`), `lockoutMinutes` from 5 to 30 (default `15`), `maxFailedLoginsPerIp` from 20 to 1000 (default `50`), `maxRegistrationsPerIp` from 1 to 1000 (default `5`) and `maxFailedPasswordChanges` from 3 to 10 (default `5`). Any other value, including `null`, MUST be rejected with `422` and `VALIDATION_FAILED`.

#### Scenario: Out of range
- **WHEN** an admin patches `security` with `maxFailedLogins` `11`, `lockoutMinutes` `31` or `maxFailedLoginsPerIp` `19`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no row changes

#### Scenario: Null rejected
- **WHEN** an admin patches `security` with `maxRegistrationsPerIp` `null`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

### Requirement: The sign-in protection fields need no database change
The sign-in protection fields MUST be stored in the JSON value of the `security` row of the existing `system_settings` table. There MUST be no Prisma schema change, migration or backfill. A stored `security` row without them MUST resolve them to their defaults and keep its other values.

#### Scenario: Row stored before the upgrade
- **WHEN** a stored `security` row holds `sessionTtlDays` `30` and none of the sign-in protection fields
- **THEN** `security` resolves with `sessionTtlDays` `30` and `maxFailedLogins` `5`, and the row is not rewritten

## MODIFIED Requirements

### Requirement: Security group
`security` MUST hold the session, email verification, password policy and sign-in protection settings as flat fields. It has no secret fields. Any value outside a field's range MUST be rejected with `422` and `VALIDATION_FAILED`.

#### Scenario: Fresh install
- **WHEN** no `security` row is stored
- **THEN** it resolves to `{ "sessionTtlDays": 7, "sessionIdleHours": 12, "emailVerificationRequired": false, "passwordMinLength": 8, "passwordRequireUppercase": false, "passwordRequireLowercase": false, "passwordRequireDigit": false, "passwordRequireSymbol": false, "passwordHistoryCount": 5, "passwordExpiryDays": 90, "maxFailedLogins": 5, "lockoutMinutes": 15, "maxFailedLoginsPerIp": 50, "maxRegistrationsPerIp": 5, "maxFailedPasswordChanges": 5 }`

#### Scenario: Old groups are gone
- **WHEN** an admin requests `GET /system/settings`
- **THEN** `settings` has `security` and has neither `auth` nor `passwordPolicy`

#### Scenario: Old group write
- **WHEN** an admin sends `PATCH /system/settings/auth` or `PATCH /system/settings/passwordPolicy`
- **THEN** the system responds with `404` and `NOT_FOUND`, and no row changes
