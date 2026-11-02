# Spec Delta

## ADDED Requirements

### Requirement: Signed-in caller reads any user's avatar bytes
A signed-in caller MUST be able to read stored avatar bytes for any user id and size `thumb` or `sm`. A successful read MUST stream `image/webp` with `Content-Length`, an `ETag` derived from that user's `avatarUpdatedAt`, and a `Cache-Control` that is private (no shared/CDN cache) and may allow long-lived browser caching when the client cache-busts via a version query. The read MUST NOT require a `File` id, a platform admin role, a shared project, or a shared room. JSON responses MUST NOT include avatar URLs or storage keys; the client MUST build the image URL. A missing user, a user with no avatar, a missing stored object, or an unknown size MUST produce `404` and `AVATAR_NOT_FOUND`. A request without a valid session cookie MUST be rejected with `401`. When storage is disabled, this read MUST NOT be available. Upload, replace, and delete MUST remain limited to the caller's own avatar.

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
- **WHEN** storage is disabled and a signed-in caller requests another user's avatar
- **THEN** the read is not available

## MODIFIED Requirements

### Requirement: Caller reads and deletes own avatar
A signed-in caller MUST be able to read their own avatar bytes for size `thumb` or `sm`. A successful read MUST stream `image/webp` with `Content-Length`, an `ETag` derived from `avatarUpdatedAt`, and a `Cache-Control` that is private (no shared/CDN cache) and may allow long-lived browser caching when the client cache-busts via a version query. The read MUST NOT require a `File` id. A missing avatar or unknown size MUST produce `404` and `AVATAR_NOT_FOUND`. A signed-in caller MUST be able to delete their own avatar: success MUST remove both stored profile objects, set `avatarUpdatedAt` to null, and respond with `204`. A later avatar read MUST return `AVATAR_NOT_FOUND`. A request without a valid session cookie MUST be rejected with `401`. When storage is disabled, avatar read and delete routes MUST NOT be available.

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

### Requirement: Panel profile page edits name, avatar, and password
The panel MUST provide an authenticated `/profile` route. The page MUST show the caller's email as read-only, a form to edit `name`, controls to upload and remove the avatar with a preview of the current avatar or initials fallback, and a separate security form for password change. The account menu MUST offer a control that navigates to the profile page. Avatar preview MUST use a same-origin `<img>` / avatar `src` pointing at `GET /auth/me/avatar` so the session cookie authenticates the request; the page MUST NOT fetch avatar bytes into a blob URL and MUST NOT attach an `Authorization` header. The preview URL MUST include a cache-busting query derived from `avatarUpdatedAt` when an avatar exists. The password form MUST send only `currentPassword` and `newPassword`. Profile writes MUST follow panel-feedback busy, in-flow error, and success acknowledgement rules. All user-facing strings MUST go through i18n.

#### Scenario: Open profile from account menu
- **WHEN** a signed-in user selects the profile entry in the account menu
- **THEN** the panel opens the profile page

#### Scenario: Save name
- **WHEN** the user submits a valid name on the profile page
- **THEN** the name is saved and a short-lived success acknowledgement names the save

#### Scenario: Upload avatar preview
- **WHEN** the user uploads a valid avatar on the profile page
- **THEN** the page shows the new avatar from the cookie-authenticated avatar URL (with an updated cache-bust query) and a success acknowledgement names the upload

#### Scenario: Change password
- **WHEN** the user submits a valid password change on the profile page
- **THEN** the write succeeds with a busy control until settle and a success acknowledgement names the password change

#### Scenario: Rooms stay initials
- **WHEN** a user who has an avatar appears in a room message list
- **THEN** room faces follow the room-messages avatar-photo requirement instead of staying initials-only
