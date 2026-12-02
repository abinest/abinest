---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

**Breaking:** admins set a password policy under Settings > Security, and passwords expire after 90 days by default.

- **Every existing user must change their password on the same day.** Counting starts at the upgrade, so 90 days after it, each user who has not changed their password is limited to changing it. To avoid this, set the expiry to Never in Settings > Security before that day, or right after the upgrade.
- The password fields of the `security` settings group apply without a restart:
  - `passwordMinLength` (8 to 128, default 8) and `passwordRequireUppercase`, `passwordRequireLowercase`, `passwordRequireDigit`, `passwordRequireSymbol` (default off).
  - `passwordHistoryCount` (0 to 24, default 5): a new password cannot match any of the user's last N passwords. 0 turns the check off.
  - `passwordExpiryDays` (1 to 3650, default 90), or `null` for passwords that never expire.
- The rules apply to sign-up and password changes, and only to passwords chosen from now on. Stricter rules never force a change. The first admin from `ADMIN_PASSWORD` keeps the fixed 8 to 128 limit.
- Every password a user chooses is remembered, also while the history check is off. Passwords set before this version are not compared until their owner changes them.
- A user whose password expired can still sign in, but every API request except `GET /api/v1/auth/me`, `GET /api/v1/auth/csrf`, `POST /api/v1/auth/logout` and `POST /api/v1/auth/password/change` answers `403` with `AUTH_PASSWORD_EXPIRED`. Real-time connections are refused, and open ones end within a minute. The panel sends the user to a screen that asks for a new password, and warns during the last 7 days. Changing the password still needs the current one and signs out the other sessions.
- Expiry is computed from the last change, so lowering `passwordExpiryDays` expires some passwords at once, and `null` lifts the limit for everyone.
- `POST /api/v1/auth/register` and `POST /api/v1/auth/password/change` answer `422` with `PASSWORD_POLICY_VIOLATION` when a rule is broken. `errors` lists one entry per failed rule: `minLength`, `uppercase`, `lowercase`, `digit`, `symbol` or `history`.
- `GET /api/v1/system/public` adds `passwordPolicy` with the five complexity fields. History and expiry are not included. The user in `GET /api/v1/auth/me` and in the sign-in and sign-up responses has `passwordExpiresAt`, for the signed-in user only.
- `@abinest/contracts` adds `evaluatePasswordPolicy`, `passwordComplexitySchema`, `passwordViolationSchema`, `PASSWORD_HISTORY_MAX` and the related types, and adds `passwordExpiresAt` to the public user.
- Database migration: adds `users.passwordChangedAt`, set to the migration time for every existing user, and the `password_histories` table. It runs automatically on start.
