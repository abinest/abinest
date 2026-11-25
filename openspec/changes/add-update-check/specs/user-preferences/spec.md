# Spec Delta

## MODIFIED Requirements

### Requirement: Known notification preference keys and defaults
The closed key set for this change MUST be `notifications.soundMode`, `notifications.soundId`, `notifications.mentionSoundId`, and `system.dismissedUpdateVersion`. `notifications.soundMode` MUST store one of `ALL`, `MENTIONS`, or `SILENT`. `notifications.soundId` and `notifications.mentionSoundId` MUST store a catalog sound id from the notification-sound capability. When a key has no row, the resolved bag MUST use `ALL` for `notifications.soundMode` and the catalog default id for both sound keys. Theme, locale, and availability MUST NOT be stored as preference keys. Unknown keys MUST NOT be persisted.

#### Scenario: Missing rows resolve to defaults
- **WHEN** a signed-in user has no preference rows
- **THEN** the resolved bag uses sound mode `ALL` and the catalog default id for both sound ids

#### Scenario: Stored mode wins
- **WHEN** the user has `notifications.soundMode` `SILENT`
- **THEN** the resolved bag's sound mode is `SILENT`

## ADDED Requirements

### Requirement: The dismissed update version is stored as a preference row
The dismissed update version MUST be stored as a row in the existing `user_preferences` table with `key` `system.dismissedUpdateVersion` and a JSON string `value` holding a stable `X.Y.Z` version. This change MUST NOT alter the Prisma schema, MUST NOT add a migration, and MUST NOT backfill rows. A user without that row MUST be treated as having dismissed no version.

#### Scenario: First dismissal creates a row
- **WHEN** an admin with no `system.dismissedUpdateVersion` row stores `1.4.0`
- **THEN** one `user_preferences` row exists for that admin with key `system.dismissedUpdateVersion` and value `"1.4.0"`

#### Scenario: Later dismissal replaces the value
- **WHEN** an admin whose stored value is `"1.4.0"` stores `1.4.1`
- **THEN** that admin still has exactly one row for the key, with value `"1.4.1"`

#### Scenario: Existing users after deploy
- **WHEN** this change is deployed on a database with existing users
- **THEN** no `system.dismissedUpdateVersion` rows exist until an admin dismisses a version

### Requirement: The preferences document carries system keys only for admins
`GET /preferences` and every successful `PATCH /preferences` response MUST include `system.dismissedUpdateVersion` when the caller has the `ADMIN` role, and MUST NOT include any `system.*` key for any other caller. For an admin the value MUST be the stored version when a valid `X.Y.Z` is stored. It MUST be `null` when no row exists or the stored value is invalid, and that read MUST NOT fail.

#### Scenario: Admin without a row
- **WHEN** an `ADMIN` with no `system.dismissedUpdateVersion` row requests `GET /preferences`
- **THEN** the body includes `system.dismissedUpdateVersion` `null` alongside the user keys

#### Scenario: Admin with a stored version
- **WHEN** an `ADMIN` whose stored value is `"1.4.0"` requests `GET /preferences`
- **THEN** the body includes `system.dismissedUpdateVersion` `"1.4.0"`

#### Scenario: Corrupt stored value
- **WHEN** an `ADMIN`'s stored value is `42`
- **THEN** `GET /preferences` succeeds with `system.dismissedUpdateVersion` `null`

#### Scenario: Regular user never sees system keys
- **WHEN** a `USER` with a `system.dismissedUpdateVersion` row requests `GET /preferences`
- **THEN** the body has no `system.dismissedUpdateVersion` property

### Requirement: Only admins patch system keys
`PATCH /preferences` MUST accept `system.dismissedUpdateVersion` from `ADMIN` callers, alone or with user keys, and MUST upsert only the sent keys. A value that is not a stable `X.Y.Z` string MUST be rejected with `422` and `VALIDATION_FAILED`. A body with any `system.*` key from a non-admin MUST be rejected with `403` and `AUTH_INSUFFICIENT_ROLE`. Rejections MUST change no row.

#### Scenario: Admin patches the dismissed version
- **WHEN** an `ADMIN` sends `PATCH /preferences` with `{"system.dismissedUpdateVersion": "1.4.0"}`
- **THEN** the stored value is `"1.4.0"`, other preference rows are unchanged, and the response includes `"1.4.0"`

#### Scenario: Prerelease version rejected
- **WHEN** an `ADMIN` sends `{"system.dismissedUpdateVersion": "1.4.0-rc.1"}`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no preference row changes

#### Scenario: Regular user sends a system key
- **WHEN** a `USER` sends `PATCH /preferences` with `{"notifications.soundMode": "SILENT", "system.dismissedUpdateVersion": "1.4.0"}`
- **THEN** the system responds with `403` and `AUTH_INSUFFICIENT_ROLE` and no preference row changes, including `notifications.soundMode`

#### Scenario: Unauthenticated patch
- **WHEN** a caller without a valid session sends `PATCH /preferences` with the dismissed version
- **THEN** the system responds with `401` and no row changes
