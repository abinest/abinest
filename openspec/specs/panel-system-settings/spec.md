# panel-system-settings Specification

## Purpose

Gives admins one panel page where they review and change instance-wide settings, test email delivery, and see the infrastructure configuration that stays in the environment.

## Requirements


### Requirement: Settings page is admin-only
The panel MUST serve the settings page at `/settings` only to `ADMIN` users. A non-admin who opens `/settings` MUST be redirected to the dashboard. The account menu MUST show a Settings entry next to Users and Plugins for admins only.

#### Scenario: Admin navigation
- **WHEN** an admin opens the account menu
- **THEN** a Settings entry is listed with Users and Plugins and opens `/settings`

#### Scenario: Non-admin direct link
- **WHEN** a `USER` opens `/settings`
- **THEN** the panel shows the dashboard and the menu has no Settings entry

### Requirement: Page is organized in tabs
The page MUST show the tabs General, Email, Notifications, Plugins, and About. General MUST hold the `general`, `auth`, `updates`, `calls`, and `diagnostics` groups; Email `mail`; Notifications `notifications`; Plugins `plugins`. Each group MUST be introduced by a section title and a short explanation. The selected tab MUST be reflected in the URL so that a reload keeps it.

#### Scenario: Reload keeps tab
- **WHEN** an admin selects the Email tab and reloads the page
- **THEN** the Email tab is selected

### Requirement: Each group saves only its changed fields
Each settings group MUST have one Save action, disabled until a field of that group changes. Save MUST send one patch with only the changed fields, and MUST block values that the contract schema rejects, showing the locale message before sending. After a successful save, the group MUST show the values the API returned. A failed save MUST show the translated error code and keep the admin's input.

#### Scenario: Unchanged tab
- **WHEN** an admin opens the General tab without editing
- **THEN** every Save is disabled

#### Scenario: Groups save apart
- **WHEN** an admin edits the application name and then turns the update check off and saves it
- **THEN** only the `updates` group is sent and the application name edit stays unsaved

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
The Email tab MUST offer a Send test email action that is enabled only when the stored `mail.enabled` is `true` and the mail group has no unsaved changes. It MUST report success with the recipient address and failure with the translated error code.

#### Scenario: Unsaved changes
- **WHEN** an admin edits the SMTP host without saving
- **THEN** Send test email is disabled

#### Scenario: Test succeeds
- **WHEN** an admin sends a test email and the API answers `204`
- **THEN** the panel confirms that a message was sent to the admin's address

### Requirement: Dependent controls explain why they are off
The Notifications tab MUST hold the notification email toggle. It MUST be disabled while the stored `mail.enabled` is `false`, and it MUST say that mail has to be enabled first. In-app notifications MUST be described as always on and MUST NOT have a control.

#### Scenario: Mail off
- **WHEN** the stored `mail.enabled` is `false`
- **THEN** the notification email toggle is disabled and says mail has to be enabled first

#### Scenario: Mail on
- **WHEN** the stored `mail.enabled` is `true`
- **THEN** the notification email toggle can be changed

### Requirement: About tab is read-only
The About tab MUST show the core version, the update status when known, `NODE_ENV`, the storage driver (local filesystem or S3-compatible bucket), whether realtime Redis is enabled, and the notification delivery backend (queue with retries when Redis is configured, in-process otherwise). It MUST NOT offer controls that change them.

#### Scenario: Storage enabled
- **WHEN** `runtime.storageDriver` is `s3`
- **THEN** About shows the S3-compatible bucket as the storage driver and has no control to change it

#### Scenario: Filesystem driver shown
- **WHEN** `runtime.storageDriver` is `fs`
- **THEN** About shows the local filesystem as the storage driver

#### Scenario: Backend without Redis
- **WHEN** `runtime.notificationBackend` is `in-process`
- **THEN** About says notifications are delivered in the API process and shows no retry information

### Requirement: The calls switch explains when calls cannot be enabled
The General tab MUST have a voice calls switch for `calls.enabled`. When `runtime.callsConfigured` is `false`, the switch MUST be disabled, MUST appear off whatever is stored, and MUST say that the LiveKit variables have to be set on the server. When it is `true`, the section MUST say that turning calls off blocks new calls only.

#### Scenario: LiveKit missing
- **WHEN** `runtime.callsConfigured` is `false` and the stored `calls.enabled` is `true`
- **THEN** the switch is disabled and off, explains that LiveKit has to be configured, and Save stays disabled

#### Scenario: LiveKit configured
- **WHEN** `runtime.callsConfigured` is `true`
- **THEN** the switch shows the stored value and can be changed

### Requirement: The log level can follow the server default
The General tab MUST have a log level selector in a diagnostics section. It MUST offer a server default option, which stands for `null`, and the levels `fatal`, `error`, `warn`, `info`, `debug` and `trace`. It MUST NOT offer `silent`. The server default option MUST explain that `LOG_LEVEL` then applies.

#### Scenario: No stored level
- **WHEN** `diagnostics.logLevel` is `null`
- **THEN** the selector shows the server default

#### Scenario: Back to the default
- **WHEN** the stored level is `debug` and an admin selects the server default and saves
- **THEN** the panel sends `{ "logLevel": null }`
