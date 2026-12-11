## ADDED Requirements

### Requirement: Reset confirmations are capped the same way for every address
`POST /auth/password/reset/confirm` MUST answer `429` with `RATE_LIMITED` and `Retry-After` while the address has reached the email code attempt cap of `auth-rate-limits`, even for a correct code, whether or not the address has an account.

#### Scenario: Attempt cap reached
- **WHEN** an address has 10 counted attempts within 24 hours and a visitor confirms the correct code for it
- **THEN** the response is `429` with `RATE_LIMITED` and a `Retry-After` header, and the password is unchanged

#### Scenario: Cap does not reveal the account
- **WHEN** a registered address and an address without an account each receive 11 confirmations with wrong codes within 24 hours
- **THEN** both get the same sequence of responses: ten `422` with `EMAIL_CODE_INVALID`, then `429` with `RATE_LIMITED`
