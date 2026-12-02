# Proposal

## Why

Registration signs the user in without confirming the email address, so `User.emailVerified` is never set for a registered user and every such user looks unverified. A user who forgets their password has no way back into the account, and an allowed-email-domain list proves nothing while addresses are unconfirmed. See issue #42.

## What Changes

- Add an admin setting `auth.emailVerificationRequired`, off by default. It can only be turned on while mail is enabled, and it only takes effect while mail is enabled.
- With verification required, a new user is signed in and receives a 6-digit code by email. Until the code is entered, the API rejects every request except a small allowlist with `EMAIL_NOT_VERIFIED`, real-time connections are refused, and the panel shows only a verification screen (code entry, resend, sign out). This follows the existing expired-password gate; when both apply, `EMAIL_NOT_VERIFIED` wins.
- With verification not required, a new user is created as verified.
- Add password reset by emailed code: `Forgot password` on the sign-in page (visible only while mail is enabled), a request that never reveals whether the address is registered, and a confirm step that sets a new password, signs out every session of the user and marks the email as verified.
- Codes are 6 digits, valid for 15 minutes, single use, stored only as a keyed hash, locked after 5 wrong attempts, and can be requested at most once every 60 seconds.
- An admin can mark a user as verified from the user detail screen. Marking a user as unverified is not possible.
- `GET /system/public` reports whether password reset is available.
- Every existing user, the bootstrap admin and plugin personas are verified. A migration backfills `emailVerified` for existing rows.
- **BREAKING:** `POST /auth/change-password` moves to `POST /auth/password/change`, next to the new `POST /auth/password/reset/request` and `POST /auth/password/reset/confirm`. The old path is removed. The panel is updated in the same change; other API clients must switch.
- New panel text in English and Turkish, and documentation in `abinest/docs`.

Database work (every item is enumerated in the delta specs): a new `EmailCode` model with an `EmailCodePurpose` enum, and a data migration that sets `emailVerified = true` for all existing users.

## Capabilities

### New Capabilities
- `email-verification`: the verification requirement, code lifecycle, request gate, real-time gate, resend, admin mark-as-verified and the panel verification screen.
- `password-reset`: requesting and confirming a reset by emailed code, its non-disclosure rules, session revocation and the panel screens.

### Modified Capabilities
- `account-registration`: a new user is verified at registration unless verification is required, in which case a code is sent.
- `auth-session`: authentication reports a pending verification, the guard and the real-time handshake honour it, and a reset revokes every session.
- `system-settings`: the `auth` group gains `emailVerificationRequired` with the same mail rule as notification email.
- `public-settings`: `GET /system/public` gains `passwordResetEnabled`.
- `admin-users`: an admin can mark a user as verified.
- `mail-delivery`: two new templates for verification and reset codes.
- `panel-system-settings`: the Passwords tab becomes Authentication and also holds the session lifetime (moved from General) and a new email verification switch that explains its mail dependency.
- `password-policy`: a password reset records password history like any other password choice.

## Impact

- `packages/contracts`: `auth` settings group, public settings, auth request/response schemas, new error codes, `emailVerificationPending` on the self user.
- `apps/api`: Prisma schema and one migration (schema and backfill), `auth` module (code service, endpoints, guard, session service), `users` module (admin verify), `mail` templates, `rooms.gateway`.
- `apps/panel`: verification, forgot-password and reset-password views, router guard, sign-in link, settings control, user detail action, `en`/`tr` locales.
- `abinest/docs`: pages for the new setting, verification, password reset and the new public settings field.
- No new environment variable and no new dependency.
