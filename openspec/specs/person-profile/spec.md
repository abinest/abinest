# person-profile Specification

## Purpose

Giriş yapmış kullanıcının, sohbet ve dizin kimliklerinden ortak bir salt okunur kişi önizlemesi ve diyalog açmasını tanımlar. Kendi profil düzenleme sayfası ve admin kullanıcı yönetimi bu yeteneğin parçası değildir.

## Requirements

### Requirement: Panel opens one readonly preview and one readonly dialog
The authenticated panel MUST provide one shared readonly person preview and one shared readonly person dialog. The preview MUST be an overlay anchored to the hotspot that opened it. The dialog MUST be a centered overlay. Opening either surface MUST NOT change the route and MUST NOT navigate to `/profile` or `/users/:id`. The surfaces MUST be filled from identity fields already on the hotspot payload: user id, email, name, and `avatarUpdatedAt`. The panel MUST NOT call the admin user-detail read to populate them. The panel MUST NOT add a person URL. At most one preview and at most one dialog MUST be open. Opening a dialog MUST close the preview.

#### Scenario: Dialog does not change the route
- **WHEN** a signed-in user activates a person hotspot on `/rooms/:roomId`
- **THEN** the readonly dialog opens and the location stays `/rooms/:roomId`

#### Scenario: Admin detail is not used
- **WHEN** a signed-in non-admin activates a person hotspot
- **THEN** the preview and dialog render from the hotspot payload and the panel does not request `GET /users/:id`

### Requirement: Preview shows compact public identity
While the preview is open it MUST show that person's avatar photo or initials fallback, the display name (name when non-blank, otherwise email), and the compact shared public-status indicator. It MUST NOT show email as a second line. It MUST NOT show a Message control or an Edit profile control. The panel MUST watch that user id while the preview is open and MUST drop it when the preview closes, unless another visible surface still shows that id.

#### Scenario: Preview names the person and status
- **WHEN** the caller hovers a hotspot for a user whose name is Ada and whose public status is `BUSY`
- **THEN** the preview shows Ada's face, the name Ada, and the compact Busy indicator, and does not show Ada's email

#### Scenario: Nameless preview uses email
- **WHEN** the caller hovers a hotspot for a user whose name is blank
- **THEN** the preview shows that user's email as the display name

### Requirement: Dialog shows public identity and one action
While the dialog is open it MUST show a larger avatar photo or initials fallback, the display name, the email, the compact shared public-status indicator, and the localized public-status text. When the person is the signed-in caller, the dialog MUST offer an Edit profile control that navigates to `/profile` and closes the dialog, and MUST NOT offer Message. When the person is another user and the current room is not that user's private room, the dialog MUST offer a Message control that calls the existing private-room open operation for that user id, navigates to the returned room, and closes the dialog. When the current room is already that user's private room, the dialog MUST NOT offer Message. The Message control MUST stay busy until that write settles. On failure the dialog MUST stay open and MUST show the active-locale error code in the dialog flow. On success the panel MUST show a short-lived acknowledgement that names the action. All user-facing strings MUST go through i18n.

#### Scenario: Other user offers Message
- **WHEN** the caller opens the dialog for another user while not in that user's private room and activates Message
- **THEN** the panel opens or reuses that private room, navigates to it, closes the dialog, and shows a success acknowledgement

#### Scenario: Already in the private room hides Message
- **WHEN** the caller opens the dialog for the other participant of the private room they are already viewing
- **THEN** the dialog has no Message control

#### Scenario: Self offers Edit profile
- **WHEN** the caller opens the dialog for their own user and activates Edit profile
- **THEN** the panel navigates to `/profile` and closes the dialog

#### Scenario: Failed Message stays in the dialog
- **WHEN** the private-room open write fails
- **THEN** the dialog stays open, the Message control is no longer busy, and the dialog shows the active-locale error code

### Requirement: Hover opens preview and activation opens the dialog
On a pointer that can hover, hovering a person hotspot MUST open the preview. Activating a person hotspot with click, Enter, or Space MUST open the dialog for that person and MUST close the preview. Activating the preview card MUST open the dialog and MUST close the preview. A coarse pointer that cannot hover MUST NOT open the preview; the first activation MUST open the dialog. Dismissing the dialog MUST close it and MUST NOT change the route. Leaving the hotspot MUST close the preview when the dialog is not open. Each hotspot MUST be an accessible control whose accessible name is that person's display name.

#### Scenario: Hover then click
- **WHEN** a signed-in user on a hover pointer hovers a hotspot and then activates it
- **THEN** the preview appears on hover, and activation closes the preview and opens the dialog

#### Scenario: Preview card opens the dialog
- **WHEN** the preview is open and the user activates the preview card
- **THEN** the dialog opens and the preview closes

#### Scenario: Touch skips preview
- **WHEN** a signed-in user on a coarse pointer activates a hotspot
- **THEN** the dialog opens and no preview overlay is shown

#### Scenario: Dismiss keeps the room
- **WHEN** the dialog is open on a room route and the user dismisses it
- **THEN** the dialog closes and the location is unchanged
