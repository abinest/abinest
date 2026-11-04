# Spec Delta

## ADDED Requirements

### Requirement: Admin user screens show public status
The admin users list MUST show the compact shared presence indicator for each row. The admin user detail screen MUST show the compact indicator and the localized public-status text for that user. Those screens MUST watch the user ids currently listed or opened. Admin HTTP payloads MUST NOT include stored `availability` or public status. An admin MUST NOT see `INVISIBLE` as a distinct value for another user; an invisible user MUST appear as `OFFLINE`.

#### Scenario: List row shows offline for an invisible user
- **WHEN** an admin views the users list and a listed user is connected with stored availability `INVISIBLE`
- **THEN** that row's indicator is the localized Offline status

#### Scenario: Detail names the public status
- **WHEN** an admin opens a connected user whose stored availability is `AWAY`
- **THEN** the detail screen shows the compact Away indicator and the localized Away text

#### Scenario: Admin payload omits preference
- **WHEN** an admin receives a user list or a single user JSON body
- **THEN** that body does not include `availability` or a public status field
