# Spec Delta

## MODIFIED Requirements

### Requirement: Password history rejects recently used passwords
The system MUST keep one `PasswordHistory` row for every password a user chooses through registration, `POST /auth/change-password` or a password reset, including the current one, and MUST keep only the 24 newest rows per user. A new password MUST be rejected with the `history` rule when it matches the hash of any of the user's `historyCount` newest rows. With `historyCount` `0` the check MUST be skipped. History MUST be recorded whatever the value of `historyCount`. The bootstrap admin password and passwords set before this change MUST NOT have history rows.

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
