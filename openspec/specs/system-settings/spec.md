# system-settings Specification

## Purpose

Lets admins manage instance-wide settings at runtime instead of through environment variables. It covers how settings are stored per group, validated, defaulted, kept secret, and read or written through the admin API.

## Requirements

### Requirement: SystemSetting stores one JSON row per group
The Prisma schema MUST add a `SystemSetting` model mapped to `system_settings` with `id` (cuid primary key), `key` (`VarChar(120)`, unique), `value` (`Json`), `updatedById` (`String?`), `createdAt` (default now), and `updatedAt`. `updatedById` MUST be indexed and MUST relate to `User` with `onDelete: SetNull`, and `User` MUST gain only the matching back-relation. The migration MUST be created with the create-only script and MUST NOT backfill rows.

#### Scenario: Table shape after migration
- **WHEN** the migration is applied
- **THEN** `system_settings` has `id`, `key`, `value`, `updatedById`, `createdAt`, and `updatedAt`, with a unique constraint on `key` and an index on `updatedById`

#### Scenario: No rows after deploy
- **WHEN** the migration is applied to a database with existing users
- **THEN** `system_settings` is empty

#### Scenario: Deleting the last editor keeps the row
- **WHEN** the user referenced by a row's `updatedById` is deleted
- **THEN** the row remains and its `updatedById` is `null`

### Requirement: The group set is closed
The settings keys MUST be exactly `general`, `security`, `mail`, `notifications`, `plugins`, `updates`, `calls`, `diagnostics`, `files`, and `access`. The API MUST NOT read or write any other key.

#### Scenario: Unknown group on write
- **WHEN** an admin sends `PATCH /system/settings/theme`
- **THEN** the system responds with `404` and `NOT_FOUND`, and no row changes

### Requirement: Missing fields resolve to defaults
A group without a stored row MUST resolve to its defaults. A stored row that lacks a field the current schema defines MUST resolve that field to its default and keep the other stored fields. Every write MUST validate the merged group and reject a violation with `422` and `VALIDATION_FAILED` without changing the row.

#### Scenario: Fresh install
- **WHEN** `system_settings` is empty and an admin requests `GET /system/settings`
- **THEN** every group in the body has its default values and both secrets report `unset`

#### Scenario: Field added after a row was stored
- **WHEN** a stored `mail` row lacks a field that the current schema defines
- **THEN** that field resolves to its default and the other stored fields are kept

### Requirement: General group
`general` MUST have `appName`, a string of 1 to 60 characters that defaults to `"abinest"`.

#### Scenario: Empty name rejected
- **WHEN** an admin patches `general` with `appName` `""`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

### Requirement: Mail group
`mail` MUST have `enabled` (default `false`), `host` (string or `null`, default `null`), `port` (integer 1 to 65535, default `587`), `secure` (default `false`), `user` (default `""`), the secret `password`, and `from` (non-empty, default `"abinest <noreply@localhost>"`). `host` MUST be non-empty when `enabled` is `true`.

#### Scenario: Enabling mail without a host
- **WHEN** an admin patches `mail` with `{ "enabled": true }` and no host is stored
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Port out of range
- **WHEN** an admin patches `mail` with `port` `70000`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

### Requirement: Notifications group
`notifications` MUST have `emailEnabled`, a boolean that defaults to `false`.

#### Scenario: Default off
- **WHEN** no `notifications` row is stored
- **THEN** `notifications.emailEnabled` resolves to `false`

### Requirement: Plugins group
`plugins` MUST have `registryRepo` (`<owner>/<name>`, default `"abinest/plugin-registry"`), the secret `registryToken`, and `registryCacheTtlSeconds` (integer 0 or more, default `300`).

#### Scenario: Invalid registry repository
- **WHEN** an admin patches `plugins` with `registryRepo` `not-a-repo`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

### Requirement: Updates group
`updates` MUST have `checkEnabled`, a boolean that defaults to `true`.

#### Scenario: Default on
- **WHEN** no `updates` row is stored
- **THEN** `updates.checkEnabled` resolves to `true`

### Requirement: Notification email requires mail
Setting `notifications.emailEnabled` to `true` MUST be rejected with `422` and `VALIDATION_FAILED` unless the resolved `mail.enabled` is `true`. Turning `mail.enabled` off while `notifications.emailEnabled` is `true` MUST be allowed, and notification email then stops until mail is enabled again.

#### Scenario: Mail disabled
- **WHEN** `mail.enabled` is `false` and an admin patches `notifications` with `emailEnabled` `true`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the row is unchanged

#### Scenario: Mail enabled
- **WHEN** `mail.enabled` is `true` and an admin patches `notifications` with `emailEnabled` `true`
- **THEN** the system responds with `200` and `emailEnabled` is `true`

#### Scenario: Mail switched off later
- **WHEN** `notifications.emailEnabled` is `true` and an admin patches `mail` with `enabled` `false`
- **THEN** the write succeeds and `notifications.emailEnabled` stays `true`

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

### Requirement: Admins read all settings
`GET /system/settings` MUST be available only to `ADMIN` callers. It MUST return every group's resolved values with secrets redacted, and a read-only `runtime` block with the core version, `NODE_ENV`, the active storage driver as `storageDriver` (`fs` or `s3`), whether realtime Redis is enabled, and the notification delivery backend (`redis` when `REDIS_URL` is set, otherwise `in-process`). The `runtime` block MUST NOT include `storageEnabled`. The response MUST NOT include `secretsWritable`.

#### Scenario: Non-admin
- **WHEN** a signed-in `USER` requests `GET /system/settings`
- **THEN** the system responds with `403` and `FORBIDDEN`

#### Scenario: Unauthenticated
- **WHEN** a caller without a valid session requests `GET /system/settings`
- **THEN** the system responds with `401`

#### Scenario: Runtime block
- **WHEN** an admin requests `GET /system/settings` on an instance with `STORAGE_DRIVER=s3`
- **THEN** `runtime.storageDriver` is `s3` and `runtime` has no `storageEnabled`

#### Scenario: Default storage driver
- **WHEN** an admin requests `GET /system/settings` on an instance with no `STORAGE_DRIVER`
- **THEN** `runtime.storageDriver` is `fs`

#### Scenario: Delivery backend without Redis
- **WHEN** an admin requests `GET /system/settings` on an instance with no `REDIS_URL`
- **THEN** `runtime.notificationBackend` is `in-process`

#### Scenario: No writability flag
- **WHEN** an admin requests `GET /system/settings`
- **THEN** the response has no `secretsWritable` field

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

### Requirement: Writes take effect without a restart
After a successful write, every later read of that group in the same API process MUST return the new values. Consumers MUST read settings when they use them, not once at boot.

#### Scenario: Registry repo change
- **WHEN** an admin changes `plugins.registryRepo` and then lists registry plugins
- **THEN** the index is read from the new repository without a restart

### Requirement: Secret fields are write-only
`mail.password` and `plugins.registryToken` MUST be redacted on every read to `{ "state": "unset" | "set" | "unreadable" }`. On write, a string MUST set the secret, `null` MUST clear it, and an omitted field MUST keep the stored secret. Secret values MUST NOT appear in responses, logs, or error details.

#### Scenario: Saving a tab without retyping the password
- **WHEN** a password is stored and an admin patches `mail` with `{ "port": 465 }`
- **THEN** the password is still stored and the response shows `password.state` `set`

#### Scenario: Clearing the token
- **WHEN** an admin patches `plugins` with `{ "registryToken": null }`
- **THEN** registry requests are sent without credentials and the response shows `registryToken.state` `unset`

### Requirement: Secrets are encrypted with a key derived from APP_SECRET
Secrets MUST be stored only in encrypted form, under the `system-settings` key derived from `APP_SECRET`, and tagged with an identifier of that key. Setting and clearing a secret MUST always be possible. The `SETTINGS_SECRET_KEY_MISSING` error code MUST NOT exist.

#### Scenario: Stored form
- **WHEN** an admin sets `mail.password` to `hunter2-long`
- **THEN** the `mail` row's JSON does not contain `hunter2-long`

#### Scenario: Saving a secret on a fresh install
- **WHEN** an admin patches `mail` with a `password` string on an instance that sets only the required environment variables
- **THEN** the system stores the password and the response shows `password.state` `set`

#### Scenario: Stored under SETTINGS_ENCRYPTION_KEY
- **WHEN** `mail.password` was stored under `SETTINGS_ENCRYPTION_KEY` before the upgrade
- **THEN** `GET /system/settings` reports `password.state` `unreadable` and succeeds

### Requirement: A secret under another key is unreadable, not fatal
When a stored secret was encrypted with a different key, reads MUST report its state as `unreadable` and consumers MUST treat it as unset. The request MUST NOT fail.

#### Scenario: Key rotated
- **WHEN** `mail.password` was stored under one `APP_SECRET` and the API restarts with another `APP_SECRET`
- **THEN** `GET /system/settings` reports `password.state` `unreadable` and succeeds

#### Scenario: Re-entering fixes it
- **WHEN** a secret is `unreadable` and an admin patches it with a new string under the current key
- **THEN** its state becomes `set`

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
