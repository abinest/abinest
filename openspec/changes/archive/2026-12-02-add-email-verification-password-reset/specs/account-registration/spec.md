# Spec Delta

## ADDED Requirements

### Requirement: A new user is verified unless verification is required
When verification is not required, `POST /auth/register` MUST create the user with `emailVerified` `true` and MUST NOT send an email. When verification is required, it MUST create the user with `emailVerified` `false`, issue a session, and send an `EMAIL_VERIFICATION` code to the address, and the response MUST report `emailVerificationPending` `true`. A failure to send the code MUST NOT fail the registration: the user and the session stay, and the user can request a new code.

#### Scenario: Verification not required
- **WHEN** `auth.emailVerificationRequired` is `false` and a visitor registers
- **THEN** the user is created with `emailVerified` `true` and no email is sent

#### Scenario: Verification required
- **WHEN** verification is required and a visitor registers
- **THEN** the user is created with `emailVerified` `false`, a session is issued and the address receives a 6-digit code

#### Scenario: Mail disabled
- **WHEN** `auth.emailVerificationRequired` is `true`, `mail.enabled` is `false` and a visitor registers
- **THEN** the user is created with `emailVerified` `true`

#### Scenario: SMTP refuses
- **WHEN** verification is required and the SMTP server rejects the code email
- **THEN** the registration succeeds and the user is pending

### Requirement: Registration checks do not change with verification
The order of registration checks MUST stay as defined for registration, and `access.allowedEmailDomains` MUST apply as before. A user rejected by an earlier check MUST NOT receive a code.

#### Scenario: Domain not allowed
- **WHEN** verification is required and a visitor registers with an address outside `access.allowedEmailDomains`
- **THEN** the system responds with `422` and `EMAIL_DOMAIN_NOT_ALLOWED` and no email is sent
