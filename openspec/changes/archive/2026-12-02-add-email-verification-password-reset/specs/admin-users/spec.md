# Spec Delta

## ADDED Requirements

### Requirement: Admin marks a user as verified
`POST /users/:id/verify-email` MUST be available only to `ADMIN` callers, MUST set the target's `emailVerified` to `true`, and MUST answer `200` with the updated public user. Calling it for a user who is already verified MUST succeed without change. A missing id and a `BOT` id MUST produce `404` and `USER_NOT_FOUND`. No endpoint MUST exist that sets `emailVerified` to `false`, and the update endpoint MUST NOT accept `emailVerified`.

#### Scenario: Pending user released
- **WHEN** an admin marks a pending user as verified
- **THEN** the response is `200`, `emailVerified` is `true` and that user's next request is no longer rejected with `EMAIL_NOT_VERIFIED`

#### Scenario: Already verified
- **WHEN** an admin marks a verified user as verified
- **THEN** the response is `200` and nothing changes

#### Scenario: Unknown user
- **WHEN** an admin marks a user id that does not exist
- **THEN** the system responds with `404` and `USER_NOT_FOUND`

#### Scenario: Non-admin
- **WHEN** a signed-in `USER` calls the endpoint
- **THEN** the system responds with `403` and `AUTH_INSUFFICIENT_ROLE` and the user is unchanged

#### Scenario: No way back
- **WHEN** an admin sends `emailVerified` `false` in a user update
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the user is unchanged

### Requirement: The user detail screen offers Mark as verified
The admin user detail screen MUST show a Mark as verified action only for a user whose `emailVerified` is `false`. After success the screen MUST show the user as verified. The screen MUST NOT offer an action that marks a user as unverified.

#### Scenario: Unverified user
- **WHEN** an admin opens a user with `emailVerified` `false`
- **THEN** the screen shows Mark as verified

#### Scenario: Verified user
- **WHEN** an admin opens a user with `emailVerified` `true`
- **THEN** the screen shows no verification action
