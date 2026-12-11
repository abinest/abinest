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
The page MUST show the tabs General, Access, Security, Email, Notifications, Files, Plugins, and About. General MUST hold the `general`, `updates`, `calls`, and `diagnostics` groups; Access `access`; Security `security`; Email `mail`; Notifications `notifications`; Files `files`; Plugins `plugins`. Each group MUST be introduced by a section title and a short explanation. The selected tab MUST be reflected in the URL so that a reload keeps it; the Security tab is `?tab=security`.

#### Scenario: Reload keeps tab
- **WHEN** an admin selects the Email tab and reloads the page
- **THEN** the Email tab is selected

#### Scenario: Access tab
- **WHEN** an admin selects the Access tab
- **THEN** the tab shows the `access` group with one Save action

#### Scenario: Passwords tab
- **WHEN** an admin selects the Security tab
- **THEN** the URL has `?tab=security` and the tab shows the session lifetime, email verification, password policy and sign-in protection sections, in that order

#### Scenario: Sections save their own fields
- **WHEN** an admin changes one field in the session section and one in the password policy section and saves
- **THEN** each section sends a patch to `security` with only its own changed field and both changes are stored

#### Scenario: Session settings left the General tab
- **WHEN** an admin selects the General tab
- **THEN** it shows no session lifetime or email verification control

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
Secret inputs MUST show their state (not set, set, or needs to be entered again) and MUST NOT be prefilled. Leaving a secret input empty MUST keep the stored value. A separate Remove action MUST clear it. Secret inputs MUST always accept a new value; they MUST NOT have a disabled state for a missing encryption key.

#### Scenario: Stored password
- **WHEN** an admin opens the Email tab and a password is stored
- **THEN** the password input is empty and marked as set

#### Scenario: Unreadable password
- **WHEN** the API reports `password.state` `unreadable`
- **THEN** the input asks the admin to enter the password again

#### Scenario: Key not configured
- **WHEN** an admin opens the Email or Plugins tab on an instance that sets only the required environment variables
- **THEN** the password and registry token inputs accept a new value and show no encryption key hint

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
The About tab MUST show the core version, the update status when known, the server mode, where files are stored (on this server or in a separate storage service), whether live updates work across several servers, and how notifications are delivered (queued and retried when Redis is configured, sent directly otherwise). It MUST NOT offer controls that change them.

#### Scenario: Storage enabled
- **WHEN** `runtime.storageDriver` is `s3`
- **THEN** About shows a separate storage service as the file storage and has no control to change it

#### Scenario: Filesystem driver shown
- **WHEN** `runtime.storageDriver` is `fs`
- **THEN** About shows that files are stored on this server

#### Scenario: Backend without Redis
- **WHEN** `runtime.notificationBackend` is `in-process`
- **THEN** About says the server sends notifications directly and shows no retry information

### Requirement: The calls switch explains when calls cannot be enabled
The General tab MUST have a voice calls switch for `calls.enabled`. When `runtime.callsConfigured` is `false`, the switch MUST be disabled, MUST appear off whatever is stored, and MUST say that voice calls have to be set up on the server by the person who manages it. When it is `true`, the section MUST say that turning calls off blocks new calls only.

#### Scenario: LiveKit missing
- **WHEN** `runtime.callsConfigured` is `false` and the stored `calls.enabled` is `true`
- **THEN** the switch is disabled and off, explains that voice calls are not set up on the server, and Save stays disabled

#### Scenario: LiveKit configured
- **WHEN** `runtime.callsConfigured` is `true`
- **THEN** the switch shows the stored value and can be changed

### Requirement: The log level can follow the server default
The General tab MUST have a log level selector in a diagnostics section. It MUST offer a default option, which stands for `null`, and one option for each of the levels `fatal`, `error`, `warn`, `info`, `debug` and `trace`, each with a translated plain-language name. It MUST NOT offer `silent`. The default option MUST explain that the level chosen on the server then applies.

#### Scenario: No stored level
- **WHEN** `diagnostics.logLevel` is `null`
- **THEN** the selector shows the server default

#### Scenario: Back to the default
- **WHEN** the stored level is `debug` and an admin selects the server default and saves
- **THEN** the panel sends `{ "logLevel": null }`

### Requirement: Settings text is written for the person using the page
Labels, help text, validation messages and option names MUST be translated plain language. They MUST NOT show environment variable names or internal component names. Where only the person who manages the server can act, the text MUST say so.

#### Scenario: Calls not set up
- **WHEN** an admin opens the General tab and voice calls are not set up on the server
- **THEN** the section says to ask the person who manages the server, and names no environment variable

### Requirement: The Files tab edits the upload limits
The Files tab MUST edit the maximum file size in units of 1048576 bytes, labelled MB as the composers show sizes, from 1 to 2047, the allowed file types and the maximum attachments per message. Both optional limits MUST offer an explicit unlimited choice that is selected while the stored value is `null`: all file types, and no attachment limit.

#### Scenario: Defaults shown
- **WHEN** an admin opens the Files tab on a fresh install
- **THEN** the size is 10, all file types and no attachment limit are selected, and Save is disabled

#### Scenario: Large size
- **WHEN** an admin opens the Files tab
- **THEN** the size field says that very large files can crash the server

#### Scenario: Size above the ceiling
- **WHEN** an admin enters a size of 2048
- **THEN** the panel cannot send that value and shows the maximum of 2047

#### Scenario: Back to all types
- **WHEN** a list is stored and an admin selects all file types and saves
- **THEN** the panel sends `{ "allowedExtensions": null }`

### Requirement: The admin writes the extension list
When the admin limits file types, the panel MUST let them add and remove extensions. It MUST lowercase each entry, strip a leading dot and ignore a duplicate. It MUST reject an entry the contract does not accept, and MUST block saving an empty list.

#### Scenario: Entry is normalized
- **WHEN** an admin adds `.HEIC`
- **THEN** the list shows `heic`

#### Scenario: Empty list
- **WHEN** an admin limits file types and adds no extension
- **THEN** Save is blocked and the panel says that at least one extension is needed

### Requirement: The Files tab states what the allowlist does not do
The file types section MUST say that the list is matched against file names and does not inspect content. While all file types are allowed, it MUST say that people can upload any file, including programs.

#### Scenario: All types allowed
- **WHEN** all file types are selected
- **THEN** the section shows that any file, including programs, can be uploaded

### Requirement: The Access tab edits the access settings
The Access tab MUST edit the registration mode (open, invitation only, closed), the allowed email domains, who can create projects (every user, admins only) and the longest join link duration. The domain list MUST offer an explicit all domains choice that is selected while the stored value is `null`. Each option MUST have a translated plain-language name.

#### Scenario: Defaults shown
- **WHEN** an admin opens the Access tab on a fresh install
- **THEN** open registration, all domains, every user and unlimited are selected, and Save is disabled

#### Scenario: Back to all domains
- **WHEN** a domain list is stored and an admin selects all domains and saves
- **THEN** the panel sends `{ "allowedEmailDomains": null }`

### Requirement: The admin writes the domain list
When the admin limits email domains, the panel MUST let them add and remove domains. It MUST trim and lowercase each entry, strip a leading `@` and ignore a duplicate. It MUST reject an entry the contract does not accept, and MUST block saving an empty list.

#### Scenario: Entry is normalized
- **WHEN** an admin adds ` @ACME.com`
- **THEN** the list shows `acme.com`

#### Scenario: Empty list
- **WHEN** an admin limits email domains and adds no domain
- **THEN** Save is blocked and the panel says that at least one domain is needed

### Requirement: The Access tab states what each setting does not do
The registration section MUST say that invitation only lets anyone with an active join link register, and that every project admin can create such links. It MUST say that closed still lets existing users join projects. The domain section MUST say that email addresses are not verified, so the list does not prove that a person owns the address. The join link section MUST say that the limit also ends older links.

#### Scenario: Invitation explained
- **WHEN** an admin selects invitation only
- **THEN** the section says that every project admin can create links that let new people register

#### Scenario: Domain limits explained
- **WHEN** an admin opens the Access tab
- **THEN** the domain section says that email addresses are not verified

### Requirement: The Security tab edits the password policy
The Security tab MUST edit the minimum length, the four required character classes, how many recent passwords a user cannot reuse, and the days until a password expires. The history control MUST offer an explicit off choice that is selected while the stored value is `0`. The expiry control MUST offer an explicit never expires choice that is selected while the stored value is `null`, and the panel MUST send `{ "passwordExpiryDays": null }` when it is chosen. Each option and label MUST have a translated plain-language name.

#### Scenario: Defaults shown
- **WHEN** an admin opens the Security tab on a fresh install
- **THEN** a minimum length of 8, no required classes, the last 5 passwords and 90 days are shown, and Save is disabled

#### Scenario: Never expires
- **WHEN** an admin selects never expires and saves
- **THEN** the panel sends `{ "passwordExpiryDays": null }`

#### Scenario: History off
- **WHEN** an admin selects history off and saves
- **THEN** the panel sends `{ "passwordHistoryCount": 0 }`

### Requirement: The Security tab states what each setting does
The complexity section MUST say that stricter rules apply only to passwords chosen from now on and do not force a change. The history section MUST say that history is recorded while the check is off, and that a password chosen before this feature existed is not compared until its owner changes it. The expiry section MUST say that users with an expired password can sign in but can only change their password, and that lowering the limit expires affected users at once.

#### Scenario: Expiry explained
- **WHEN** an admin opens the Security tab
- **THEN** the expiry section says that users with an expired password can only change their password until they do

#### Scenario: Complexity explained
- **WHEN** an admin opens the Security tab
- **THEN** the complexity section says that existing passwords stay valid

### Requirement: The Security tab edits email verification
The email verification section of the Security tab MUST offer a switch for `emailVerificationRequired`. The switch MUST be disabled while the stored `mail.enabled` is `false` and MUST say that mail has to be enabled first, unless it is already on. Each text MUST be translated in English and Turkish.

#### Scenario: Mail off
- **WHEN** the stored `mail.enabled` is `false` and `emailVerificationRequired` is `false`
- **THEN** the switch is disabled and says mail has to be enabled first

#### Scenario: Mail on
- **WHEN** the stored `mail.enabled` is `true`
- **THEN** the switch can be changed and saving sends `{ "emailVerificationRequired": true }`

#### Scenario: Stored on while mail is off
- **WHEN** `emailVerificationRequired` is `true` and the stored `mail.enabled` is `false`
- **THEN** the switch is on and the section says verification is not applied until mail is enabled

### Requirement: The Security tab states what email verification does
The section MUST say that, while the switch is on, new users must enter an emailed code before using the panel and that unverified existing users are asked for a code at their next request. It MUST say that turning it off or disabling mail lifts the restriction, and that users who never verified stay unverified.

#### Scenario: Effect explained
- **WHEN** an admin opens the Security tab
- **THEN** the section explains that existing unverified users are asked for a code when it is on

#### Scenario: Turning off explained
- **WHEN** an admin opens the Security tab
- **THEN** the section says that turning verification off lifts the restriction and leaves users unverified

### Requirement: The Security tab edits sign-in protection
The Security tab MUST edit the five sign-in protection fields of `security` in their own section, each with a translated plain-language label. The section MUST show a warning that very low values can lock out real users, including the administrator. It MUST say that the password change limit uses the same block duration as sign-in. Each text MUST be available in English and Turkish.

#### Scenario: Defaults shown
- **WHEN** an admin opens the Security tab on a fresh install
- **THEN** 5 failed sign-ins, 15 minutes, 50 per IP, 5 registrations and 5 password changes are shown, and Save is disabled

#### Scenario: Warning shown
- **WHEN** an admin opens the Security tab
- **THEN** the sign-in protection section shows the lockout warning

#### Scenario: Out of range
- **WHEN** an admin enters `1` failed sign-in and saves
- **THEN** the panel shows the validation message and sends nothing
