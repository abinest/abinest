# Spec Delta

## MODIFIED Requirements

### Requirement: The row text uses the active locale when the join names are present
A `project.member_joined` row whose `data` includes non-empty `projectName` and `joinedUserEmail` MUST show one active-locale sentence that includes both values. A `call.missed` row whose `data` includes non-empty `callerEmail` MUST show one active-locale missed-call sentence that uses `callerName` when it is non-empty and `callerEmail` otherwise. When that row's `data` also has `roomKind` `GROUP` and a non-empty `roomName`, the sentence MUST also name that group. A row of either type missing those values, and a row of any other type, MUST show the stored `title`. The dropdown row MUST NOT show the stored `body`.

#### Scenario: Join sentence follows the locale
- **WHEN** the active locale is Turkish and a `project.member_joined` row has `projectName` and `joinedUserEmail`
- **THEN** the row shows a Turkish sentence that includes that project name and that email

#### Scenario: Missing names fall back to the stored title
- **WHEN** a `project.member_joined` row has no `projectName`
- **THEN** the row shows the stored `title`

#### Scenario: Missed call sentence follows the locale
- **WHEN** the active locale is Turkish and a `call.missed` row has `callerName` `Ada` and `callerEmail`
- **THEN** the row shows a Turkish missed-call sentence that includes `Ada`

#### Scenario: Missed call without a name uses the email
- **WHEN** a `call.missed` row has a null `callerName` and a non-empty `callerEmail`
- **THEN** the row's sentence uses the email

#### Scenario: Missed group call names the group
- **WHEN** a `call.missed` row has `callerName` `Ada`, `roomKind` `GROUP` and `roomName` `Project Team`
- **THEN** the row shows the active-locale sentence that Ada called in Project Team

#### Scenario: Notification stored before group calls
- **WHEN** a `call.missed` row has `callerName` `Ada` and no `roomKind`
- **THEN** the row shows the private missed-call sentence that includes `Ada`
