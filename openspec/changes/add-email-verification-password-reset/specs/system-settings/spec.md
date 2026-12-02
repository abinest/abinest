# Spec Delta

## MODIFIED Requirements

### Requirement: Auth group
`auth` MUST have `sessionTtlDays`, an integer from 1 to 365 that defaults to `7`, `sessionIdleHours`, an integer from 1 to 720 that defaults to `12`, and `emailVerificationRequired`, a boolean that defaults to `false`. `sessionIdleHours` MUST NOT exceed `sessionTtlDays * 24`.

#### Scenario: Idle longer than absolute TTL
- **WHEN** an admin patches `auth` with `sessionTtlDays` `1` and `sessionIdleHours` `48`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the `auth` row is unchanged

#### Scenario: Zero idle rejected
- **WHEN** an admin patches `auth` with `sessionIdleHours` `0`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Verification off by default
- **WHEN** no `auth` row is stored
- **THEN** `emailVerificationRequired` resolves to `false`

## ADDED Requirements

### Requirement: Email verification requires mail
Setting `auth.emailVerificationRequired` to `true` MUST be rejected with `422` and `VALIDATION_FAILED`, with an error on `emailVerificationRequired`, unless the resolved `mail.enabled` is `true`. Turning `mail.enabled` off while `auth.emailVerificationRequired` is `true` MUST be allowed, and verification then stops being required until mail is enabled again. The stored value MUST stay `true`.

#### Scenario: Mail disabled
- **WHEN** `mail.enabled` is `false` and an admin patches `auth` with `emailVerificationRequired` `true`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the row is unchanged

#### Scenario: Mail enabled
- **WHEN** `mail.enabled` is `true` and an admin patches `auth` with `emailVerificationRequired` `true`
- **THEN** the system responds with `200` and `emailVerificationRequired` is `true`

#### Scenario: Mail switched off later
- **WHEN** `auth.emailVerificationRequired` is `true` and an admin patches `mail` with `enabled` `false`
- **THEN** the write succeeds and `auth.emailVerificationRequired` stays `true`

#### Scenario: Applies without a restart
- **WHEN** an admin turns verification on while an unverified user is signed in
- **THEN** that user's next request is rejected with `EMAIL_NOT_VERIFIED`
