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
The closed key set for this change MUST be `notifications.soundMode`, `notifications.soundId`, and `notifications.mentionSoundId`. `notifications.soundMode` MUST store one of `ALL`, `MENTIONS`, or `SILENT`. `notifications.soundId` and `notifications.mentionSoundId` MUST store a catalog sound id from the notification-sound capability. When a key has no row, the resolved bag MUST use `ALL` for `notifications.soundMode` and the catalog default id for both sound keys. Theme, locale, and availability MUST NOT be stored as preference keys. Unknown keys MUST NOT be persisted.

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
