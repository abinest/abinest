# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-password-policy` from the current HEAD and verify `git branch --show-current` prints it

## 2. Contracts

- [x] 2.1 Add the `passwordPolicy` group to `SYSTEM_SETTINGS` (fields, ranges, defaults, no secrets) and add the five complexity fields to `publicSettingsSchema`; verify contracts unit tests cover defaults, out-of-range values, `expiryDays: null` and that `historyCount` and `expiryDays` are absent from the public shape
- [x] 2.2 Add `evaluatePasswordPolicy(rules, password)` returning the failed ids `minLength | uppercase | lowercase | digit | symbol`; verify unit tests cover each rule, Unicode letter case, symbols versus whitespace and the default rules
- [x] 2.3 Add error codes `AUTH_PASSWORD_EXPIRED` (403) and `PASSWORD_POLICY_VIOLATION` (422) and add optional nullable `passwordExpiresAt` to `publicUserSchema`; verify the contracts typecheck and the status mapping test pass

## 3. Database

- [x] 3.1 Add `User.passwordChangedAt` and the `PasswordHistory` model (`password_histories`, cascade on user, `@@index([userId, createdAt])`) to the Prisma schema and create the migration with `pnpm --filter @abinest/api db:create-migration`; verify the migration SQL matches the `password-policy` storage requirement and `prisma validate` and `prisma-lint` pass (applying the migration is left to the user, per `.claude/rules/api.md`)

## 4. API

- [x] 4.1 Make `SessionService.authenticate` return `passwordExpired` (from `passwordChangedAt` and the `passwordPolicy` group) and add the `@AllowExpiredPassword()` decorator; verify unit tests cover expired, not expired, `expiryDays` null and a shortened limit
- [x] 4.2 Make `SessionGuard` reject with `AUTH_PASSWORD_EXPIRED` unless the handler is marked, mark `GET /auth/me` and `POST /auth/change-password`, and keep `sid` uncleared; verify e2e tests cover a blocked endpoint, both allowed endpoints, `PATCH /auth/me` blocked and logout still working
- [x] 4.3 Make `RoomsGateway` refuse an expired user at the handshake and disconnect them in the periodic re-check without sliding idle expiry; verify gateway tests cover refusal, the re-check drop and reconnect after a change
- [x] 4.4 Apply the policy in `AuthService.register` and `changePassword`: complexity check through `evaluatePasswordPolicy`, history check against the `historyCount` newest rows, `PASSWORD_POLICY_VIOLATION` with one field error per failed rule, and a transaction that writes the hash, `passwordChangedAt` and the history row and prunes to 24; verify tests cover failed rules, history windows, `historyCount` 0, history recorded while off, pruning, check order and the bootstrap admin
- [x] 4.5 Return `passwordExpiresAt` for the caller from `me`, login and register only; verify tests cover a value, `null` and its absence on other-user payloads
- [x] 4.6 Wire `passwordPolicy` into the settings and public settings endpoints; verify e2e tests cover patch, partial write, `422` on bad values, runtime effect on the next registration and the public body

## 5. Panel

- [x] 5.1 Add the shared password rules checklist component and use it in `RegisterView` and the profile password form, including failed rules from `PASSWORD_POLICY_VIOLATION`; verify component tests cover live met and not met marks and the history rejection message
- [x] 5.2 Add the Passwords settings tab with the defaults, history off and never expires choices and the explanatory texts; verify component tests cover defaults with Save disabled and the `{ "expiryDays": null }` and `{ "historyCount": 0 }` payloads
- [x] 5.3 Add the forced password change route and screen, route to it from the router guard and from any `AUTH_PASSWORD_EXPIRED` response, and return to the requested page after success; verify tests cover the sign-in case, the mid-session case and the redirect back
- [x] 5.4 Add the 7-day expiry warning with the remaining time and a link to the profile password form; verify tests cover 3 days, 8 days and `null`
- [x] 5.5 Add English and Turkish texts for every new string, including the two error codes; verify the locale parity test passes

## 6. Verification

- [x] 6.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts --filter=@abinest/api --filter=@abinest/panel` and verify it passes

## 7. Release and docs

- [x] 7.1 Add a changeset in `.changeset/` for `@abinest/contracts`, `@abinest/api` and `@abinest/panel` that describes the policy group, the new endpoints behaviour and error codes, the migration, and states that with the default `expiryDays` of 90 every existing user must change their password on the same day, 90 days after the upgrade; verify `pnpm changeset status` lists the three packages
- [x] 7.2 Update `abinest/docs` (or list the pages in the pull request when that repository is not available): the settings reference for `passwordPolicy`, the self-hosting upgrade notes for the 90 day default expiry and how to turn it off, and the error codes page; verify each page is named in the pull request description

## 8. Pull request

- [ ] 8.1 Commit the remaining work, push the branch, and open a pull request against `main` with the title and description written in English
