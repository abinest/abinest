# Spec Delta

## MODIFIED Requirements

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
