# Spec Delta

## Purpose

Gives admins one panel page where they review and change instance-wide settings, test email delivery, and see the infrastructure configuration that stays in the environment.

## ADDED Requirements

### Requirement: Settings page is admin-only
The panel MUST serve the settings page at `/settings` only to `ADMIN` users. A non-admin who opens `/settings` MUST be redirected to the dashboard. The account menu MUST show a Settings entry next to Users and Plugins for admins only.

#### Scenario: Admin navigation
- **WHEN** an admin opens the account menu
- **THEN** a Settings entry is listed with Users and Plugins and opens `/settings`

#### Scenario: Non-admin direct link
- **WHEN** a `USER` opens `/settings`
- **THEN** the panel shows the dashboard and the menu has no Settings entry

### Requirement: Page is organized in tabs
The page MUST show the tabs General, Authentication, Email, Plugins, Updates, and About. General MUST hold `general.appName` and `storage.presignExpiresSeconds`. Authentication MUST hold the `auth` group. Email MUST hold the `mail` group and `notifications.emailEnabled`. Plugins MUST hold the `plugins` group. Updates MUST hold `updates.checkEnabled`. The selected tab MUST be reflected in the URL so that a reload keeps it.

#### Scenario: Reload keeps tab
- **WHEN** an admin selects the Email tab and reloads the page
- **THEN** the Email tab is selected

### Requirement: Each tab saves only its changed fields
Each editable tab MUST have a Save action that is disabled until a field changes. Save MUST send one patch per changed group with only the changed fields, and MUST block values that the contract schema rejects, showing the locale message before sending. After a successful save, the tab MUST show the values the API returned. A failed save MUST show the translated error code and keep the admin's input.

#### Scenario: Unchanged tab
- **WHEN** an admin opens the Authentication tab without editing
- **THEN** Save is disabled

#### Scenario: Server rejection keeps input
- **WHEN** a save fails with `VALIDATION_FAILED`
- **THEN** the translated error is shown and the edited values stay in the form

### Requirement: Secret fields never show their value
Secret inputs MUST show their state (not set, set, or needs to be entered again) and MUST NOT be prefilled. Leaving a secret input empty MUST keep the stored value. A separate Remove action MUST clear it. When `secretsWritable` is `false`, the secret inputs MUST be disabled and MUST explain that `SETTINGS_ENCRYPTION_KEY` has to be set on the server.

#### Scenario: Stored password
- **WHEN** an admin opens the Email tab and a password is stored
- **THEN** the password input is empty and marked as set

#### Scenario: Unreadable password
- **WHEN** the API reports `password.state` `unreadable`
- **THEN** the input asks the admin to enter the password again

#### Scenario: Key not configured
- **WHEN** `secretsWritable` is `false`
- **THEN** the password and registry token inputs are disabled with the encryption key hint

### Requirement: Email tab can send a test message
The Email tab MUST offer a Send test email action that is enabled only when the stored `mail.enabled` is `true` and the tab has no unsaved changes. It MUST report success with the recipient address and failure with the translated error code.

#### Scenario: Unsaved changes
- **WHEN** an admin edits the SMTP host without saving
- **THEN** Send test email is disabled

#### Scenario: Test succeeds
- **WHEN** an admin sends a test email and the API answers `204`
- **THEN** the panel confirms that a message was sent to the admin's address

### Requirement: Dependent controls explain why they are off
The notification email toggle MUST be disabled when `runtime.notificationsEnabled` is `false` or the stored `mail.enabled` is `false`, and it MUST show which of the two is missing.

#### Scenario: Notifications off in env
- **WHEN** `runtime.notificationsEnabled` is `false`
- **THEN** the notification email toggle is disabled and says notifications are turned off on the server

### Requirement: About tab is read-only
The About tab MUST show the core version, the update status when known, `NODE_ENV`, and whether storage, notifications, and realtime Redis are enabled. It MUST NOT offer controls that change them.

#### Scenario: Storage enabled
- **WHEN** `runtime.storageEnabled` is `true`
- **THEN** About shows storage as enabled and has no control to change it
