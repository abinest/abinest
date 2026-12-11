## ADDED Requirements

### Requirement: Email code attempts are capped per account
The system MUST count email code confirmations per account and purpose across all codes, in a 24-hour window that starts with the first counted attempt. When the count has reached 10, further confirmations for that account and purpose MUST be rejected until the window ends, even with the correct code. Requesting a new code MUST NOT change the count. A successful confirmation MUST give back only the attempt it used. The numbers MUST NOT be configurable.

#### Scenario: New codes do not restore attempts
- **WHEN** a password reset is confirmed 5 times with wrong codes, a new code is requested after 60 seconds, and 5 more wrong codes are sent
- **THEN** the next confirmation for that address gets `429` with `RATE_LIMITED`, even with the correct code

#### Scenario: Window ends
- **WHEN** the 24 hours that started with the first counted attempt have passed
- **THEN** the account and purpose start again with no counted attempts

#### Scenario: Purposes are counted separately
- **WHEN** a user has reached the limit for password reset
- **THEN** that user can still confirm an email verification code

#### Scenario: Success does not reset the count
- **WHEN** an account has 9 counted attempts for password reset and its owner confirms the correct code
- **THEN** the password is reset and the account still has 9 counted attempts

#### Scenario: Rejected password still counts
- **WHEN** a reset is confirmed with the correct code and a password that breaks the password policy
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION` and the attempt stays counted

### Requirement: Password reset attempts are counted per email address
Password reset confirmations MUST be counted by a keyed hash of the lowercased email, before the account is looked up, so an address without an account and a `BOT` account reach the limit after the same number of attempts as a registered one. Email verification confirmations MUST be counted per user.

#### Scenario: Unknown address
- **WHEN** a reset is confirmed 10 times within 24 hours for an address that has no account
- **THEN** the eleventh confirmation gets `429` with `RATE_LIMITED`, the same as for a registered address

#### Scenario: Email case
- **WHEN** reset confirmations use `User@Example.com` and `user@example.com`
- **THEN** they count against the same address

### Requirement: Email code attempts are reserved before the code check
The attempt MUST be counted in one atomic step before the code is compared. A request rejected by the limit MUST NOT compare the code, MUST NOT change the code's own attempt count and MUST NOT extend the window. A request rejected before the code check, because mail is disabled, the caller is not pending, or the input is invalid, MUST NOT be counted.

#### Scenario: Parallel guesses
- **WHEN** 20 reset confirmations with wrong codes for one address arrive at the same time and 8 attempts are already counted
- **THEN** at most 2 of them are compared against the code and the rest get `429`

#### Scenario: Blocked requests are free
- **WHEN** an address that has reached the limit keeps sending confirmations
- **THEN** the window ends at its original time and the code's own attempt count does not grow

#### Scenario: Not pending
- **WHEN** a user who is not pending confirms a verification code
- **THEN** the response is `409` with `EMAIL_VERIFICATION_NOT_REQUIRED` and no attempt is counted

## MODIFIED Requirements

### Requirement: Rejected requests say when to retry
A request rejected by a limit or by the hashing cap MUST get `429`, the code `RATE_LIMITED`, and a `Retry-After` header with a whole number of seconds of at least 1. For a limit it MUST be the time left until every limit that rejected the request allows it again. For the hashing cap it MUST be `5`.

#### Scenario: Retry-After on a block
- **WHEN** a request arrives 5 minutes into a 15 minute block
- **THEN** `Retry-After` is about `600`

#### Scenario: Panel message
- **WHEN** sign-in, registration, a password reset confirmation or an email verification confirmation is rejected with `RATE_LIMITED`
- **THEN** the screen shows the translated too many requests message and keeps the form
