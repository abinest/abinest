## ADDED Requirements

### Requirement: Registration applies the password policy
`POST /auth/register` MUST check `password` against the resolved `passwordPolicy` complexity rules after the registration mode, the join token, the email domain and the email-in-use check, and MUST answer a failure with `422` and `PASSWORD_POLICY_VIOLATION`. A visitor rejected by an earlier check MUST NOT learn anything about the password rules. A successful registration MUST set `passwordChangedAt` to now and MUST record the password in `PasswordHistory`. A rejected request MUST NOT create a user or a session. The history rule does not apply, because a new account has no history.

#### Scenario: Weak password
- **WHEN** `requireUppercase` is on and a visitor registers with `"password1"`
- **THEN** the system responds with `422` and `PASSWORD_POLICY_VIOLATION` listing `uppercase` and no user is created

#### Scenario: Closed registration first
- **WHEN** `access.registration` is `closed` and a visitor registers with a password that breaks a rule
- **THEN** the system responds with `403` and `REGISTRATION_CLOSED`

#### Scenario: First history entry
- **WHEN** a visitor registers with an acceptable password
- **THEN** the account is created with `passwordChangedAt` set to now and one `PasswordHistory` row

### Requirement: The registration form shows the password rules
The registration form MUST show the enabled complexity rules from the public settings with live met and not met marks.

#### Scenario: Rules listed
- **WHEN** `minLength` is `12` and `requireDigit` is on and a visitor opens the registration form
- **THEN** the form lists both rules and marks them not met until the password satisfies them
