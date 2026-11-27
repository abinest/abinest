# Spec Delta

## MODIFIED Requirements

### Requirement: Admins read all settings
`GET /system/settings` MUST be available only to `ADMIN` callers. It MUST return every group's resolved values with secrets redacted, a `secretsWritable` boolean that is `true` only when `SETTINGS_ENCRYPTION_KEY` is configured, and a read-only `runtime` block with the core version, `NODE_ENV`, the active storage driver as `storageDriver` (`fs` or `s3`), whether realtime Redis is enabled, and the notification delivery backend (`redis` when `REDIS_URL` is set, otherwise `in-process`). The `runtime` block MUST NOT include `storageEnabled`.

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
