# Spec Delta

## MODIFIED Requirements

### Requirement: Caller changes own password
A signed-in caller MUST be able to change their password by sending `currentPassword` and `newPassword` (length 8–128). The request body MUST NOT include a `refreshToken` field. The system MUST identify the current session from the `sid` cookie. The system MUST verify `currentPassword` with the stored hash before updating. On success the system MUST store a new argon2 hash for `newPassword`, MUST revoke every other active session for that user, MUST leave the current session active, and MUST respond with `204`. A wrong `currentPassword` MUST be rejected with `401` and `AUTH_INVALID_CREDENTIALS` and MUST NOT change the hash or revoke sessions. A missing, invalid, or foreign session cookie MUST be rejected with `401` and MUST NOT change the hash. A request without a valid access session MUST be rejected with `401`. The update MUST NOT change email, name, or role.

#### Scenario: Password change succeeds
- **WHEN** a signed-in caller sends the correct current password, a valid new password, and a valid `sid` cookie
- **THEN** the response is `204`, the new password works for login, other sessions for that user are revoked, and the current session remains active

#### Scenario: Wrong current password
- **WHEN** a signed-in caller sends an incorrect current password
- **THEN** the system responds with `401` and `AUTH_INVALID_CREDENTIALS` and the password hash is unchanged

#### Scenario: Invalid session on change
- **WHEN** a signed-in caller sends a valid password pair but the `sid` cookie is missing or is not an active session for that user
- **THEN** the system responds with `401` and the password hash is unchanged

### Requirement: Panel profile page edits name, avatar, and password
The panel MUST provide an authenticated `/profile` route. The page MUST show the caller's email as read-only, a form to edit `name`, controls to upload and remove the avatar with a preview of the current avatar or initials fallback, and a separate security form for password change. The account menu MUST offer a control that navigates to the profile page. Avatar preview MUST use a same-origin `<img>` / avatar `src` pointing at `GET /auth/me/avatar` so the session cookie authenticates the request; the page MUST NOT fetch avatar bytes into a blob URL and MUST NOT attach an `Authorization` header. The preview URL MUST include a cache-busting query derived from `avatarUpdatedAt` when an avatar exists. The password form MUST send only `currentPassword` and `newPassword`. Room message avatars MUST continue to show initials only; this change MUST NOT wire other users' photos into the room UI. Profile writes MUST follow panel-feedback busy, in-flow error, and success acknowledgement rules. All user-facing strings MUST go through i18n.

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
- **THEN** the room avatar control still shows initials and does not request another user's avatar bytes
