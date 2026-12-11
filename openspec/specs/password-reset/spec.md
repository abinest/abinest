# password-reset Specification

## Purpose

Lets a user who forgot their password set a new one with a code sent to their email address, without revealing to anyone whether an address has an account.

## Requirements

### Requirement: Password reset exists only while mail is enabled
`POST /auth/password/reset/request` and `POST /auth/password/reset/confirm` MUST be public. While the resolved `mail.enabled` is `false`, both MUST be rejected with `422` and `MAIL_DISABLED`, and no code MUST be issued. The answer MUST NOT depend on the address.

#### Scenario: Mail disabled
- **WHEN** `mail.enabled` is `false` and a visitor requests a reset for any address
- **THEN** the system responds with `422` and `MAIL_DISABLED`

#### Scenario: Mail enabled
- **WHEN** `mail.enabled` is `true` and a visitor requests a reset for a registered address
- **THEN** the system responds with `204` and the address receives a 6-digit code

### Requirement: A reset request does not reveal whether the address is registered
`POST /auth/password/reset/request` MUST accept `{ "email": string }` and, while mail is enabled, MUST answer `204` for every address of a valid shape, whether or not it belongs to a user. An unknown address, a `BOT` account, and a registered address that asked for a code less than 60 seconds ago MUST receive the same `204` with no email sent. The response MUST NOT wait for the email to be delivered, and a delivery failure MUST NOT change the response.

#### Scenario: Unknown address
- **WHEN** a visitor requests a reset for an address that has no account
- **THEN** the response is `204` and no email is sent

#### Scenario: Registered address
- **WHEN** a visitor requests a reset for a registered address
- **THEN** the response is identical to the unknown-address response

#### Scenario: Asked again within a minute
- **WHEN** a visitor requests a reset for a registered address 20 seconds after the previous request
- **THEN** the response is `204`, no second email is sent and the earlier code stays valid

#### Scenario: SMTP refuses
- **WHEN** the SMTP server rejects the reset email
- **THEN** the response is still `204`

#### Scenario: Case of the address
- **WHEN** a visitor requests a reset for `Ali@Example.com` and the account email is `ali@example.com`
- **THEN** the code is issued for that account

### Requirement: A reset code sets a new password
`POST /auth/password/reset/confirm` MUST accept `{ "email": string, "code": string, "newPassword": string }` and answer `204` for a correct code. A reset code MUST follow the lifecycle that `email-verification` defines for email codes, with purpose `PASSWORD_RESET`. A wrong, expired, used or locked code, and any code for an unknown address or a `BOT` account, MUST produce the same `422` and `EMAIL_CODE_INVALID`.

#### Scenario: Correct code
- **WHEN** a visitor confirms with the emailed code and an acceptable new password
- **THEN** the response is `204` and the user can sign in with the new password only

#### Scenario: Unknown address
- **WHEN** a visitor confirms a code for an address that has no account
- **THEN** the response is `422` with `EMAIL_CODE_INVALID`, the same as for a wrong code

#### Scenario: Code used twice
- **WHEN** a visitor confirms the same correct code a second time
- **THEN** the response is `422` with `EMAIL_CODE_INVALID`

#### Scenario: A verification code does not work
- **WHEN** a visitor submits a verification code as a reset code
- **THEN** the response is `422` with `EMAIL_CODE_INVALID`

### Requirement: A reset applies the password policy
The new password MUST be checked against the password complexity and history rules of the resolved `security` group after the code is accepted as correct, and a failure MUST be answered with `422` and `PASSWORD_POLICY_VIOLATION` listing the failed rules. A rejected password MUST NOT consume the code, but the attempt MUST count towards the 5. A successful reset MUST record the password in `PasswordHistory` and MUST set `passwordChangedAt` to now, which ends an expired password.

#### Scenario: Weak password
- **WHEN** a visitor confirms a correct code with a password that breaks a complexity rule
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION`, the password is unchanged and the code still works

#### Scenario: Reused password
- **WHEN** `passwordHistoryCount` is `5` and a visitor resets to their current password
- **THEN** the response is `422` with `PASSWORD_POLICY_VIOLATION` listing `history`

#### Scenario: Expired password
- **WHEN** a user whose password expired completes a reset
- **THEN** `passwordExpiresAt` moves to now plus `passwordExpiryDays`

### Requirement: A successful reset signs the user out everywhere and verifies the email
A successful reset MUST revoke every session of the user, MUST disconnect their real-time connections, MUST NOT create a session, and MUST set `emailVerified` to `true`. The password change, the history row, the verified flag and the use of the code MUST succeed or fail together.

#### Scenario: Other devices
- **WHEN** a user with two active sessions completes a reset
- **THEN** both sessions are revoked and their real-time connections are disconnected

#### Scenario: Unverified user resets
- **WHEN** a pending user completes a reset
- **THEN** `emailVerified` is `true` and the next sign-in is not restricted

#### Scenario: No automatic sign-in
- **WHEN** a visitor completes a reset
- **THEN** the response carries no `sid` cookie

### Requirement: The panel offers password reset only while mail is enabled
The sign-in page MUST show a Forgot password link only when the public `passwordResetEnabled` is `true`. Opened while `passwordResetEnabled` is `false`, the forgot-password and reset screens MUST show a translated explanation and no form.

#### Scenario: Mail disabled
- **WHEN** `passwordResetEnabled` is `false` and a visitor opens the sign-in page
- **THEN** no Forgot password link is shown

#### Scenario: Screens opened directly
- **WHEN** `passwordResetEnabled` is `false` and a visitor opens the reset screen
- **THEN** the screen explains that reset is unavailable and shows no form

### Requirement: The reset screens guide the visitor through both steps
The forgot-password screen MUST ask for the email and then show the same confirmation message whatever the address. The reset screen MUST ask for the email, the code and the new password, MUST show the live password rules, and after success MUST open the sign-in page with a confirmation message.

#### Scenario: Request submitted
- **WHEN** a visitor submits an address on the forgot-password screen
- **THEN** the panel shows the same confirmation for any address and opens the reset screen with the address filled in

#### Scenario: Wrong code
- **WHEN** the reset fails with `EMAIL_CODE_INVALID`
- **THEN** the screen shows the translated message for that code and keeps the entered values except the password

#### Scenario: Policy violation
- **WHEN** the reset fails with `PASSWORD_POLICY_VIOLATION`
- **THEN** the screen marks the failed rules in the active locale

#### Scenario: Done
- **WHEN** a reset succeeds
- **THEN** the panel opens the sign-in page with a message that the password was changed

### Requirement: Password reset text is available in English and Turkish
Every string this feature adds to the panel for password reset MUST be translated in English and Turkish.

#### Scenario: Turkish locale
- **WHEN** the active locale is Turkish and a visitor opens the forgot-password screen
- **THEN** every label, hint and message on it is Turkish

### Requirement: Reset confirmations are capped the same way for every address
`POST /auth/password/reset/confirm` MUST answer `429` with `RATE_LIMITED` and `Retry-After` while the address has reached the email code attempt cap of `auth-rate-limits`, even for a correct code, whether or not the address has an account.

#### Scenario: Attempt cap reached
- **WHEN** an address has 10 counted attempts within 24 hours and a visitor confirms the correct code for it
- **THEN** the response is `429` with `RATE_LIMITED` and a `Retry-After` header, and the password is unchanged

#### Scenario: Cap does not reveal the account
- **WHEN** a registered address and an address without an account each receive 11 confirmations with wrong codes within 24 hours
- **THEN** both get the same sequence of responses: ten `422` with `EMAIL_CODE_INVALID`, then `429` with `RATE_LIMITED`
