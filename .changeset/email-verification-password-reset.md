---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

**Breaking:** the change-password endpoint moved, and the Passwords settings tab is now Security. People can confirm their email with a code and reset a forgotten password with one. There is no new environment variable.

- **Breaking:** `POST /api/v1/auth/change-password` is now `POST /api/v1/auth/password/change`. The old path is gone. The panel is updated; other API clients must switch.
- **Breaking:** the Passwords tab under Settings is now **Security**. It also holds the session lifetime, which moved from General, and the new email verification switch. `?tab=passwords` no longer selects a tab.
- **Email verification** is off by default. An admin turns on `security.emailVerificationRequired` under Settings > Security, and only while mail is enabled (`PATCH /api/v1/system/settings/security` answers `422` otherwise). It applies only while mail is on, without a restart.
  - With it on, a new person is signed in and emailed a 6-digit code. Until they enter it, every API request except `GET /api/v1/auth/me`, `POST /api/v1/verification/email/confirm` and `POST /api/v1/verification/email/resend` answers `403` with `EMAIL_NOT_VERIFIED`, real-time connections are refused, and the panel shows only a verification screen. This comes before the expired password check.
  - With it off, a new person is created as verified.
  - Turning it off, or turning mail off, lifts the restriction. People who never verified stay unverified.
- **Codes** are 6 digits, valid for 15 minutes, work once and stop working after 5 attempts. A new code replaces the old one and can be asked for once every 60 seconds. Only a keyed hash is stored. The emails are in English.
  - A person gets at most 10 attempts in 24 hours across all codes, counted separately for verification and for password reset; a new code does not give attempts back. After that, `POST /api/v1/verification/email/confirm` and `POST /api/v1/auth/password/reset/confirm` answer `429` with `RATE_LIMITED` and a `Retry-After` header, even for the correct code. Reset attempts are counted per address, so an address without an account is refused the same way.
- **Password reset:** the sign-in page offers Forgot password while mail is on. `POST /api/v1/auth/password/reset/request` answers `204` for every address, and `POST /api/v1/auth/password/reset/confirm` sets the new password. The password policy applies. A reset signs out every session of the person, ends an expired password, records the password in the history and marks the email as verified.
- **Admins** can mark a user as verified with `POST /api/v1/users/:id/verify-email`, from the user screen. There is no way to mark a user as unverified. `PATCH /api/v1/users/:id` now rejects unknown fields instead of ignoring them.
- `GET /api/v1/system/public` adds `passwordResetEnabled`. The signed-in user, in `GET /api/v1/auth/me` and in the sign-in and sign-up responses, has `emailVerificationPending`.
- New error codes: `EMAIL_NOT_VERIFIED`, `EMAIL_CODE_INVALID` and `EMAIL_VERIFICATION_NOT_REQUIRED`.
- `@abinest/contracts` adds `confirmEmailVerificationSchema`, `requestPasswordResetSchema`, `confirmPasswordResetSchema`, `emailCodeSchema` and `EMAIL_CODE_LENGTH`.
- Database migration: adds the `email_codes` table and **marks every existing user as verified**, so nobody is asked for a code after the upgrade. It runs automatically on start.
