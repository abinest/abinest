# Spec Delta

## MODIFIED Requirements

### Requirement: Verification is required only while mail can deliver the code
Verification MUST count as required only when the resolved `security.emailVerificationRequired` is `true` and the resolved `mail.enabled` is `true`. The value MUST be computed on each request and MUST NOT be stored. A user counts as pending when verification is required and their `emailVerified` is `false`. Turning the setting off, or disabling mail, MUST lift the restriction for pending users without changing any `emailVerified` value.

#### Scenario: Setting on, mail on
- **WHEN** `security.emailVerificationRequired` is `true`, `mail.enabled` is `true` and an unverified user makes a request
- **THEN** the user is pending

#### Scenario: Mail switched off
- **WHEN** `security.emailVerificationRequired` is `true`, an admin disables mail and an unverified user makes a request
- **THEN** the user is not pending and the request is handled normally

#### Scenario: Turned back on
- **WHEN** an unverified user was released by turning the setting off and an admin turns it on again
- **THEN** the user is pending again on the next request
