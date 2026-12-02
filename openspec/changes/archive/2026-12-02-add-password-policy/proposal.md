## Why

Password rules are fixed in `@abinest/contracts`: 8 to 128 characters and nothing else. An admin cannot require a longer password or character classes, stop users from reusing recent passwords, or make passwords expire. Self-hosters with a security policy have no way to enforce one.

## What Changes

- Add a `passwordPolicy` settings group that admins edit under Settings without a restart:
  - Complexity: `minLength` (8–128, default 8) and `requireUppercase`, `requireLowercase`, `requireDigit`, `requireSymbol` (default `false`).
  - History: `historyCount` (0–24, default 5). A new password cannot match any of the user's last N passwords; 0 turns the check off.
  - Expiry: `expiryDays` (1–3650, default 90). `null` turns expiry off.
- The policy applies to registration and password change, and only to newly chosen passwords. Existing passwords stay valid when the complexity rules get stricter. The bootstrap admin created from `ADMIN_PASSWORD` keeps only the fixed 8–128 limit.
- Record password history on every registration and password change, even while `historyCount` is 0, so turning the check on takes effect immediately.
- A user whose password is older than `expiryDays` can still sign in. Every API request except `GET /auth/me`, `GET /auth/csrf`, `POST /auth/logout` and `POST /auth/change-password` is rejected with `403` and `AUTH_PASSWORD_EXPIRED`. Real-time connections are refused, and open ones are dropped at the next periodic session check.
- Expiry is computed from `passwordChangedAt` on every request, so lowering `expiryDays` expires users at once and setting it to `null` lifts the restriction for everyone.
- The panel sends an expired user to a forced password change screen that uses the existing change-password endpoint. A successful change resets the expiry and revokes the other sessions, as it does today.
- The panel shows a warning with the remaining time in the last 7 days before expiry.
- `GET /system/public` publishes the complexity rules so the registration, profile and forced change forms can show each rule live. The API makes the final decision and answers `422` with the failed rules, including a match with password history.
- `GET /auth/me` (and the login and register responses, which return the same user) include `passwordExpiresAt` for the caller only.
- **BREAKING (upgrade behaviour):** with the default `expiryDays` of 90, every existing user is forced to change their password on the same day, 90 days after the upgrade. The changeset and the self-hosting docs must say so.
- New texts in English and Turkish.

Non-goals: failed sign-in limits, account lockout, password reset by email, admin-set passwords, and checking the current password against history for users who have not changed it since the upgrade.

## Capabilities

### New Capabilities
- `password-policy`: the policy settings, complexity and history checks on registration and password change, password expiry enforcement (HTTP and real-time), and the panel screens that show rules, warn and force a change.

### Modified Capabilities
- `system-settings`: the group set gains `passwordPolicy`, with its fields, defaults and ranges.
- `public-settings`: `GET /system/public` gains the published complexity rules.
- `auth-session`: authentication reports an expired password, the global guard gates requests, and the real-time handshake and periodic re-check honour it.
- `user-profile`: `newPassword` follows the policy and the profile form shows the rules; the password change records history and resets expiry.
- `account-registration`: `password` follows the policy and registration records the first history entry.
- `panel-system-settings`: a new tab edits the policy.

## Impact

- **Database:** `User.passwordChangedAt` (default now, so existing users count from the upgrade) and a new `PasswordHistory` table with cascade delete on the user. One Prisma migration, no data backfill.
- **`@abinest/contracts`:** the `passwordPolicy` group, a shared `evaluatePasswordPolicy` function, the public settings shape, `passwordExpiresAt` on the public user, error codes `AUTH_PASSWORD_EXPIRED` and `PASSWORD_POLICY_VIOLATION`.
- **`@abinest/api`:** `AuthService`, `SessionService.authenticate`, `SessionGuard`, `RoomsGateway`, registration and password change, Prisma schema and migration.
- **`@abinest/panel`:** Settings tab, registration, profile and forced change screens, expiry warning, global handling of `AUTH_PASSWORD_EXPIRED`, `en` and `tr` locales.
- **Docs:** pages in `abinest/docs` for the settings and the upgrade effect of the default expiry.
- **Versioning:** a changeset for `@abinest/contracts`, `@abinest/api` and `@abinest/panel`.
