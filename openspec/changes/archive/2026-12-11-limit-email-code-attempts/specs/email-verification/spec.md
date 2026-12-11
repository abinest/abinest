## ADDED Requirements

### Requirement: A capped pending user cannot confirm
`POST /verification/email/confirm` MUST answer `429` with `RATE_LIMITED` and `Retry-After` while the caller has reached the email code attempt cap of `auth-rate-limits`, even for a correct code, and the caller MUST stay pending.

#### Scenario: Attempt cap reached
- **WHEN** a pending user has 10 counted attempts within 24 hours and confirms the correct code
- **THEN** the response is `429` with `RATE_LIMITED` and a `Retry-After` header, and the user stays pending

## MODIFIED Requirements

### Requirement: Email codes are short-lived, single-use and attempt-limited
A code MUST be 6 decimal digits from a cryptographically secure source. It MUST be valid for 15 minutes after it is issued, MUST work once, and MUST stop working after 5 submitted attempts, correct or not, counted atomically so that parallel requests cannot exceed 5. A new code for the same user and purpose MUST replace the previous one. Attempts are also capped across codes per account and purpose as `auth-rate-limits` defines, and a new code MUST NOT give those attempts back.

#### Scenario: Correct code
- **WHEN** a user submits the code from the latest email within 15 minutes
- **THEN** the code is accepted and cannot be used again

#### Scenario: Expired code
- **WHEN** a user submits a correct code 16 minutes after it was issued
- **THEN** the system responds with `422` and `EMAIL_CODE_INVALID`

#### Scenario: Locked after five attempts
- **WHEN** a user submits five wrong codes and then the correct code
- **THEN** the system responds with `422` and `EMAIL_CODE_INVALID`

#### Scenario: Parallel guesses
- **WHEN** 20 requests with wrong codes are sent at the same time
- **THEN** at most 5 of them are evaluated against the code

#### Scenario: Replaced code
- **WHEN** a user requests a second code and then submits the first
- **THEN** the system responds with `422` and `EMAIL_CODE_INVALID`

#### Scenario: A new code after two locked codes
- **WHEN** a pending user submits 5 wrong codes, requests a new code, submits 5 more wrong codes and requests a third code
- **THEN** confirming the third code gets `429` with `RATE_LIMITED` until 24 hours after the first counted attempt
