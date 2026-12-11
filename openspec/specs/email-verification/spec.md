# email-verification Specification

## Purpose

Lets an instance confirm that a user owns the email address they registered with, using a short emailed code. It defines when verification is required, how codes behave, what an unverified user can do, and the panel screen they see.

## Requirements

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

### Requirement: Codes are stored hashed and failures look the same
A code MUST be stored only as a keyed hash that is bound to the user and the purpose, so a stored value cannot be reused for another user or purpose. Wrong, expired, used, locked and never-issued codes MUST be indistinguishable to the caller.

#### Scenario: Database read
- **WHEN** the `email_codes` table is read
- **THEN** no row contains a code in plain text

#### Scenario: Code for another purpose
- **WHEN** a user submits a verification code to confirm a password reset
- **THEN** the system responds with `422` and `EMAIL_CODE_INVALID`

### Requirement: A code can be requested at most once every 60 seconds
Issuing a code MUST be refused while the previous code for the same user and purpose was issued less than 60 seconds ago. The interval MUST be tracked in the database so that it holds across API instances. A refused request MUST NOT send an email and MUST NOT change the stored code.

#### Scenario: Too soon
- **WHEN** a pending user requests a new verification code 30 seconds after the last one
- **THEN** the system responds with `429` and `RATE_LIMITED` and no email is sent

#### Scenario: After the interval
- **WHEN** a pending user requests a new verification code 61 seconds after the last one
- **THEN** a new code is issued and emailed, and the previous code stops working

### Requirement: Email codes are stored in the EmailCode model
The Prisma schema MUST add an `EmailCodePurpose` enum with `EMAIL_VERIFICATION` and `PASSWORD_RESET`, and an `EmailCode` model mapped to `email_codes` with `id` (`String`, `@id`, `@default(cuid())`), `userId` (`String`), `purpose` (`EmailCodePurpose`), `codeHash` (`String`), `expiresAt` (`DateTime`), `attempts` (`Int`, `@default(0)`), `usedAt` (`DateTime?`) and `issuedAt` (`DateTime`).

#### Scenario: One row per user and purpose
- **WHEN** a user requests two verification codes
- **THEN** exactly one `EMAIL_VERIFICATION` row exists for that user and it holds the second code

#### Scenario: Cascade delete
- **WHEN** a user row is deleted
- **THEN** that user's `email_codes` rows are deleted

### Requirement: EmailCode relates to User and is unique per purpose
`EmailCode.user` MUST relate to `User` on `userId` with `onDelete: Cascade`, and the model MUST have `@@unique([userId, purpose])`. `User.emailCodes` MUST be the back relation. Every other model, field, index, relation and cascade MUST stay unchanged.

#### Scenario: Duplicate purpose
- **WHEN** a second `EMAIL_VERIFICATION` row is inserted for the same user
- **THEN** the database rejects it

### Requirement: Existing users are verified by the upgrade
The migration that creates `email_codes` MUST set `emailVerified` to `true` for every user row that exists when it runs. It MUST NOT change the column default. The bootstrap admin and plugin persona users MUST be created with `emailVerified` `true`.

#### Scenario: Upgrade
- **WHEN** an instance with unverified users applies the migration
- **THEN** every existing user has `emailVerified` `true` and signs in as before

#### Scenario: Bootstrap admin
- **WHEN** the bootstrap admin is created from the environment variables
- **THEN** `emailVerified` is `true`

### Requirement: A pending user is limited to verification
While a user is pending, every authenticated HTTP request except `GET /auth/me`, `POST /verification/email/resend` and `POST /verification/email/confirm` MUST be rejected with `403` and `EMAIL_NOT_VERIFIED`, and the handler MUST NOT run. `GET /auth/csrf` and `POST /auth/logout` need no session and MUST keep working. A rejected request MUST NOT clear the `sid` cookie.

#### Scenario: Request blocked
- **WHEN** a pending user requests `GET /workspaces`
- **THEN** the response is `403` with `EMAIL_NOT_VERIFIED` and `sid` is not cleared

#### Scenario: Reading the current user
- **WHEN** a pending user requests `GET /auth/me`
- **THEN** the response is `200` with the user, `emailVerified` `false` and `emailVerificationPending` `true`

#### Scenario: Logout still works
- **WHEN** a pending user posts logout
- **THEN** the session is revoked

#### Scenario: Both gates apply
- **WHEN** a pending user with an expired password requests `GET /workspaces`
- **THEN** the response is `403` with `EMAIL_NOT_VERIFIED`

#### Scenario: Expired password after verifying
- **WHEN** that user verifies their email and requests `GET /workspaces`
- **THEN** the response is `403` with `AUTH_PASSWORD_EXPIRED`

### Requirement: Real-time connections need a verified email
The real-time handshake MUST refuse a pending user. The periodic re-check MUST disconnect the connection of a user who has become pending, without sliding `idleExpiresAt`. After the user verifies their email they MUST be able to connect again.

#### Scenario: Handshake refused
- **WHEN** a pending user opens a real-time connection
- **THEN** the connection is refused

#### Scenario: Setting turned on during a session
- **WHEN** an admin turns verification on while an unverified user is connected and the next re-check runs
- **THEN** that connection is disconnected

### Requirement: A pending user confirms the code
`POST /verification/email/confirm` MUST accept `{ "code": string }` of 6 digits and, for a correct code, MUST set `emailVerified` to `true` and answer `200` with the public user. An incorrect code MUST produce `422` and `EMAIL_CODE_INVALID`. A caller who is not pending, including a verified user and any user while verification is not required, MUST receive `409` and `EMAIL_VERIFICATION_NOT_REQUIRED`.

#### Scenario: Correct code
- **WHEN** a pending user confirms with the emailed code
- **THEN** the response is `200`, `emailVerified` is `true` and `GET /workspaces` succeeds

#### Scenario: Wrong code
- **WHEN** a pending user confirms with a wrong code
- **THEN** the response is `422` with `EMAIL_CODE_INVALID` and the user stays pending

#### Scenario: Verification not required
- **WHEN** an unverified user confirms a code while the setting is off
- **THEN** the response is `409` with `EMAIL_VERIFICATION_NOT_REQUIRED`

### Requirement: A pending user can request a new code
`POST /verification/email/resend` MUST issue and email a new `EMAIL_VERIFICATION` code and answer `204`. A caller who is not pending MUST receive `409` and `EMAIL_VERIFICATION_NOT_REQUIRED`. When the email cannot be sent, the response MUST be the mail error and the user MUST stay pending.

#### Scenario: Resend
- **WHEN** a pending user requests a new code after the interval
- **THEN** the response is `204` and an email with a new code is sent to the user's address

#### Scenario: SMTP refuses
- **WHEN** the SMTP server rejects the message
- **THEN** the response is `502` with `MAIL_SEND_FAILED`

### Requirement: Bot accounts never receive codes
No verification or reset code MUST be issued or emailed for a user whose role is `BOT`.

#### Scenario: Persona user
- **WHEN** a code is requested for a plugin persona user by any path
- **THEN** no code is stored and no email is sent

### Requirement: The panel shows only a verification screen to a pending user
When the signed-in user's `emailVerificationPending` is `true`, or any request fails with `EMAIL_NOT_VERIFIED`, the panel MUST show a verification screen and MUST NOT show the rest of the shell. The screen MUST offer code entry, a resend action and sign out. After a successful confirmation the panel MUST return the user to the page they asked for, including a `/join/:token` page.

#### Scenario: Signs in while pending
- **WHEN** a pending user signs in
- **THEN** the panel shows the verification screen and requests a code

#### Scenario: Setting turned on during a session
- **WHEN** an API request fails with `EMAIL_NOT_VERIFIED` while the user is working
- **THEN** the panel shows the verification screen

#### Scenario: Back to the join link
- **WHEN** a user registered from `/join/:token` confirms their code
- **THEN** the panel opens `/join/:token`

#### Scenario: Wrong code message
- **WHEN** confirmation fails with `EMAIL_CODE_INVALID`
- **THEN** the screen shows the translated message for that code and keeps the entered form open

### Requirement: The verification screen requests a code only when none was just sent
When the verification screen opens, the panel MUST request a code, except right after registration, which has already sent one. The panel MUST NOT treat a `429` from that request as an error.

#### Scenario: Right after registration
- **WHEN** a visitor registers while verification is required
- **THEN** the panel shows the verification screen without requesting a second code

#### Scenario: Reload within the interval
- **WHEN** a pending user reloads the screen 10 seconds after a code was sent
- **THEN** the screen shows no error and the earlier code stays valid

### Requirement: The verification screen takes the code one digit per box
The verification screen MUST show one box for each digit of the code. A box MUST accept only a digit, and a pasted code MUST fill the boxes. The screen MUST submit by itself when the last digit is entered, and MUST also keep a confirm action for a code that is not complete, which MUST be refused with the translated message for an invalid code field. The boxes MUST ask a phone for the numeric keypad and MUST each have a translated accessible name.

#### Scenario: Six boxes
- **WHEN** a pending user opens the verification screen
- **THEN** six boxes are shown and each asks for the numeric keypad

#### Scenario: Digits only
- **WHEN** the user types a letter into a box
- **THEN** the box stays empty

#### Scenario: Last digit submits
- **WHEN** the user enters the sixth digit
- **THEN** the code is sent without pressing confirm

#### Scenario: Pasted code
- **WHEN** the user pastes a 6-digit code into the first box
- **THEN** all boxes are filled and the code is sent

#### Scenario: Incomplete code
- **WHEN** the user enters 2 digits and chooses confirm
- **THEN** nothing is sent and the screen says to enter the 6-digit code

### Requirement: Verification text is available in English and Turkish
Every string this feature adds to the panel, including the verification screen, the settings text, the admin action and the error messages for its codes, MUST be translated in English and Turkish.

#### Scenario: Turkish locale
- **WHEN** the active locale is Turkish and a pending user sees the verification screen
- **THEN** every label, hint and error on it is Turkish

### Requirement: A capped pending user cannot confirm
`POST /verification/email/confirm` MUST answer `429` with `RATE_LIMITED` and `Retry-After` while the caller has reached the email code attempt cap of `auth-rate-limits`, even for a correct code, and the caller MUST stay pending.

#### Scenario: Attempt cap reached
- **WHEN** a pending user has 10 counted attempts within 24 hours and confirms the correct code
- **THEN** the response is `429` with `RATE_LIMITED` and a `Retry-After` header, and the user stays pending
