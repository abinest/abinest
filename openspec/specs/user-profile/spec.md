# user-profile Specification

## Purpose

Defines how a session user manages their own name, profile-owned avatar and password, and sees a profile page in the panel for that. A session caller can also read the stored avatar bytes by user id; upload, deletion and the profile preview belong to the owner.

## Requirements

### Requirement: User schema records optional avatar timestamp
The Prisma `User` model MUST gain an optional nullable `avatarUpdatedAt` field of type `DateTime` with no default. A null value MUST mean the user has no avatar. A non-null value MUST mean avatar object bytes exist for that user and MUST be used as the cache-busting signal for avatar reads. Existing `User` fields, indexes, relations, and cascades MUST remain unchanged except for this added field. The schema MUST NOT add an `avatarFileId`, a `File` relation for avatars, or avatar storage keys on the row. Database schema changes MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT include a data backfill. Local and development environments MUST apply the schema by hard-resetting the database rather than migrating historical rows.

#### Scenario: New column shape
- **WHEN** the schema is applied
- **THEN** `users` has nullable `avatarUpdatedAt` and no avatar file foreign key

#### Scenario: Null means no avatar
- **WHEN** a user has never uploaded an avatar
- **THEN** `avatarUpdatedAt` is null

### Requirement: Caller updates own name
A signed-in caller MUST be able to update their own `name` through the API. The request body MUST accept `name` as a trimmed string of length 1–120 or null to clear the name. A successful update MUST return the public user including `id`, `email`, `name`, `role`, `avatarUpdatedAt`, and the caller's raw `availability`, and MUST NOT return a password hash. The update MUST NOT change `email`, `role`, `passwordHash`, `emailVerified`, or `availability`. A body that omits `name` MUST be rejected with `422` and `VALIDATION_FAILED`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Name update succeeds
- **WHEN** a signed-in caller sends a valid name
- **THEN** the response is the updated public user with that name and unchanged email, role, and availability

#### Scenario: Name clear
- **WHEN** a signed-in caller sends `name: null`
- **THEN** the stored name is null and the public user returns a null name

#### Scenario: Unauthenticated update
- **WHEN** a caller without a valid session updates the profile name
- **THEN** the system responds with `401` and does not change the user


#### Scenario: Name update succeeds
- **WHEN** a signed-in caller sends a valid name
- **THEN** the response is the updated public user with that name and unchanged email and role

#### Scenario: Name clear
- **WHEN** a signed-in caller sends `name: null`
- **THEN** the stored name is null and the public user returns a null name

#### Scenario: Unauthenticated update
- **WHEN** a caller without a valid session updates the profile name
- **THEN** the system responds with `401` and does not change the user

### Requirement: Public user exposes avatarUpdatedAt
`GET /auth/me` and every successful profile name, availability, avatar, or preferences mutation response MUST include `avatarUpdatedAt` as an ISO datetime string when set, or null when the user has no avatar, MUST include the caller's raw `availability`, and MUST include the resolved `preferences` bag from the user-preferences capability. Clients MUST NOT receive storage keys or avatar URLs in the JSON body.

#### Scenario: Me includes avatar stamp
- **WHEN** a signed-in caller with an avatar requests `GET /auth/me`
- **THEN** the body includes a non-null `avatarUpdatedAt` and omits storage keys

#### Scenario: Me without avatar
- **WHEN** a signed-in caller without an avatar requests `GET /auth/me`
- **THEN** `avatarUpdatedAt` is null

#### Scenario: Me includes raw availability
- **WHEN** a signed-in caller whose stored availability is `INVISIBLE` requests `GET /auth/me`
- **THEN** the body includes `availability` `INVISIBLE`

#### Scenario: Me includes preferences
- **WHEN** a signed-in caller requests `GET /auth/me`
- **THEN** the body includes `preferences` with `notificationSound`, `notificationSoundId`, and `mentionSoundId`

### Requirement: Caller uploads own avatar
A signed-in caller MUST be able to upload one image as multipart bytes for their avatar. On success the system MUST decode the image, produce exactly the catalog profiles `thumb` and `sm` through the image-process capability, store those webp bytes under stable per-user object keys for those profiles, set `User.avatarUpdatedAt` to the current time, and return the public user. The system MUST NOT create a `File` row. The upload MUST use the `image` preset of the upload-policy capability: an upload whose MIME type is not `image/jpeg`, `image/png`, `image/gif`, or `image/webp` MUST be rejected with `422` and `FILE_TYPE_NOT_ALLOWED` and MUST NOT change storage or `avatarUpdatedAt`. An upload larger than 5242880 bytes MUST be rejected with `422` and `FILE_TOO_LARGE`. A request with no file part MUST be rejected with `422` and `VALIDATION_FAILED`. When image processing fails, the system MUST reject with `IMAGE_PROCESS_FAILED` and MUST NOT leave a partial avatar or update `avatarUpdatedAt`. A request without a valid session MUST be rejected with `401`. The avatar upload route MUST be available whichever storage driver is configured.

#### Scenario: Avatar upload succeeds
- **WHEN** a signed-in caller uploads a valid PNG under the size limit
- **THEN** `thumb` and `sm` webp objects are stored, `avatarUpdatedAt` is set, no `File` row is created, and the public user is returned

#### Scenario: Replace avatar
- **WHEN** a signed-in caller who already has an avatar uploads a new valid image
- **THEN** the previous avatar objects are replaced, `avatarUpdatedAt` is updated, and a later avatar read returns the new bytes

#### Scenario: Disallowed type
- **WHEN** a signed-in caller uploads `application/pdf` as an avatar
- **THEN** the system responds with `422` and `FILE_TYPE_NOT_ALLOWED` and does not change `avatarUpdatedAt`

#### Scenario: Too large
- **WHEN** a signed-in caller uploads a 6 MiB PNG as an avatar
- **THEN** the system responds with `422` and `FILE_TOO_LARGE` and does not change `avatarUpdatedAt`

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

### Requirement: Caller changes own password
A signed-in caller MUST be able to change their password by sending `currentPassword` and `newPassword`. The request body MUST NOT include a `refreshToken` field. `newPassword` MUST be 8 to 128 characters and MUST satisfy the password complexity and history rules of the resolved `security` group. The system MUST identify the current session from the `sid` cookie. The system MUST verify `currentPassword` with the stored hash before checking the policy and before updating. On success the system MUST store a new argon2 hash for `newPassword`, MUST set `passwordChangedAt` to now, MUST record the new hash in `PasswordHistory`, MUST revoke every other active session for that user, MUST leave the current session active, and MUST respond with `204`. A wrong `currentPassword` MUST be rejected with `401` and `AUTH_INVALID_CREDENTIALS` and MUST NOT change the hash or revoke sessions. A `newPassword` that breaks the policy MUST be rejected with `422` and `PASSWORD_POLICY_VIOLATION` and MUST NOT change the hash or revoke sessions. A missing, invalid, or foreign session cookie MUST be rejected with `401` and MUST NOT change the hash. A request without a valid access session MUST be rejected with `401`. The update MUST NOT change email, name, or role. The endpoint MUST stay available to a user whose password is expired.

#### Scenario: Password change succeeds
- **WHEN** a signed-in caller sends the correct current password, a valid new password, and a valid `sid` cookie
- **THEN** the response is `204`, the new password works for login, other sessions for that user are revoked, and the current session remains active

#### Scenario: Wrong current password
- **WHEN** a signed-in caller sends an incorrect current password
- **THEN** the system responds with `401` and `AUTH_INVALID_CREDENTIALS` and the password hash is unchanged

#### Scenario: Invalid session on change
- **WHEN** a signed-in caller sends a valid password pair but the `sid` cookie is missing or is not an active session for that user
- **THEN** the system responds with `401` and the password hash is unchanged

#### Scenario: New password breaks the policy
- **WHEN** a signed-in caller sends the correct current password and a new password that fails a rule
- **THEN** the system responds with `422` and `PASSWORD_POLICY_VIOLATION`, the hash is unchanged and other sessions stay active

### Requirement: Panel profile page edits name, avatar, and password
The panel MUST provide an authenticated `/profile` route. The page MUST show the caller's email as read-only, a form to edit `name`, controls to upload and remove the avatar with a preview of the current avatar or initials fallback, a notifications card from the notification-sound capability, and a separate security form for password change. The account menu MUST offer a control that navigates to the profile page.

Choosing an avatar file MUST NOT upload that file. The panel MUST open a crop dialog for the selected image whose viewport is a circular mask over a 1:1 framed region. The user MUST be able to pan and zoom the photo so a different region fills the circle. The dialog MUST NOT offer a rotate control. Confirm MUST export a square raster of the framed region, MUST use one of `image/jpeg`, `image/png`, or `image/webp`, and MUST upload that file through the existing avatar write. When the source is large enough, the exported square MUST be at least 512 pixels on each side. The exported file MUST NOT bake a transparent circular cutout; the circle is a preview mask only. Cancel or dismiss MUST close the dialog, MUST release the local preview of the selected file, and MUST NOT change the stored avatar. A rejected or unreadable selection MUST NOT open the crop dialog and MUST NOT start an upload.

The saved avatar preview MUST use a same-origin `<img>` / avatar `src` pointing at `GET /auth/me/avatar` so the session cookie authenticates the request. The page MUST NOT fetch stored avatar bytes into a blob URL and MUST NOT attach an `Authorization` header. The crop dialog MAY use a temporary object URL only for the locally selected file and MUST revoke that URL when the dialog closes. The preview URL MUST include a cache-busting query derived from `avatarUpdatedAt` when an avatar exists. The password form MUST send only `currentPassword` and `newPassword`. Profile writes, including notification preference writes, MUST follow panel-feedback busy, in-flow error, and success acknowledgement rules. All user-facing strings MUST go through i18n.

#### Scenario: Open profile from account menu
- **WHEN** a signed-in user selects the profile entry in the account menu
- **THEN** the panel opens the profile page

#### Scenario: Save name
- **WHEN** the user submits a valid name on the profile page
- **THEN** the name is saved and a short-lived success acknowledgement names the save

#### Scenario: Selecting a photo opens crop
- **WHEN** the user chooses a valid jpeg, png, gif, or webp file on the profile page
- **THEN** a crop dialog opens with a circular mask over that photo and no avatar upload has started

#### Scenario: Confirm uploads the cropped square
- **WHEN** the user confirms the crop of a valid photo
- **THEN** the panel uploads a square image of the framed region through the existing avatar write, the page shows the new avatar from the cookie-authenticated avatar URL (with an updated cache-bust query), and a success acknowledgement names the upload

#### Scenario: Cancel leaves the stored avatar unchanged
- **WHEN** the user dismisses the crop dialog
- **THEN** no avatar upload runs and the stored avatar preview is unchanged

#### Scenario: Upload avatar preview
- **WHEN** the user uploads a valid avatar on the profile page
- **THEN** the page shows the new avatar from the cookie-authenticated avatar URL (with an updated cache-bust query) and a success acknowledgement names the upload

#### Scenario: Change password
- **WHEN** the user submits a valid password change on the profile page
- **THEN** the write succeeds with a busy control until settle and a success acknowledgement names the password change

#### Scenario: Notifications card is on the profile page
- **WHEN** a signed-in user opens `/profile`
- **THEN** the page shows the notifications card with mode and sound controls beside the identity and security cards

#### Scenario: Rooms stay initials
- **WHEN** a user who has an avatar appears in a room message list
- **THEN** room faces follow the room-messages avatar-photo requirement instead of staying initials-only

### Requirement: Caller updates own availability
A signed-in caller MUST be able to change only their stored availability through `PATCH /auth/me/status`. The body MUST be `{ availability }` where `availability` is one of `AVAILABLE`, `AWAY`, `BUSY`, `DO_NOT_DISTURB`, or `INVISIBLE`, and MUST NOT include `name`, `email`, or `role`. A successful update MUST persist that value until the caller changes it again, including across logout and later sign-in, MUST return the public user including the raw `availability`, and MUST NOT change `name`, `email`, `role`, `passwordHash`, `emailVerified`, or `avatarUpdatedAt`. An unknown value or a body that omits `availability` MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT change the row. A request without a valid session MUST be rejected with `401`.

#### Scenario: Status update succeeds
- **WHEN** a signed-in caller sends `{ "availability": "BUSY" }`
- **THEN** the stored availability is `BUSY` and the response includes `availability` `BUSY`

#### Scenario: Invisible persists after reconnect
- **WHEN** a signed-in caller sets `INVISIBLE`, signs out, and signs in again
- **THEN** `GET /auth/me` still returns `availability` `INVISIBLE`

#### Scenario: Invalid status is rejected
- **WHEN** a signed-in caller sends `{ "availability": "ONLINE" }`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the stored availability is unchanged

#### Scenario: Unauthenticated status update
- **WHEN** a caller without a valid session patches `/auth/me/status`
- **THEN** the system responds with `401` and does not change any user

### Requirement: The profile password form shows the password rules
The password form on the profile page MUST show the enabled complexity rules from the public settings with live met and not met marks, and MUST show the failed rules of a `PASSWORD_POLICY_VIOLATION` response.

#### Scenario: Rules listed
- **WHEN** `requireSymbol` is on and a user opens the password form
- **THEN** the form lists the symbol rule and marks it not met until the new password has a symbol
