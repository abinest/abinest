# auth-rate-limits Specification

## Purpose

Limits how fast passwords can be guessed and accounts created, and how much memory password hashing can take.

## Requirements

### Requirement: Failed sign-ins are limited per account and IP
The system MUST count sign-in attempts per pair of lowercased email and client IP. Attempts accumulate for `lockoutMinutes` from the first one. When the count reaches `maxFailedLogins`, further sign-ins for that pair MUST be rejected for `lockoutMinutes` from that moment, even with the correct password. The attempt that reaches the limit MUST still be checked. A successful password check MUST remove the count and the block for the pair.

#### Scenario: Unknown email and BOT accounts
- **WHEN** sign-ins name an email without an account, or a BOT account
- **THEN** they are counted and blocked the same way as any other

#### Scenario: Blocked after the limit
- **WHEN** `maxFailedLogins` is `5` and one IP fails to sign in to an account 5 times, then sends the correct password
- **THEN** the sixth request gets `429` with `RATE_LIMITED`

#### Scenario: Block starts at the limit
- **WHEN** `lockoutMinutes` is `15` and the fifth failure happens 14 minutes after the first
- **THEN** sign-ins for the pair are rejected for 15 minutes from the fifth failure

#### Scenario: Block ends
- **WHEN** the block has run out
- **THEN** the pair starts again with no counted attempts

#### Scenario: Success clears the count
- **WHEN** a user fails 4 times, signs in, and then fails once
- **THEN** the last request gets `401` and the pair has one counted attempt

#### Scenario: Correct password on the last attempt
- **WHEN** four attempts failed and the fifth has the correct password
- **THEN** the user is signed in and no block remains

#### Scenario: Another IP is unaffected
- **WHEN** one IP is blocked for an account that has fewer than 100 failures in the hour
- **THEN** the same account can sign in from a different IP

### Requirement: Failed sign-ins are capped per account
The system MUST count sign-in attempts per lowercased email across all client IPs, in a one-hour window that starts with the first counted attempt. When the count has reached 100, further sign-ins for that email MUST be rejected until the window ends, from any IP and even with the correct password. A successful sign-in MUST give back only the attempt it used. The number MUST NOT be configurable.

#### Scenario: Distributed guessing
- **WHEN** 100 sign-ins for one account fail from 20 IPs within an hour, then the correct password arrives from another IP
- **THEN** the response is `429` with `RATE_LIMITED`

#### Scenario: Success does not reset the count
- **WHEN** an account has 99 failures and its owner signs in
- **THEN** the owner is signed in and the account still has 99 counted failures

#### Scenario: Unknown email
- **WHEN** sign-ins name an email without an account
- **THEN** it is capped the same way

### Requirement: Failed sign-ins are limited per IP
The system MUST count sign-in attempts per client IP across all accounts, in a one-hour window that starts with the first counted attempt. When the count has reached `maxFailedLoginsPerIp`, further sign-ins from that IP MUST be rejected until the window ends. A successful sign-in MUST give back only the attempt it used and MUST NOT remove the rest of the count.

#### Scenario: Many accounts from one IP
- **WHEN** one IP fails 50 times across different accounts within an hour
- **THEN** the next sign-in from that IP gets `429`, whichever account it names

#### Scenario: Successful sign-ins do not accumulate
- **WHEN** 60 different users sign in successfully from one IP within an hour
- **THEN** none of them is rejected

#### Scenario: Own account does not reset the count
- **WHEN** an IP has 49 failures and then signs in to an account it knows
- **THEN** the IP still has 49 counted failures

### Requirement: Registrations are limited per IP
The system MUST count registration attempts per client IP in a one-hour window that starts with the first counted attempt, and MUST reject a registration with `429` when the count has reached `maxRegistrationsPerIp`. Only a request that passed the access rules, the email availability check and the password policy MUST be counted, and it MUST be counted before the password is hashed.

#### Scenario: Over the hourly limit
- **WHEN** `maxRegistrationsPerIp` is `5` and a sixth valid registration arrives from one IP within the hour
- **THEN** the response is `429` with `RATE_LIMITED` and no user is created

#### Scenario: Rejected input is not counted
- **WHEN** a visitor is refused 10 times by the password policy and then sends a valid registration
- **THEN** the registration succeeds

#### Scenario: Parallel registrations
- **WHEN** 10 valid registrations arrive from one IP at the same time and the limit is `5`
- **THEN** at most 5 users are created

### Requirement: Failed password changes are limited per user
The system MUST count password change attempts per user. Attempts accumulate for `lockoutMinutes` from the first one. When the count reaches `maxFailedPasswordChanges`, further password changes by that user MUST be rejected for `lockoutMinutes` from that moment. A correct current password MUST remove the count and the block, even when the new password is then rejected.

#### Scenario: Wrong current password repeatedly
- **WHEN** a user sends a wrong current password 5 times and then the correct one
- **THEN** the sixth request gets `429` and the password is unchanged

#### Scenario: Policy rejection clears the count
- **WHEN** the current password is correct and the new password breaks the policy
- **THEN** the response is `422` and the user has no attempts counted towards `maxFailedPasswordChanges`

### Requirement: Failed password changes are capped per hour
The system MUST also count password change attempts per user in a one-hour window that starts with the first counted attempt, and MUST reject them when the count has reached 100. A correct current password MUST give back only the attempt it used. This count is separate from the sign-in cap, and the number MUST NOT be configurable.

#### Scenario: Blocks do not add up past the cap
- **WHEN** `maxFailedPasswordChanges` is `10`, `lockoutMinutes` is `5` and a user has failed 100 password changes within an hour
- **THEN** the next one gets `429`, although the last block has run out

#### Scenario: Sign-in cap does not block a password change
- **WHEN** an account has reached its sign-in cap
- **THEN** a signed-in session of that account can still change the password

### Requirement: Attempts are reserved before the password check
Every limit that applies to a request MUST be checked and counted in one atomic step before any password hashing or verification. A request rejected by any limit MUST NOT run argon2, MUST NOT change any counter, and MUST NOT extend a block.

#### Scenario: Parallel guesses
- **WHEN** 20 sign-ins with wrong passwords for one account arrive from one IP at the same time and the limit is `5`
- **THEN** at most 5 of them are verified and the rest get `429`

#### Scenario: Blocked requests are free
- **WHEN** a blocked pair keeps sending requests
- **THEN** no argon2 call runs, the block ends at its original time, and the IP count does not grow

### Requirement: Client addresses are normalized
The client address MUST be the request IP resolved with one trusted proxy hop. IPv6 addresses MUST be counted by their /64 prefix. IPv4-mapped IPv6 addresses MUST be counted as the IPv4 address they carry.

#### Scenario: Same IPv6 subnet
- **WHEN** two requests come from different addresses in one IPv6 /64
- **THEN** they share the per-IP counters

#### Scenario: IPv4-mapped address
- **WHEN** requests come from `::ffff:192.0.2.1` and `::ffff:192.0.2.2`
- **THEN** they are counted separately

### Requirement: Counter keys do not expose email addresses
Account counter keys MUST contain a hash of the lowercased email keyed with a key derived from `APP_SECRET`, and MUST NOT contain the email itself.

#### Scenario: Email case
- **WHEN** failures use `User@Example.com` and `user@example.com`
- **THEN** they count against the same pair

#### Scenario: Stored key
- **WHEN** a failed sign-in is counted in Redis
- **THEN** no key contains the email or its unkeyed hash

### Requirement: Password hashing is capped
At most 2 argon2 operations started by request handling MUST run at the same time. Further operations MUST wait in a queue of at most 20, for at most 5 seconds. An operation that finds the queue full or waits too long MUST fail the request with `429` and `RATE_LIMITED`. A request rejected this way before its password was checked MUST give back the attempts it reserved. The numbers MUST NOT be configurable. The seed that creates the first administrator at boot is exempt.

#### Scenario: Burst of sign-ins
- **WHEN** 40 sign-ins from different IPs arrive at once
- **THEN** no more than 2 argon2 operations run at any moment and the requests beyond the queue get `429`

#### Scenario: Queue rejection is not a failure
- **WHEN** a sign-in is rejected because the queue is full
- **THEN** it counts against neither the account pair nor the IP

### Requirement: Rejected requests say when to retry
A request rejected by a limit or by the hashing cap MUST get `429`, the code `RATE_LIMITED`, and a `Retry-After` header with a whole number of seconds of at least 1. For a limit it MUST be the time left until every limit that rejected the request allows it again. For the hashing cap it MUST be `5`.

#### Scenario: Retry-After on a block
- **WHEN** a request arrives 5 minutes into a 15 minute block
- **THEN** `Retry-After` is about `600`

#### Scenario: Panel message
- **WHEN** sign-in, registration, a password reset confirmation or an email verification confirmation is rejected with `RATE_LIMITED`
- **THEN** the screen shows the translated too many requests message and keeps the form

### Requirement: Counters work with and without Redis
Counters MUST be kept in process memory when `REDIS_URL` is unset, and in Redis when it is set. Both MUST behave the same. When Redis cannot be reached, the system MUST count in process memory instead of rejecting or skipping the limit, and MUST log a warning. The in-memory store MUST bound the number of keys it holds.

#### Scenario: No Redis configured
- **WHEN** `REDIS_URL` is unset
- **THEN** the limits apply and no Redis connection is attempted

#### Scenario: Redis outage
- **WHEN** `REDIS_URL` is set and Redis is down
- **THEN** sign-in still works, the limits still apply, and a warning is logged

### Requirement: Limit changes apply without a restart
A changed limit MUST apply to the next attempt. A changed duration MUST apply to windows and blocks that start after the change. The limits MUST NOT appear in the public settings.

#### Scenario: Raised limit
- **WHEN** a pair is blocked at a `maxFailedLogins` of `5` and an admin raises it to `10`
- **THEN** the next attempt from the pair is checked

#### Scenario: Public settings
- **WHEN** a visitor requests `GET /system/public`
- **THEN** the response contains no sign-in protection field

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
