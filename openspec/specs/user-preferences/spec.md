# user-preferences Specification

## Purpose

Defines how the session owner writes to their account preferences through generic rows, how defaults apply for missing keys, and how they are read once in the self `PublicUser` response.

## Requirements

### Requirement: UserPreference stores one JSON value per key
The Prisma schema MUST add a `UserPreference` model mapped to `user_preferences`. It MUST include `id` as a cuid primary key, required `userId`, required `key` as a string of length 1 to 120, required `value` as `Json`, `createdAt` defaulting to now, and `updatedAt`. `userId` MUST relate to `User` with `onDelete: Cascade`. The pair `(userId, key)` MUST be unique. `userId` MUST be indexed. The schema MUST NOT add a type column, a namespace table, or preference columns on `User`. Existing `User` fields, indexes, relations, and cascades MUST remain unchanged except for the new `preferences` relation. Database schema changes MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT backfill preference rows. New users and existing users without a key MUST be treated as having no row for that key.

#### Scenario: New table shape
- **WHEN** the schema is applied
- **THEN** `user_preferences` has `id`, `userId`, `key`, `value`, `createdAt`, and `updatedAt`, with uniqueness on `(userId, key)` and cascade delete from `users`

#### Scenario: No backfill
- **WHEN** the schema is applied on a database that already has users
- **THEN** those users have zero preference rows

#### Scenario: Deleting a user removes preferences
- **WHEN** a user is deleted
- **THEN** that user's preference rows are cascade-deleted

### Requirement: Known notification preference keys and defaults
The closed key set for this change MUST be `notifications.soundMode`, `notifications.soundId`, `notifications.mentionSoundId`, and `system.dismissedUpdateVersion`. `notifications.soundMode` MUST store one of `ALL`, `MENTIONS`, or `SILENT`. `notifications.soundId` and `notifications.mentionSoundId` MUST store a catalog sound id from the notification-sound capability. When a key has no row, the resolved bag MUST use `ALL` for `notifications.soundMode` and the catalog default id for both sound keys. Theme, locale, and availability MUST NOT be stored as preference keys. Unknown keys MUST NOT be persisted.

#### Scenario: Missing rows resolve to defaults
- **WHEN** a signed-in user has no preference rows
- **THEN** the resolved bag uses sound mode `ALL` and the catalog default id for both sound ids

#### Scenario: Stored mode wins
- **WHEN** the user has `notifications.soundMode` `SILENT`
- **THEN** the resolved bag's sound mode is `SILENT`

### Requirement: Self public user includes the resolved preferences bag
`GET /auth/me`, login, register, and every successful self mutation that returns the public user (name, avatar, availability, and preferences) MUST include `preferences` with `notificationSound` (`ALL`, `MENTIONS`, or `SILENT`), `notificationSoundId`, and `mentionSoundId`, using stored values when present and defaults when absent. The bag MUST NOT include raw EAV rows, unknown keys, or other users' preferences. Admin user, project member, search person, mention candidate, directory, and roster payloads MUST omit `preferences`. A stored sound id that is no longer in the catalog MUST resolve to the catalog default on read and MUST NOT fail the request. Clients MUST NOT poll a preferences endpoint after hydrate. A request without a valid session MUST be rejected with `401`.

#### Scenario: Me includes defaults
- **WHEN** a signed-in user with no preference rows requests `GET /auth/me`
- **THEN** the body includes `preferences.notificationSound` `ALL` and both sound ids equal to the catalog default

#### Scenario: Login includes stored values
- **WHEN** a user whose stored mode is `MENTIONS` signs in
- **THEN** the session user includes `preferences.notificationSound` `MENTIONS`

#### Scenario: Other-user payloads omit the bag
- **WHEN** a signed-in caller reads the directory, an admin user, or a project member
- **THEN** those bodies omit `preferences`

#### Scenario: Orphan sound id falls back
- **WHEN** `notifications.soundId` stores an id absent from the catalog
- **THEN** `GET /auth/me` returns the catalog default for `notificationSoundId` and succeeds

### Requirement: Caller patches own notification preferences
A signed-in caller MUST be able to change their notification preferences through `PATCH /auth/me/preferences`. The body MUST accept any non-empty subset of `notificationSound`, `notificationSoundId`, and `mentionSoundId`, and MUST NOT include `name`, `email`, `role`, `availability`, or unknown fields. A successful write MUST upsert only the corresponding keys (`notifications.soundMode`, `notifications.soundId`, `notifications.mentionSoundId`), MUST leave omitted keys unchanged, MUST return the public user including the full resolved `preferences` bag, and MUST NOT change `name`, `email`, `role`, `passwordHash`, `emailVerified`, `avatarUpdatedAt`, or `availability`. `notificationSound` MUST be one of `ALL`, `MENTIONS`, or `SILENT`. Each sound id MUST be a current catalog id. An empty body, an unknown field, an unknown sound id, or an unknown mode MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT change any row. Name, avatar, and availability writes MUST NOT change preference rows. A request without a valid session MUST be rejected with `401`.

#### Scenario: Partial patch upserts one key
- **WHEN** a signed-in caller sends `{ "notificationSound": "SILENT" }`
- **THEN** `notifications.soundMode` is `SILENT`, sound id rows are unchanged, and the response bag includes `SILENT` plus the resolved sound ids

#### Scenario: Both sound ids can differ
- **WHEN** a signed-in caller sends distinct catalog ids for `notificationSoundId` and `mentionSoundId`
- **THEN** both keys are stored and the response bag returns those ids

#### Scenario: Unknown sound id is rejected
- **WHEN** a signed-in caller sends `notificationSoundId` `not-a-sound`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no preference row changes

#### Scenario: Empty body is rejected
- **WHEN** a signed-in caller sends `{}`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no preference row changes

#### Scenario: Name write leaves preferences
- **WHEN** a signed-in caller patches their name
- **THEN** preference rows are unchanged and the response still includes the resolved `preferences` bag

#### Scenario: Unauthenticated patch
- **WHEN** a caller without a valid session patches `/auth/me/preferences`
- **THEN** the system responds with `401` and does not change any row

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
