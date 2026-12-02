# Spec Delta

## MODIFIED Requirements

### Requirement: Registration applies the password policy
`POST /auth/register` MUST check `password` against the password complexity rules of the resolved `security` group after the registration mode, the join token, the email domain and the email-in-use check, and MUST answer a failure with `422` and `PASSWORD_POLICY_VIOLATION`. A visitor rejected by an earlier check MUST NOT learn anything about the password rules. A successful registration MUST set `passwordChangedAt` to now and MUST record the password in `PasswordHistory`. A rejected request MUST NOT create a user or a session. The history rule does not apply, because a new account has no history.

#### Scenario: Weak password
- **WHEN** `passwordRequireUppercase` is on and a visitor registers with `"password1"`
- **THEN** the system responds with `422` and `PASSWORD_POLICY_VIOLATION` listing `uppercase` and no user is created

#### Scenario: Closed registration first
- **WHEN** `access.registration` is `closed` and a visitor registers with a password that breaks a rule
- **THEN** the system responds with `403` and `REGISTRATION_CLOSED`

#### Scenario: First history entry
- **WHEN** a visitor registers with an acceptable password
- **THEN** the account is created with `passwordChangedAt` set to now and one `PasswordHistory` row

### Requirement: A new user is verified unless verification is required
When verification is not required, `POST /auth/register` MUST create the user with `emailVerified` `true` and MUST NOT send an email. When verification is required, it MUST create the user with `emailVerified` `false`, issue a session, and send an `EMAIL_VERIFICATION` code to the address, and the response MUST report `emailVerificationPending` `true`. A failure to send the code MUST NOT fail the registration: the user and the session stay, and the user can request a new code.

#### Scenario: Verification not required
- **WHEN** `security.emailVerificationRequired` is `false` and a visitor registers
- **THEN** the user is created with `emailVerified` `true` and no email is sent

#### Scenario: Verification required
- **WHEN** verification is required and a visitor registers
- **THEN** the user is created with `emailVerified` `false`, a session is issued and the address receives a 6-digit code

#### Scenario: Mail disabled
- **WHEN** `security.emailVerificationRequired` is `true`, `mail.enabled` is `false` and a visitor registers
- **THEN** the user is created with `emailVerified` `true`

#### Scenario: SMTP refuses
- **WHEN** verification is required and the SMTP server rejects the code email
- **THEN** the registration succeeds and the user is pending
