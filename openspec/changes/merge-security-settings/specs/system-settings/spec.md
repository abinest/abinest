# Spec Delta

## REMOVED Requirements

### Requirement: Auth group

**Reason**: The `auth` group is merged into `security`.

**Migration**: Use `PATCH /system/settings/security`. Field names are unchanged.

### Requirement: Password policy group

**Reason**: The `passwordPolicy` group is merged into `security`.

**Migration**: Use `PATCH /system/settings/security` with the `password` prefixed field names.

### Requirement: The password policy group needs no settings table change

**Reason**: There is no `passwordPolicy` row any more.

**Migration**: Values are stored in the `security` row; old rows are not carried over.

## ADDED Requirements

### Requirement: Security group
`security` MUST hold the session, email verification and password policy settings as flat fields. It has no secret fields. Any value outside a field's range MUST be rejected with `422` and `VALIDATION_FAILED`.

#### Scenario: Fresh install
- **WHEN** no `security` row is stored
- **THEN** it resolves to `{ "sessionTtlDays": 7, "sessionIdleHours": 12, "emailVerificationRequired": false, "passwordMinLength": 8, "passwordRequireUppercase": false, "passwordRequireLowercase": false, "passwordRequireDigit": false, "passwordRequireSymbol": false, "passwordHistoryCount": 5, "passwordExpiryDays": 90 }`

#### Scenario: Old groups are gone
- **WHEN** an admin requests `GET /system/settings`
- **THEN** `settings` has `security` and has neither `auth` nor `passwordPolicy`

#### Scenario: Old group write
- **WHEN** an admin sends `PATCH /system/settings/auth` or `PATCH /system/settings/passwordPolicy`
- **THEN** the system responds with `404` and `NOT_FOUND`, and no row changes

### Requirement: Session fields of the security group
`sessionTtlDays` MUST be an integer from 1 to 365 that defaults to `7`, `sessionIdleHours` an integer from 1 to 720 that defaults to `12`, and `emailVerificationRequired` a boolean that defaults to `false`. `sessionIdleHours` MUST NOT exceed `sessionTtlDays * 24`.

#### Scenario: Idle longer than absolute TTL
- **WHEN** an admin patches `security` with `sessionTtlDays` `1` and `sessionIdleHours` `48`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the `security` row is unchanged

#### Scenario: Zero idle rejected
- **WHEN** an admin patches `security` with `sessionIdleHours` `0`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

### Requirement: Password fields of the security group
`passwordMinLength` MUST be an integer from 8 to 128 (default `8`), `passwordRequireUppercase`, `passwordRequireLowercase`, `passwordRequireDigit` and `passwordRequireSymbol` booleans (default `false`), `passwordHistoryCount` an integer from 0 to 24 (default `5`) and `passwordExpiryDays` an integer from 1 to 3650 or `null` (default `90`).

#### Scenario: Out of range
- **WHEN** an admin patches `security` with `passwordMinLength` `7`, `passwordHistoryCount` `25` or `passwordExpiryDays` `0`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no row changes

#### Scenario: Partial write
- **WHEN** an admin patches `security` with only `passwordRequireDigit` `true`
- **THEN** the response shows `passwordRequireDigit` `true` and the other fields unchanged

#### Scenario: Expiry off
- **WHEN** an admin patches `security` with `passwordExpiryDays` `null`
- **THEN** the response is `200` with `passwordExpiryDays` `null`

### Requirement: The security group needs no database change
`security` MUST be stored as one row of the existing `system_settings` table with the key `security`, created only by the group's first write. There MUST be no schema change, migration or backfill. Rows with the keys `auth` or `passwordPolicy` MUST NOT be read, written or deleted.

#### Scenario: First save
- **WHEN** an admin patches `security` for the first time
- **THEN** one row with key `security` is created and no other row changes

#### Scenario: Values under the old keys
- **WHEN** an `auth` row holds `sessionTtlDays` `30` and no `security` row exists
- **THEN** boot succeeds, `security.sessionTtlDays` resolves to `7` and the `auth` row is left as it is

## MODIFIED Requirements

### Requirement: The group set is closed
The settings keys MUST be exactly `general`, `security`, `mail`, `notifications`, `plugins`, `updates`, `calls`, `diagnostics`, `files`, and `access`. The API MUST NOT read or write any other key.

#### Scenario: Unknown group on write
- **WHEN** an admin sends `PATCH /system/settings/theme`
- **THEN** the system responds with `404` and `NOT_FOUND`, and no row changes

### Requirement: Stored values are the only source
The API MUST resolve every group field from the stored row, falling back to the contract default. It MUST NOT read `SESSION_TTL_DAYS`, `SESSION_IDLE_HOURS`, any `MAIL_*` variable, `NOTIFICATION_ENABLED`, `NOTIFICATION_EMAIL_ENABLED`, any `PLUGIN_REGISTRY_*` variable, `UPDATE_CHECK_ENABLED`, or `STORAGE_PRESIGN_EXPIRES_SECONDS`. A leftover variable MUST NOT fail boot and MUST NOT be logged.

#### Scenario: Leftover mail env after upgrade
- **WHEN** the API starts with `MAIL_ENABLED=true` and `MAIL_HOST` set and no `mail` row exists
- **THEN** boot succeeds and the resolved `mail.enabled` is `false`

#### Scenario: Leftover session env
- **WHEN** `SESSION_TTL_DAYS=30` is set and no `security` row exists
- **THEN** new sessions use the 7-day default

### Requirement: An invalid stored row falls back to defaults
When a stored row cannot be parsed by its group schema, the API MUST resolve that group to its defaults, MUST log the group key without its value, and MUST NOT fail the request.

#### Scenario: Corrupt auth row
- **WHEN** the `security` row holds `{ "sessionTtlDays": "abc" }`
- **THEN** `GET /system/settings` succeeds and `security` shows the defaults

### Requirement: Admins patch one group at a time
`PATCH /system/settings/:group` MUST be available only to `ADMIN` callers. The body MUST be a non-empty partial of the group's fields and MUST NOT contain unknown fields. The system MUST merge the body over the resolved group, validate the result, store it, record the caller as `updatedById`, and return the resolved group with secrets redacted. Omitted fields MUST stay unchanged.

#### Scenario: Partial update
- **WHEN** an admin patches `security` with `{ "sessionIdleHours": 8 }` and `sessionTtlDays` is stored as `14`
- **THEN** the stored `security` has `sessionTtlDays` `14` and `sessionIdleHours` `8`

#### Scenario: Empty body
- **WHEN** an admin patches `general` with `{}`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Unknown field
- **WHEN** an admin patches `updates` with `{ "interval": 5 }`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Non-admin write
- **WHEN** a signed-in `USER` patches `general`
- **THEN** the system responds with `403` and `FORBIDDEN` and no row changes

### Requirement: Email verification requires mail
Setting `security.emailVerificationRequired` to `true` MUST be rejected with `422` and `VALIDATION_FAILED`, with an error on `emailVerificationRequired`, unless the resolved `mail.enabled` is `true`. Turning `mail.enabled` off while `security.emailVerificationRequired` is `true` MUST be allowed, and verification then stops being required until mail is enabled again. The stored value MUST stay `true`.

#### Scenario: Mail disabled
- **WHEN** `mail.enabled` is `false` and an admin patches `security` with `emailVerificationRequired` `true`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the row is unchanged

#### Scenario: Mail enabled
- **WHEN** `mail.enabled` is `true` and an admin patches `security` with `emailVerificationRequired` `true`
- **THEN** the system responds with `200` and `emailVerificationRequired` is `true`

#### Scenario: Mail switched off later
- **WHEN** `security.emailVerificationRequired` is `true` and an admin patches `mail` with `enabled` `false`
- **THEN** the write succeeds and `security.emailVerificationRequired` stays `true`

#### Scenario: Applies without a restart
- **WHEN** an admin turns verification on while an unverified user is signed in
- **THEN** that user's next request is rejected with `EMAIL_NOT_VERIFIED`
