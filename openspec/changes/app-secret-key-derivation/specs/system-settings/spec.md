# Spec Delta

## MODIFIED Requirements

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

### Requirement: A secret under another key is unreadable, not fatal
When a stored secret was encrypted with a different key, reads MUST report its state as `unreadable` and consumers MUST treat it as unset. The request MUST NOT fail.

#### Scenario: Key rotated
- **WHEN** `mail.password` was stored under one `APP_SECRET` and the API restarts with another `APP_SECRET`
- **THEN** `GET /system/settings` reports `password.state` `unreadable` and succeeds

#### Scenario: Re-entering fixes it
- **WHEN** a secret is `unreadable` and an admin patches it with a new string under the current key
- **THEN** its state becomes `set`

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: Secrets are encrypted with SETTINGS_ENCRYPTION_KEY
**Reason**: `SETTINGS_ENCRYPTION_KEY` is removed. Secrets are encrypted with a key derived from the required `APP_SECRET`, so they can always be saved and a missing key can no longer occur.
**Migration**: Remove `SETTINGS_ENCRYPTION_KEY` from the environment and set `APP_SECRET`. After the upgrade, enter the SMTP password and the plugin registry token again under Settings.
