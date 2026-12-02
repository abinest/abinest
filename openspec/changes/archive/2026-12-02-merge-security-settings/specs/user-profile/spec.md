# Spec Delta

## MODIFIED Requirements

### Requirement: Caller changes own password
A signed-in caller MUST be able to change their password by sending `currentPassword` and `newPassword`. The request body MUST NOT include a `refreshToken` field. `newPassword` MUST be 8 to 128 characters and MUST satisfy the password complexity and history rules of the resolved `security` group. The system MUST identify the current session from the `sid` cookie. The system MUST verify `currentPassword` with the stored hash before checking the policy and before updating. On success the system MUST store a new argon2 hash for `newPassword`, MUST set `passwordChangedAt` to now, MUST record the new hash in `PasswordHistory`, MUST revoke every other active session for that user, MUST leave the current session active, and MUST respond with `204`. A wrong `currentPassword` MUST be rejected with `401` and `AUTH_INVALID_CREDENTIALS` and MUST NOT change the hash or revoke sessions. A `newPassword` that breaks the policy MUST be rejected with `422` and `PASSWORD_POLICY_VIOLATION` and MUST NOT change the hash or revoke sessions. A missing, invalid, or foreign session cookie MUST be rejected with `401` and MUST NOT change the hash. A request without a valid access session MUST be rejected with `401`. The update MUST NOT change email, name, or role. The endpoint MUST stay available to a user whose password is expired.

#### Scenario: Password change succeeds
- **WHEN** a signed-in caller sends the correct current password, a valid new password, and a valid `sid` cookie
- **THEN** the response is `204`, the new password works for login, other sessions for that user are revoked, and the current session remains active

#### Scenario: Wrong current password
- **WHEN** a signed-in caller sends an incorrect current password
- **THEN** the system responds with `401` and `AUTH_INVALID_CREDENTIALS` and the password hash is unchanged

#### Scenario: Invalid session on change
- **WHEN** a signed-in caller sends a valid password pair but the `sid` cookie is missing or is not an active session for that user
- **THEN** the system responds with `401` and the password hash is unchanged

#### Scenario: New password breaks the policy
- **WHEN** a signed-in caller sends the correct current password and a new password that fails a rule
- **THEN** the system responds with `422` and `PASSWORD_POLICY_VIOLATION`, the hash is unchanged and other sessions stay active
