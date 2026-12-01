# Spec Delta

## MODIFIED Requirements

### Requirement: Public settings need no session
`GET /system/public` MUST be readable without a session and MUST return `200` with exactly `{ "appName": string, "callsEnabled": boolean, "uploadLimits": { "maxByteSize": number, "allowedExtensions": string[] | null, "maxAttachments": number | null } }`: the resolved `general.appName`, whether calls are enabled, and the resolved `files` settings. It MUST NOT return any other setting, secret, runtime or LiveKit value to any caller. A successful write of `general`, `calls` or `files` MUST be reflected without a restart.

#### Scenario: Signed-out visitor
- **WHEN** a caller without a session requests `GET /system/public` on a fresh install without LiveKit
- **THEN** the response is `200` with `{ "appName": "abinest", "callsEnabled": false, "uploadLimits": { "maxByteSize": 10485760, "allowedExtensions": null, "maxAttachments": null } }`

#### Scenario: Admin gets the same body
- **WHEN** an admin with mail and registry secrets stored requests `GET /system/public`
- **THEN** the body contains only `appName`, `callsEnabled` and `uploadLimits`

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
