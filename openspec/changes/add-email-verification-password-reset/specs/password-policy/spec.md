# Spec Delta

## MODIFIED Requirements

### Requirement: Password history rejects recently used passwords
The system MUST keep one `PasswordHistory` row for every password a user chooses through registration, `POST /auth/password/change` or a password reset, including the current one, and MUST keep only the 24 newest rows per user. A new password MUST be rejected with the `history` rule when it matches the hash of any of the user's `historyCount` newest rows. With `historyCount` `0` the check MUST be skipped. History MUST be recorded whatever the value of `historyCount`. The bootstrap admin password and passwords set before this change MUST NOT have history rows.

#### Scenario: Reuse of the current password
- **WHEN** `historyCount` is `5` and a user who registered after the upgrade changes their password to their current password
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION` listing `history`

#### Scenario: Reuse of an older password
- **WHEN** `historyCount` is `3` and a user tries a password they used two changes ago
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION` listing `history`

#### Scenario: Older than the window
- **WHEN** `historyCount` is `2` and a user tries a password they used four changes ago
- **THEN** the password is accepted

#### Scenario: History off
- **WHEN** `historyCount` is `0` and a user changes their password to their current password
- **THEN** the change succeeds

#### Scenario: History recorded while off
- **WHEN** `historyCount` is `0`, a user changes their password twice, and an admin then sets `historyCount` to `5`
- **THEN** the user cannot choose either of those passwords again

#### Scenario: Pruning
- **WHEN** a user changes their password for the 30th time
- **THEN** exactly 24 `PasswordHistory` rows exist for that user

#### Scenario: Reset recorded
- **WHEN** a user completes a password reset
- **THEN** one `PasswordHistory` row with the new hash exists and the user cannot choose that password again within the window


### Requirement: Complexity rules apply to newly chosen passwords only
The complexity rules MUST apply to registration and to `POST /auth/password/change`. They MUST NOT apply to sign-in, MUST NOT invalidate an existing password, and MUST NOT apply to the admin created from `ADMIN_EMAIL` and `ADMIN_PASSWORD`, which keeps only the fixed 8 to 128 limit. Stricter rules MUST NOT force a change on a user who keeps their current password.

#### Scenario: Stricter rules do not lock users out
- **WHEN** an admin turns on `requireSymbol` and a user whose password has no symbol signs in
- **THEN** sign-in succeeds and the user is not asked to change the password

#### Scenario: Bootstrap admin
- **WHEN** `minLength` is `20` and the instance seeds the first admin from `ADMIN_PASSWORD` with 12 characters
- **THEN** the admin is created

### Requirement: An expired password limits the API to a password change
While a user's password is expired, every authenticated HTTP request except `GET /auth/me` and `POST /auth/password/change` MUST be rejected with `403` and `AUTH_PASSWORD_EXPIRED`, and the handler MUST NOT run. `GET /auth/csrf` and `POST /auth/logout` do not need a session and MUST keep working. An endpoint MUST be blocked unless it is explicitly marked as allowed during an expired password. A rejected request MUST NOT clear the `sid` cookie.

#### Scenario: Request blocked
- **WHEN** a user with an expired password requests `GET /workspaces`
- **THEN** the response is `403` with `AUTH_PASSWORD_EXPIRED`

#### Scenario: Reading the current user
- **WHEN** a user with an expired password requests `GET /auth/me`
- **THEN** the response is `200` with the user and a `passwordExpiresAt` in the past

#### Scenario: Changing the password
- **WHEN** a user with an expired password sends a valid `POST /auth/password/change`
- **THEN** the response is `204` and the next request to `GET /workspaces` succeeds

#### Scenario: Profile write blocked
- **WHEN** a user with an expired password sends `PATCH /auth/me`
- **THEN** the response is `403` with `AUTH_PASSWORD_EXPIRED` and the name is unchanged

#### Scenario: Sign out
- **WHEN** a user with an expired password posts logout
- **THEN** the response is `204` and the session is revoked

### Requirement: A password change resets expiry
A successful `POST /auth/password/change` MUST set `passwordChangedAt` to now, MUST still require `currentPassword`, MUST revoke every other session of the user and MUST keep the current session, as for any password change.

#### Scenario: Expired user changes password
- **WHEN** a user with an expired password changes it with the correct current password and an acceptable new password
- **THEN** `passwordExpiresAt` moves to now plus `expiryDays`, other sessions are revoked and the current session stays active
