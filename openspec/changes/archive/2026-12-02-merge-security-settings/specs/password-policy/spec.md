# Spec Delta

## MODIFIED Requirements

### Requirement: The password policy has complexity rules
`security` MUST have `passwordMinLength` (integer 8 to 128, default `8`) and `passwordRequireUppercase`, `passwordRequireLowercase`, `passwordRequireDigit`, `passwordRequireSymbol` (booleans, default `false`). A password MUST satisfy every enabled rule to pass. Uppercase and lowercase MUST be tested with Unicode letter case, a digit is `0` to `9`, and a symbol is any character that is not a letter, a digit or whitespace. Every password MUST also stay within the fixed limit of 8 to 128 characters.

#### Scenario: Defaults
- **WHEN** no `security` row is stored and a visitor registers with `"password1"`
- **THEN** the password passes the complexity rules

#### Scenario: Required classes missing
- **WHEN** `passwordRequireUppercase` and `passwordRequireSymbol` are on and a caller chooses `"password1"`
- **THEN** the password fails the `uppercase` and `symbol` rules and passes the `lowercase` and `digit` rules

#### Scenario: Longer minimum
- **WHEN** `passwordMinLength` is `12` and a caller chooses an 11 character password
- **THEN** the password fails the `minLength` rule

### Requirement: Complexity rules apply to newly chosen passwords only
The complexity rules MUST apply to registration and to `POST /auth/password/change`. They MUST NOT apply to sign-in, MUST NOT invalidate an existing password, and MUST NOT apply to the admin created from `ADMIN_EMAIL` and `ADMIN_PASSWORD`, which keeps only the fixed 8 to 128 limit. Stricter rules MUST NOT force a change on a user who keeps their current password.

#### Scenario: Stricter rules do not lock users out
- **WHEN** an admin turns on `passwordRequireSymbol` and a user whose password has no symbol signs in
- **THEN** sign-in succeeds and the user is not asked to change the password

#### Scenario: Bootstrap admin
- **WHEN** `passwordMinLength` is `20` and the instance seeds the first admin from `ADMIN_PASSWORD` with 12 characters
- **THEN** the admin is created

### Requirement: A password that breaks the policy is rejected with its failed rules
Registration and password change MUST reject a password that fails a complexity rule or history with `422` and `PASSWORD_POLICY_VIOLATION`. The response MUST list every failed rule by id, from `minLength`, `uppercase`, `lowercase`, `digit`, `symbol` and `history`. A rejected request MUST NOT create a user, a session, a history row or change a stored hash. The API MUST decide from the stored policy, whatever the client checked.

#### Scenario: Several rules fail
- **WHEN** `passwordRequireDigit` and `passwordRequireSymbol` are on and a visitor registers with `"password"`
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION` listing `digit` and `symbol`, and no user exists

#### Scenario: Rejected change keeps the hash
- **WHEN** a signed-in caller sends the correct current password and a new password that fails a rule
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION`, the hash is unchanged and no session is revoked

#### Scenario: Wrong current password comes first
- **WHEN** a signed-in caller sends a wrong current password and a new password that fails a rule
- **THEN** the response is `401` and `AUTH_INVALID_CREDENTIALS`

### Requirement: Password history rejects recently used passwords
The system MUST keep one `PasswordHistory` row for every password a user chooses through registration, `POST /auth/password/change` or a password reset, including the current one, and MUST keep only the 24 newest rows per user. A new password MUST be rejected with the `history` rule when it matches the hash of any of the user's `passwordHistoryCount` newest rows. With `passwordHistoryCount` `0` the check MUST be skipped. History MUST be recorded whatever the value of `passwordHistoryCount`. The bootstrap admin password and passwords set before this change MUST NOT have history rows.

#### Scenario: Reuse of the current password
- **WHEN** `passwordHistoryCount` is `5` and a user who registered after the upgrade changes their password to their current password
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION` listing `history`

#### Scenario: Reuse of an older password
- **WHEN** `passwordHistoryCount` is `3` and a user tries a password they used two changes ago
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION` listing `history`

#### Scenario: Older than the window
- **WHEN** `passwordHistoryCount` is `2` and a user tries a password they used four changes ago
- **THEN** the password is accepted

#### Scenario: History off
- **WHEN** `passwordHistoryCount` is `0` and a user changes their password to their current password
- **THEN** the change succeeds

#### Scenario: History recorded while off
- **WHEN** `passwordHistoryCount` is `0`, a user changes their password twice, and an admin then sets `passwordHistoryCount` to `5`
- **THEN** the user cannot choose either of those passwords again

#### Scenario: Pruning
- **WHEN** a user changes their password for the 30th time
- **THEN** exactly 24 `PasswordHistory` rows exist for that user

#### Scenario: Reset recorded
- **WHEN** a user completes a password reset
- **THEN** one `PasswordHistory` row with the new hash exists and the user cannot choose that password again within the window

### Requirement: Passwords expire after the configured days
`security.passwordExpiryDays` MUST be an integer from 1 to 3650 or `null`, default `90`. A user's password MUST count as expired when `passwordExpiryDays` is not `null` and the current time is at or after `passwordChangedAt` plus `passwordExpiryDays` days. Expiry MUST be computed on each request from the stored values, MUST NOT be stored, and MUST apply to every role. A user MUST NOT be signed out when their password expires.

#### Scenario: Default
- **WHEN** no `security` row is stored
- **THEN** `passwordExpiryDays` resolves to `90`

#### Scenario: Expiry off
- **WHEN** an admin patches `security` with `passwordExpiryDays` `null`
- **THEN** no password counts as expired on the next request

#### Scenario: Shorter limit expires users at once
- **WHEN** a user changed their password 40 days ago and an admin sets `passwordExpiryDays` to `30`
- **THEN** the user's password counts as expired on the next request

#### Scenario: Out of range
- **WHEN** an admin patches `security` with `passwordExpiryDays` `0` or `3651`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and no row changes

### Requirement: An expired password limits real-time connections
The real-time handshake MUST refuse a user whose password is expired. The periodic session re-check MUST disconnect an open connection when the password has expired, so the connection ends within one re-check interval. A successful password change MUST let the user connect again.

#### Scenario: Handshake refused
- **WHEN** a user with an expired password opens a real-time connection
- **THEN** the connection is refused

#### Scenario: Open connection dropped
- **WHEN** a user's password expires while a real-time connection is open
- **THEN** the next periodic re-check disconnects it

#### Scenario: Limit removed
- **WHEN** an admin sets `passwordExpiryDays` to `null` and an expired user opens a real-time connection
- **THEN** the connection is accepted

### Requirement: A password change resets expiry
A successful `POST /auth/password/change` MUST set `passwordChangedAt` to now, MUST still require `currentPassword`, MUST revoke every other session of the user and MUST keep the current session, as for any password change.

#### Scenario: Expired user changes password
- **WHEN** a user with an expired password changes it with the correct current password and an acceptable new password
- **THEN** `passwordExpiresAt` moves to now plus `passwordExpiryDays`, other sessions are revoked and the current session stays active

### Requirement: The caller can read when their password expires
`GET /auth/me`, and the login and register responses, MUST include `passwordExpiresAt` for the caller: an ISO datetime, or `null` when `passwordExpiryDays` is `null`. Responses that describe other users MUST NOT include it.

#### Scenario: Value present
- **WHEN** `passwordExpiryDays` is `90` and a user changed their password 10 days ago
- **THEN** `GET /auth/me` returns `passwordExpiresAt` 80 days from now

#### Scenario: Expiry off
- **WHEN** `passwordExpiryDays` is `null`
- **THEN** `GET /auth/me` returns `passwordExpiresAt` `null`

#### Scenario: Other users
- **WHEN** a caller reads another user through the people or admin user endpoints
- **THEN** the payload has no `passwordExpiresAt`

### Requirement: Policy changes apply without a restart
A successful write of the password fields of the `security` group MUST apply to the next registration, password change and authenticated request without a restart.

#### Scenario: Stricter rule at runtime
- **WHEN** an admin patches `security` with `passwordRequireDigit` `true`
- **THEN** the next registration with a password without a digit is rejected
