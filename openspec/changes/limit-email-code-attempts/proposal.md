# Proposal

## Why

An emailed code allows 5 attempts, but a new code can be requested every 60 seconds and each new code starts again at 0 attempts. Nothing limits attempts across codes, so one account gets about 7,200 guesses a day: with mail on, someone who knows only an email address has about a 0.7% chance a day, and about 19% over 30 days, of resetting that account's password. The same path lets someone who registered with another person's address mark it verified. Email verification and password reset are not in a release yet, so this should land before 0.2.0. Tracks issue #89.

## What Changes

- Code attempts are also counted per account and purpose, across all codes, in a 24-hour window that starts with the first counted attempt. When 10 attempts have been counted, further confirm requests for that purpose are rejected with `429`, `RATE_LIMITED` and `Retry-After` until the window ends, even with the correct code. The number and the window are fixed in code.
- Requesting a new code does not give back counted attempts. The limit of 5 attempts per code stays.
- A successful confirmation gives back only the attempt it used.
- Password reset counts by a keyed hash of the lowercased email, before the account is looked up, so an unknown address and a `BOT` account reach the limit the same way as a registered one. Email verification counts by user.
- The counts use the existing sign-in counter store: process memory, or Redis when `REDIS_URL` is set.
- The panel's reset and verification screens already show the translated `RATE_LIMITED` message and keep their input; tests confirm it.

Non-goals: limiting how many codes or reset emails are sent, a setting for the number or the window, a per-IP limit on the code endpoints, and a panel message that names the waiting time.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `auth-rate-limits`: a new limit on email code attempts per account and purpose, and the panel message on the reset and verification screens.
- `email-verification`: a new code no longer restores the attempts counted across codes, and the confirm endpoint can answer `429`.
- `password-reset`: the confirm endpoint can answer `429`, the same way for every address.

## Impact

- **Database:** no Prisma schema change, no migration and no data change. The counts are kept in Redis or process memory, like the sign-in counts.
- **`@abinest/api`:** `AuthThrottle` gains the email code buckets; `AuthService.confirmPasswordReset` and `AuthService.confirmEmailVerification` reserve an attempt before checking the code. `EmailCodeService` does not change.
- **`@abinest/panel`:** no code change expected; component tests for a `429` on the two screens.
- **`@abinest/contracts`:** no change.
- **Docs:** `self-hosting/features/email-verification.md` (attempt table, reset steps, error table) and `self-hosting/features/sign-in-protection.md` in `abinest/docs`.
- **Versioning:** the features are unreleased, so the pending `.changeset/email-verification-password-reset.md` is updated instead of adding a changeset.
- **Design:** required, with a diagram of the confirm flow.
