# public-settings Specification

## Purpose

Publishes the few instance settings that are safe to show to anyone, and defines how the panel uses the application name among them, including on screens a visitor sees before signing in.

## Requirements

### Requirement: Public settings need no session
`GET /system/public` MUST be readable without a session and MUST return `200` with exactly `{ "appName": string, "callsEnabled": boolean, "uploadLimits": { "maxByteSize": number, "allowedExtensions": string[] | null, "maxAttachments": number | null }, "access": { "registration": string, "projectCreation": string, "maxJoinLinkDuration": string }, "passwordPolicy": { "minLength": number, "requireUppercase": boolean, "requireLowercase": boolean, "requireDigit": boolean, "requireSymbol": boolean }, "passwordResetEnabled": boolean }`: the resolved `general.appName`, whether calls are enabled, the resolved `files` settings, those three resolved `access` fields, `passwordPolicy` built from the five complexity fields of the resolved `security` group, and whether password reset is available, which is the resolved `mail.enabled`. It MUST NOT return `access.allowedEmailDomains`, `security.passwordHistoryCount`, `security.passwordExpiryDays` or any other setting, secret, runtime or LiveKit value to any caller. A successful write of `general`, `calls`, `files`, `access`, `security` or `mail` MUST be reflected without a restart.

#### Scenario: Signed-out visitor
- **WHEN** a caller without a session requests `GET /system/public` on a fresh install without LiveKit
- **THEN** the response is `200` with `{ "appName": "abinest", "callsEnabled": false, "uploadLimits": { "maxByteSize": 10485760, "allowedExtensions": null, "maxAttachments": null }, "access": { "registration": "open", "projectCreation": "everyone", "maxJoinLinkDuration": "unlimited" }, "passwordPolicy": { "minLength": 8, "requireUppercase": false, "requireLowercase": false, "requireDigit": false, "requireSymbol": false }, "passwordResetEnabled": false }`

#### Scenario: Admin gets the same body
- **WHEN** an admin with mail and registry secrets stored requests `GET /system/public`
- **THEN** the body contains only `appName`, `callsEnabled`, `uploadLimits`, `access`, `passwordPolicy` and `passwordResetEnabled`

#### Scenario: Renamed instance
- **WHEN** an admin patches `general` with `appName` `"Acme Chat"`
- **THEN** the next `GET /system/public` returns that name

#### Scenario: Calls enabled
- **WHEN** LiveKit is configured and `calls.enabled` is `true`
- **THEN** `callsEnabled` is `true`

#### Scenario: Calls switched off
- **WHEN** LiveKit is configured and an admin turns `calls.enabled` off
- **THEN** the next read returns `callsEnabled` `false`

#### Scenario: Setting without LiveKit
- **WHEN** LiveKit is not configured and `calls.enabled` is `true`
- **THEN** `callsEnabled` is `false`

#### Scenario: Changed upload limits
- **WHEN** an admin patches `files` with `maxAttachments` `3`
- **THEN** the next `GET /system/public` returns `uploadLimits.maxAttachments` `3`

#### Scenario: Domain list stays private
- **WHEN** `access.allowedEmailDomains` is `["acme.com"]` and a caller requests `GET /system/public`
- **THEN** the body does not contain `acme.com` or `allowedEmailDomains`

#### Scenario: Changed registration mode
- **WHEN** an admin patches `access` with `registration` `invitation`
- **THEN** the next `GET /system/public` returns `access.registration` `invitation`

#### Scenario: History and expiry stay private
- **WHEN** a caller requests `GET /system/public`
- **THEN** the body contains neither `passwordHistoryCount` nor `passwordExpiryDays`

#### Scenario: Changed password rule
- **WHEN** an admin patches `security` with `passwordRequireSymbol` `true`
- **THEN** the next `GET /system/public` returns `passwordPolicy.requireSymbol` `true`

#### Scenario: Mail enabled
- **WHEN** an admin patches `mail` with `enabled` `true`
- **THEN** the next `GET /system/public` returns `passwordResetEnabled` `true`

#### Scenario: Mail credentials stay private
- **WHEN** a caller requests `GET /system/public`
- **THEN** the body contains no `mail` field other than `passwordResetEnabled`

### Requirement: The panel shows the configured application name
The sign-in, registration and project join pages and the directory masthead MUST show the configured application name, unchanged in every locale. Text that refers to the software itself, such as the update notice, update check and mail server descriptions, MUST keep saying "abinest".

#### Scenario: Signed-out pages
- **WHEN** the application name is `Acme Chat` and a signed-out visitor opens the sign-in or join page
- **THEN** the page header shows `Acme Chat`

#### Scenario: Directory masthead
- **WHEN** the application name is `Acme Chat` and a signed-in user opens the panel in Turkish
- **THEN** the directory masthead shows `Acme Chat`

#### Scenario: Software name stays
- **WHEN** the application name is `Acme Chat` and an admin sees the update notice
- **THEN** the notice still names "abinest"

### Requirement: The browser tab shows the application name
On every route, the document title MUST be the configured application name, with no other text.

#### Scenario: Tab title
- **WHEN** the application name is `Acme Chat` and the panel is open
- **THEN** the browser tab is titled `Acme Chat`

### Requirement: The panel keeps the shown name current
After an admin saves the application name, that panel MUST show the new name in its header and tab title without a reload. Any other open panel MUST read the name again when its window regains focus.

#### Scenario: Admin renames the instance
- **WHEN** an admin saves a new application name
- **THEN** the masthead and the tab title change without a reload

#### Scenario: Another open panel
- **WHEN** the name was changed elsewhere and a user returns to an open panel window
- **THEN** that panel shows the new name

### Requirement: The panel starts with the last known name
The panel MUST keep the last name it received in browser storage and show it while the next read is pending or has failed. Without a stored name it MUST show "abinest". Unavailable browser storage MUST NOT stop the panel from loading or from showing the name it receives.

#### Scenario: Repeat visit
- **WHEN** a browser that last received `Acme Chat` opens the panel and the name request is still pending
- **THEN** the panel shows `Acme Chat`

#### Scenario: First visit while the API is unreachable
- **WHEN** a browser with no stored name cannot read the name
- **THEN** the panel shows "abinest"

#### Scenario: Storage blocked
- **WHEN** reading and writing browser storage throws
- **THEN** the panel loads and shows the name returned by the API
