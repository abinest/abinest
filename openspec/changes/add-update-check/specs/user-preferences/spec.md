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
- **WHEN** a user with no `system.dismissedUpdateVersion` row stores `1.4.0`
- **THEN** one `user_preferences` row exists for that user with key `system.dismissedUpdateVersion` and value `"1.4.0"`

#### Scenario: Later dismissal replaces the value
- **WHEN** a user whose stored value is `"1.4.0"` stores `1.4.1`
- **THEN** that user still has exactly one row for the key, with value `"1.4.1"`

#### Scenario: Existing users after deploy
- **WHEN** this change is deployed on a database with existing users
- **THEN** no `system.dismissedUpdateVersion` rows exist until a user dismisses a version

### Requirement: The preferences document includes the dismissed update version
`GET /preferences` and every successful `PATCH /preferences` response MUST include `system.dismissedUpdateVersion`. It MUST hold the stored version when a valid `X.Y.Z` value is stored. It MUST be `null` when no row exists or when the stored value is not a stable `X.Y.Z` string, and that read MUST NOT fail.

#### Scenario: No row
- **WHEN** a signed-in user with no `system.dismissedUpdateVersion` row requests `GET /preferences`
- **THEN** the body includes `system.dismissedUpdateVersion` `null`

#### Scenario: Stored version
- **WHEN** a signed-in user whose stored value is `"1.4.0"` requests `GET /preferences`
- **THEN** the body includes `system.dismissedUpdateVersion` `"1.4.0"`

#### Scenario: Corrupt stored value
- **WHEN** the stored value is `42`
- **THEN** `GET /preferences` succeeds with `system.dismissedUpdateVersion` `null`

### Requirement: The caller patches the dismissed update version
`PATCH /preferences` MUST accept `system.dismissedUpdateVersion` alone or with other known keys, from any signed-in caller regardless of role. It MUST upsert only that key and leave other preference rows unchanged. A value that is not a stable `X.Y.Z` string MUST be rejected with `422` and `VALIDATION_FAILED`, changing no row.

#### Scenario: Patch the dismissed version
- **WHEN** a signed-in caller sends `PATCH /preferences` with `{"system.dismissedUpdateVersion": "1.4.0"}`
- **THEN** the stored value is `"1.4.0"`, other preference rows are unchanged, and the response document includes `"1.4.0"`

#### Scenario: Prerelease version rejected
- **WHEN** a signed-in caller sends `{"system.dismissedUpdateVersion": "1.4.0-rc.1"}`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no preference row changes

#### Scenario: Non-version rejected
- **WHEN** a signed-in caller sends `{"system.dismissedUpdateVersion": "latest"}`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no preference row changes

#### Scenario: Unauthenticated patch
- **WHEN** a caller without a valid session sends `PATCH /preferences` with the dismissed version
- **THEN** the system responds with `401` and no row changes
