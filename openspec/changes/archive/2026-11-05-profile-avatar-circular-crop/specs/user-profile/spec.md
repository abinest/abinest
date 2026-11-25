# Spec Delta

## MODIFIED Requirements

### Requirement: Panel profile page edits name, avatar, and password
The panel MUST provide an authenticated `/profile` route. The page MUST show the caller's email as read-only, a form to edit `name`, controls to upload and remove the avatar with a preview of the current avatar or initials fallback, and a separate security form for password change. The account menu MUST offer a control that navigates to the profile page.

Choosing an avatar file MUST NOT upload that file. The panel MUST open a crop dialog for the selected image whose viewport is a circular mask over a 1:1 framed region. The user MUST be able to pan and zoom the photo so a different region fills the circle. The dialog MUST NOT offer a rotate control. Confirm MUST export a square raster of the framed region, MUST use one of `image/jpeg`, `image/png`, or `image/webp`, and MUST upload that file through the existing avatar write. When the source is large enough, the exported square MUST be at least 512 pixels on each side. The exported file MUST NOT bake a transparent circular cutout; the circle is a preview mask only. Cancel or dismiss MUST close the dialog, MUST release the local preview of the selected file, and MUST NOT change the stored avatar. A rejected or unreadable selection MUST NOT open the crop dialog and MUST NOT start an upload.

The saved avatar preview MUST use a same-origin `<img>` / avatar `src` pointing at `GET /auth/me/avatar` so the session cookie authenticates the request. The page MUST NOT fetch stored avatar bytes into a blob URL and MUST NOT attach an `Authorization` header. The crop dialog MAY use a temporary object URL only for the locally selected file and MUST revoke that URL when the dialog closes. The preview URL MUST include a cache-busting query derived from `avatarUpdatedAt` when an avatar exists. The password form MUST send only `currentPassword` and `newPassword`. Profile writes MUST follow panel-feedback busy, in-flow error, and success acknowledgement rules. All user-facing strings MUST go through i18n.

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

#### Scenario: Rooms stay initials
- **WHEN** a user who has an avatar appears in a room message list
- **THEN** room faces follow the room-messages avatar-photo requirement instead of staying initials-only
