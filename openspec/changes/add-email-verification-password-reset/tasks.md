# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-email-verification-password-reset` from the current HEAD and verify `git branch --show-current` prints it

## 2. Contracts

- [x] 2.1 Add `emailVerificationRequired` (boolean, default `false`) to the `auth` group in `packages/contracts/src/system/settings.schema.ts` and verify the settings schema tests cover the default and a patch
- [x] 2.2 Add `passwordResetEnabled` to `publicSettingsSchema` and verify the public settings contract test accepts the new body and rejects extra keys
- [x] 2.3 Add request schemas `confirmEmailVerificationSchema` (`code`), `requestPasswordResetSchema` (`email`) and `confirmPasswordResetSchema` (`email`, `code`, `newPassword`), plus `emailVerificationPending` on the self user shape, and verify with schema unit tests (6-digit code only, password bounds match `changePasswordSchema`)
- [x] 2.4 Add error codes `EMAIL_NOT_VERIFIED` (403), `EMAIL_CODE_INVALID` (422) and `EMAIL_VERIFICATION_NOT_REQUIRED` (409) to `error-code.ts` and verify the code/status table test passes
- [x] 2.5 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/contracts` and verify it passes, then build the package so the API and panel resolve the new exports

## 3. Database

- [x] 3.1 Add the `EmailCodePurpose` enum, the `EmailCode` model (`email_codes`, `@@unique([userId, purpose])`, cascade on `userId`) and `User.emailCodes` to `apps/api/prisma/schema.prisma`, as the `email-verification` spec lists
- [x] 3.2 Create the migration with the API create-only migration script, append `UPDATE "users" SET "emailVerified" = true;` to it, and verify `pnpm --filter @abinest/api db:deploy` applies cleanly on a database that has unverified users and leaves every row verified
- [x] 3.3 Verify the bootstrap admin seed and plugin persona creation still write `emailVerified: true` with a test assertion in the existing seed and plugins specs

## 4. Email codes and mail templates

- [x] 4.1 Add `EmailCodeService` in `apps/api/src/auth` with `issue(userId, purpose)` (D3: `updateMany` on `issuedAt <= now - 60s`, otherwise `create` and map `P2002` to `RATE_LIMITED`) and `verify(userId, purpose, code)` (D4: atomic attempt increment, constant-time HMAC compare, guarded `usedAt` update), and verify with unit tests for expiry, single use, 5-attempt lock, replacement, 60-second interval, and 20 parallel wrong guesses
- [x] 4.2 Derive the HMAC key from `JWT_ACCESS_SECRET` through `AppConfigService`, bound to user id and purpose, and verify a test shows the same code hashes differently per user and purpose and no plain code is stored
- [x] 4.3 Add the `email-verification` and `password-reset` mail templates (`.mjml` and `.txt`, English, 6-digit code, 15 minutes, no link), register them in `MailTemplateRegistry`, and verify rendering tests show the code, the application name and no URL
- [x] 4.4 Make `issue` skip `BOT` users and reject while mail is disabled, and verify tests for both

## 5. Verification flow (API)

- [x] 5.1 Compute `emailVerificationPending` in `SessionService.authenticate` (D1) and expose it on `AuthenticatedSession`, and verify unit tests for setting off, mail off, verified user, and pending user
- [x] 5.2 Add the `@AllowUnverified()` decorator, check it in `SessionGuard` before the expired-password check, mark `GET /auth/me`, and verify HTTP tests for blocked endpoint, marked endpoint, both gates, revoked session still `401`, and `sid` not cleared
- [x] 5.3 Add `POST /verification/email/confirm` and `POST /verification/email/resend` (both `@AllowUnverified()`), and verify HTTP tests for correct and wrong code, `EMAIL_VERIFICATION_NOT_REQUIRED`, resend within 60 seconds (`429`), SMTP failure (`502`) and that the user is released on the next request
- [x] 5.4 Set `emailVerified` from the setting in `AuthService.register`, issue the code after the user and session exist without failing the registration on a send error, return `emailVerificationPending` from register, login and me, and verify HTTP tests for setting off, on, mail off, SMTP failure, and `EMAIL_DOMAIN_NOT_ALLOWED` sending nothing
- [x] 5.5 Refuse a pending user in `RoomsGateway.handleConnection` and the periodic re-check, and verify the realtime tests for refused handshake, drop on re-check without sliding `idleExpiresAt`, and reconnect after verification
- [x] 5.6 Reject `auth.emailVerificationRequired = true` while `mail.enabled` is `false` by generalizing the rule in `SystemSettingsService`, and verify tests for mail off, mail on, mail switched off later, and an effect on the next request without restart
- [x] 5.7 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/api` and verify it passes

## 6. Password reset (API)

- [x] 6.1 Extract the password write (hash, `passwordChangedAt`, history row and pruning) from `AuthService.changePassword` into a shared method, and verify the existing change-password tests still pass unchanged
- [x] 6.2 Add `SessionService.revokeAll(userId)` that revokes every active session and fires the disconnect hook, and verify a unit test with two sessions
- [x] 6.3 Add public `POST /auth/password/reset/request` (D7: `MAIL_DISABLED` first, then `204` for every path, background send with logged failures) and verify HTTP tests that unknown, `BOT`, known, within-60-seconds and SMTP-failure cases return identical responses and that only the known case sends an email
- [x] 6.4 Add public `POST /auth/password/reset/confirm` (D6: verify code, then policy and history, then one transaction, then `revokeAll`), and verify HTTP tests for the correct code, unknown address, reused code, verification code as reset code, weak password keeping the code usable, history rejection, expired password cleared, `emailVerified` set, all sessions revoked and no `sid` cookie set
- [x] 6.5 Add `passwordResetEnabled` (`mail.enabled`) to `GET /system/public`, and verify the public settings HTTP tests for the default body, enabling mail, and no other `mail` field
- [x] 6.6 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/api` and verify it passes

## 7. Admin action (API)

- [x] 7.1 Add `POST /users/:id/verify-email` to `UsersController` (admin only, idempotent, `404 USER_NOT_FOUND` for missing and `BOT`), keep `emailVerified` out of the update DTO, and verify HTTP tests for pending user released, already verified, unknown user, non-admin `403`, and `422` when `emailVerified` is sent in an update

## 8. Panel

- [x] 8.1 Add `emailVerificationPending` to the auth store, map `EMAIL_NOT_VERIFIED` in `http.ts`, and add a router guard modelled on the password-expiry guard that opens `/verify-email` with the `redirect` query, and verify unit tests for the guard (pending, not pending, join-link redirect kept)
- [x] 8.2 Add the verification screen (code entry as one box per digit that submits on the last digit, resend, sign out, request on entry except right after registration, `429` ignored, return to the requested page) and verify component tests for each of those behaviours and the `EMAIL_CODE_INVALID` message
- [x] 8.3 Add the forgot-password and reset-password views and routes, the Forgot password link on the sign-in page gated by `passwordResetEnabled`, the live password rules on the reset form, and the success message on sign-in, and verify component tests for link hidden, same confirmation for any address, wrong code, policy violation and success
- [x] 8.4 Add the `emailVerificationRequired` switch and its explanatory text to a new Authentication tab (the renamed Passwords tab, which also takes the session lifetime from General), disabled while stored `mail.enabled` is `false` unless already on, and verify component tests for mail off, mail on, and stored-on-with-mail-off
- [x] 8.5 Add the Mark as verified action to the user detail screen for unverified users only, and verify component tests for unverified and verified users
- [x] 8.6 Add every new string to `en.ts` and `tr.ts` including the new error codes, and verify the locale parity test passes
- [x] 8.7 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/panel` and verify it passes

## 9. Release and documentation

- [x] 9.1 Add a changeset in `.changeset/` for `@abinest/contracts`, `@abinest/api` and `@abinest/panel` (minor) that describes the setting, the new endpoints and error codes, the `passwordResetEnabled` field, the migration that verifies every existing user, and that there is no new environment variable
- [x] 9.2 Update `abinest/docs` and verify the pages build with `pnpm build` in that repository: add `self-hosting/features/email-verification.md` (setting, mail requirement, codes, limits, admin action, password reset), update `self-hosting/requirements.md` (features table: verification and password reset need mail), update `self-hosting/upgrading.md` (every existing user becomes verified), and link from `self-hosting/features/password-policy.md` to the reset behaviour
- [x] 9.3 Run `pnpm exec turbo run lint typecheck test build` from the repository root and verify it passes, then run `openspec validate add-email-verification-password-reset --strict` and verify only the two pre-existing long-requirement warnings remain

## 10. Pull request

- [ ] 10.1 Commit the remaining work, push the branch, and open a pull request against `main`, with an English title and description that lists the `abinest/docs` pages changed
