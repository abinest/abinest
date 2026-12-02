# Spec Delta

## MODIFIED Requirements

### Requirement: A reset applies the password policy
The new password MUST be checked against the password complexity and history rules of the resolved `security` group after the code is accepted as correct, and a failure MUST be answered with `422` and `PASSWORD_POLICY_VIOLATION` listing the failed rules. A rejected password MUST NOT consume the code, but the attempt MUST count towards the 5. A successful reset MUST record the password in `PasswordHistory` and MUST set `passwordChangedAt` to now, which ends an expired password.

#### Scenario: Weak password
- **WHEN** a visitor confirms a correct code with a password that breaks a complexity rule
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION`, the password is unchanged and the code still works

#### Scenario: Reused password
- **WHEN** `passwordHistoryCount` is `5` and a visitor resets to their current password
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION` listing `history`

#### Scenario: Expired password
- **WHEN** a user whose password expired completes a reset
- **THEN** `passwordExpiresAt` moves to now plus `passwordExpiryDays`
