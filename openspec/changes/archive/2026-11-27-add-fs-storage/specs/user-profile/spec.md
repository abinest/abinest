# Spec Delta

## MODIFIED Requirements

### Requirement: Caller uploads own avatar
A signed-in caller MUST be able to upload one image as multipart bytes for their avatar. On success the system MUST decode the image, produce exactly the catalog profiles `thumb` and `sm` through the image-process capability, store those webp bytes under stable per-user object keys for those profiles, set `User.avatarUpdatedAt` to the current time, and return the public user. The system MUST NOT create a `File` row. An upload whose MIME type is not `image/jpeg`, `image/png`, `image/gif`, or `image/webp` MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT change storage or `avatarUpdatedAt`. An upload larger than 5242880 bytes MUST be rejected with `422` and `VALIDATION_FAILED`. A request with no file part MUST be rejected with `422` and `VALIDATION_FAILED`. When image processing fails, the system MUST reject with `IMAGE_PROCESS_FAILED` and MUST NOT leave a partial avatar or update `avatarUpdatedAt`. A request without a valid session MUST be rejected with `401`. The avatar upload route MUST be available whichever storage driver is configured.

#### Scenario: Avatar upload succeeds
- **WHEN** a signed-in caller uploads a valid PNG under the size limit
- **THEN** `thumb` and `sm` webp objects are stored, `avatarUpdatedAt` is set, no `File` row is created, and the public user is returned

#### Scenario: Replace avatar
- **WHEN** a signed-in caller who already has an avatar uploads a new valid image
- **THEN** the previous avatar objects are replaced, `avatarUpdatedAt` is updated, and a later avatar read returns the new bytes

#### Scenario: Disallowed type
- **WHEN** a signed-in caller uploads `application/pdf` as an avatar
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not change `avatarUpdatedAt`

#### Scenario: Process failure
- **WHEN** the uploaded bytes cannot be decoded as an image
- **THEN** the system responds with `IMAGE_PROCESS_FAILED` and does not set a new avatar

#### Scenario: Upload with the default driver
- **WHEN** no storage variable is configured and a signed-in caller uploads a valid PNG
- **THEN** `thumb` and `sm` objects are stored and `avatarUpdatedAt` is set

### Requirement: Caller reads and deletes own avatar
A signed-in caller MUST be able to read their own avatar bytes for size `thumb` or `sm`. A successful read MUST stream `image/webp` with `Content-Length`, an `ETag` derived from `avatarUpdatedAt`, and a `Cache-Control` that is private (no shared/CDN cache) and may allow long-lived browser caching when the client cache-busts via a version query. The read MUST NOT require a `File` id. A missing avatar or unknown size MUST produce `404` and `AVATAR_NOT_FOUND`. A signed-in caller MUST be able to delete their own avatar: success MUST remove both stored profile objects, set `avatarUpdatedAt` to null, and respond with `204`. A later avatar read MUST return `AVATAR_NOT_FOUND`. A request without a valid session cookie MUST be rejected with `401`. Avatar read and delete routes MUST be available whichever storage driver is configured.

#### Scenario: Self reads thumb
- **WHEN** a signed-in caller with an avatar requests their avatar with size `thumb`
- **THEN** the response is `200` with `image/webp` body

#### Scenario: No avatar
- **WHEN** a signed-in caller without an avatar requests their avatar
- **THEN** the system responds with `404` and `AVATAR_NOT_FOUND`

#### Scenario: Delete avatar
- **WHEN** a signed-in caller with an avatar deletes it
- **THEN** the response is `204`, `avatarUpdatedAt` is null, and a later read returns `AVATAR_NOT_FOUND`

#### Scenario: Other user avatar not in scope
- **WHEN** a signed-in caller requests another user's stored avatar bytes by user id
- **THEN** that read is specified by "Signed-in caller reads any user's avatar bytes" and is no longer forbidden here

### Requirement: Signed-in caller reads any user's avatar bytes
A signed-in caller MUST be able to read stored avatar bytes for any user id and size `thumb` or `sm`. A successful read MUST stream `image/webp` with `Content-Length`, an `ETag` derived from that user's `avatarUpdatedAt`, and a `Cache-Control` that is private (no shared/CDN cache) and may allow long-lived browser caching when the client cache-busts via a version query. The read MUST NOT require a `File` id, a platform admin role, a shared project, or a shared room. JSON responses MUST NOT include avatar URLs or storage keys; the client MUST build the image URL. A missing user, a user with no avatar, a missing stored object, or an unknown size MUST produce `404` and `AVATAR_NOT_FOUND`. A request without a valid session cookie MUST be rejected with `401`. This read MUST be available whichever storage driver is configured. Upload, replace, and delete MUST remain limited to the caller's own avatar.

#### Scenario: Member reads another user's thumb
- **WHEN** a signed-in non-admin whose session is valid requests `thumb` for a user who has an avatar
- **THEN** the response is `200` with `image/webp` body and no admin role is required

#### Scenario: Caller reads own bytes by user id
- **WHEN** a signed-in caller requests their own user id and size `sm`
- **THEN** the response is `200` with `image/webp` body

#### Scenario: Missing avatar
- **WHEN** a signed-in caller requests avatar bytes for a user whose `avatarUpdatedAt` is null
- **THEN** the system responds with `404` and `AVATAR_NOT_FOUND`

#### Scenario: Unknown user
- **WHEN** a signed-in caller requests avatar bytes for a user id that does not exist
- **THEN** the system responds with `404` and `AVATAR_NOT_FOUND`

#### Scenario: No session
- **WHEN** a request reads another user's avatar without a valid session cookie
- **THEN** the system responds with `401`

#### Scenario: Storage disabled
- **WHEN** the API runs with a leftover `STORAGE_ENABLED=false` and a signed-in caller requests `thumb` for a user who has an avatar
- **THEN** the response is `200` with `image/webp` body

#### Scenario: Stored object missing after a driver switch
- **WHEN** a user has `avatarUpdatedAt` set but no avatar object exists under the active driver
- **THEN** the system responds with `404` and `AVATAR_NOT_FOUND`
