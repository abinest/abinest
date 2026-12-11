# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/limit-email-code-attempts` from the latest `origin/main`. Verify: `git branch --show-current` prints that name.

## 2. Counter buckets

- [x] 2.1 Add `reservePasswordReset(email)` and `reserveEmailVerification(userId)` to `AuthThrottle`, each with one bucket of 10 attempts in a 24-hour window and no block, keyed `email-code-reset:{hmac(email)}` and `email-code-verify:{userId}`, with the numbers as constants beside the hourly cap. Reword `AuthAttempt`'s comments so they cover codes as well as passwords. Verify: `apps/api/test/rate-limit/auth-throttle.service.spec.ts` covers the eleventh attempt being rejected with a `Retry-After` near 24 hours, email case, no email or unkeyed hash in the reset key, the two purposes counted separately, and `succeed()` giving back one attempt.

## 3. Confirm flows

- [x] 3.1 In `AuthService.confirmPasswordReset`, reserve after `assertMailEnabled` and before the user lookup, and call `succeed()` only after the consuming transaction commits; leave the attempt counted on every other outcome, including a policy or hasher rejection. Verify: `apps/api/test/auth/password-reset.integration.spec.ts` covers the cap across two codes, the correct code rejected with `429` and the password unchanged, the unknown address reaching `429` after the same responses as a registered one, parallel guesses with 8 counted attempts, success leaving 9 counted, a policy rejection staying counted, and no count while mail is disabled; `password-reset.http.spec.ts` covers the `429` with `Retry-After`.
- [x] 3.2 In `AuthService.confirmEmailVerification`, reserve after `assertVerificationPending` and before `check`, and call `succeed()` only after the verifying transaction commits. Verify: `apps/api/test/auth/auth.service.spec.ts` covers the correct code rejected with `429` after 10 failed attempts across codes, the user staying pending, success giving back one attempt, no count for a `409`, and a reset cap not blocking verification; `email-verification.http.spec.ts` covers the `429` with `Retry-After`.
- [x] 3.3 Confirm `EmailCodeService` and the existing email code tests are unchanged and still pass. Verify: `pnpm exec turbo run lint typecheck test --filter=@abinest/api` passes.

## 4. Panel

- [x] 4.1 Add a `429` `RATE_LIMITED` case to `apps/panel/test/components/password-reset.test.ts` and `apps/panel/test/components/email-verification.test.ts`; change the views only if a test shows the translated message is missing or the form is cleared. Verify: the tests assert the translated too many requests message and that the entered email and passwords, or the code, stay in the form; `pnpm exec turbo run lint typecheck test --filter=@abinest/panel` passes.

## 5. Integration, changeset and docs

- [x] 5.1 Run lint, typecheck, tests and builds for the touched packages. Verify: `pnpm exec turbo run lint typecheck test build --filter=@abinest/api --filter=@abinest/panel` passes.
- [x] 5.2 Update the **Codes** bullet of the unreleased `.changeset/email-verification-password-reset.md`: at most 10 attempts per person and purpose in 24 hours across codes, a new code does not give them back, and the confirm endpoints then answer `429` with `RATE_LIMITED` and `Retry-After`, for unknown addresses too. Add no new changeset. Verify: the bullet states the cap and the `429`.
- [x] 5.3 Update `abinest/docs`: in `self-hosting/features/email-verification.md`, the **Wrong guesses** row of the code table, step 2 of the password reset steps, and the `RATE_LIMITED` row of the error table; in `self-hosting/features/sign-in-protection.md`, the fixed 10 per 24 hours email code cap next to the fixed 100 per hour caps. Verify: the pages are updated on a branch from `next` with a pull request, or an issue in `abinest/docs` lists them.

## 6. Pull request

- [x] 6.1 Commit the remaining work, push the branch, and open a pull request against `main` that closes #89. Verify: the pull request exists.
