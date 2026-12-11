# Design

## Context

`EmailCodeService` keeps one `email_codes` row per user and purpose. `check` increments `attempts` in one conditional update capped at 5, and `store` writes a new code with `attempts: 0` once the 60-second resend interval has passed. `AuthService.confirmPasswordReset` looks the user up by lowercased email and returns the same `EMAIL_CODE_INVALID` for unknown, `BOT` and wrong-code cases. `confirmEmailVerification` runs for a signed-in pending user only.

The sign-in limits added `AuthThrottle` over a `RateLimitStore` (memory, or Redis with a memory fallback). `consume(buckets)` is atomic across buckets, a bucket without `blockMs` is a fixed window from its first count, and `AuthAttempt.succeed()` refunds the buckets without `blockMs`. `AppException.retryAfterSeconds` becomes the `Retry-After` header. Account keys use HMAC-SHA-256 of the lowercased email under `deriveKey("rate-limit")`.

## Goals / Non-Goals

**Goals:** the behaviour in the delta specs, reusing `AuthThrottle` and its store without changing their interfaces.

**Non-Goals:** changing `EmailCodeService` or the `email_codes` table, counting code requests, and admin tooling to clear a count.

## Decisions

### The cross-code count lives in `AuthThrottle`, not in `email_codes`
Keeping `attempts` across codes, or adding a window column to the row, is the smaller-looking fix, but a row exists only for a registered account that asked for a code. An address without an account would never reach the limit and would keep getting `422`, while a registered one would get `429`, so the cap would reveal which addresses are registered. A counter keyed by the email hash, reserved before the lookup, behaves the same for every address, which is how the sign-in cap already treats unknown emails. It also needs no migration.

### Fixed 10 attempts per 24 hours, per purpose
Codes have 10^6 values, so the cap bounds the guessing odds directly: 10 a day is about 0.001% a day and 0.03% over 30 days, against about 19% today. An hourly window (10 an hour, 240 a day) still allows about 0.7% over 30 days. A real user reaches 10 only after locking two codes. The numbers are constants next to the sign-in cap and are not settings, so no admin value can weaken them. Reset and verification have separate buckets because their codes are separate and a verification can only be attempted from the user's own session.

| Use | Key | Limit | Window | Block |
|---|---|---|---|---|
| reset confirm | `email-code-reset:{hmac(email)}` | 10 | 24 hours | none |
| verification confirm | `email-code-verify:{userId}` | 10 | 24 hours | none |

### The window does not block
A fixed window from the first counted attempt, like the hourly caps, rather than a block that starts at the limit. A block would make the lockout last up to 48 hours from the first attempt without reducing the guessing odds.

### Reserve after the cheap checks, refund only after the code is used
`AuthThrottle` gains `reservePasswordReset(email)` and `reserveEmailVerification(userId)`, which return the existing `AuthAttempt`. Reset reserves after `assertMailEnabled` and before the user lookup; verification reserves after `assertVerificationPending` and before `check`. `succeed()` is called only after the transaction that consumes the code commits, so a correct code with a password that breaks the policy keeps its count, matching the code's own attempt count. A `429` from `PasswordHasher` in reset confirm comes after the code was compared, so it is not released either.

Clearing the count on success was rejected for the same reason as the sign-in cap: the owner confirming a code must not reset the budget of someone guessing in parallel.

### Panel stays as it is
Both screens show `messageFor(error)` and keep the form for any error other than `EMAIL_CODE_INVALID`, so `RATE_LIMITED` already shows the translated too many requests message. A message that names the waiting time was rejected for now; the generic one is what sign-in shows too.

### Flow

```mermaid
flowchart TD
  A[POST reset/confirm] --> A1{mail enabled?}
  A1 -->|no| X1[422 MAIL_DISABLED, not counted]
  A1 -->|yes| B["AuthThrottle.reservePasswordReset(hmac(email))"]
  V[POST verification/email/confirm] --> V1{pending?}
  V1 -->|no| X2[409, not counted]
  V1 -->|yes| C["AuthThrottle.reserveEmailVerification(userId)"]
  B --> D{bucket full?}
  C --> D
  D -->|yes| R[429 RATE_LIMITED + Retry-After<br/>code not compared]
  D -->|reserved| E["EmailCodeService.check<br/>(5 per code, unchanged)"]
  E -->|unknown, BOT, wrong, locked| I[422 EMAIL_CODE_INVALID<br/>count kept]
  E -->|correct| P[reset only: password policy, hash]
  P -->|policy or hasher rejects| K[422 or 429, count kept]
  P --> T[transaction: consume code + write]
  T -->|committed| S[attempt.succeed: give back this attempt]
  D -.-> M[(Redis, or memory<br/>when unset or down)]
```

## Risks / Trade-offs

- Anyone who knows an address can use up its reset attempts and block the owner's password reset for up to 24 hours, and keep doing so. → Accepted, as for the sign-in cap; the owner can still sign in with the password, and verification can only be attempted from the owner's session.
- Memory counters reset on restart and are per replica, so without Redis a restart gives the attempts back. The stack runs one replica; the same holds for the sign-in limits.
- Changing `APP_SECRET` resets the reset counts, and it also invalidates every stored code.
- The panel's message says to slow down while the wait can be close to a day. → The response carries `Retry-After`; a clearer message can follow without an API change.
- `AuthAttempt` and its comments speak of passwords; they now cover codes too. → Update the wording in the same change.

## Migration Plan

No database change. The cap applies right after the upgrade, and the features it covers are unreleased. Rollback is deploying the previous image; leftover Redis keys expire within 24 hours.

## Testing

Bucket keys, the limit and the window are unit tests of `AuthThrottle` with the memory store. The flows are HTTP tests in `password-reset.http.spec.ts` and `email-verification.http.spec.ts`: the cap across two codes, the unknown address, parallel guesses, success giving back one attempt, the policy rejection, and no count for the `422 MAIL_DISABLED` and `409` cases. Panel component tests cover a `429` on both screens.

## Manual verification

- With mail on (Mailpit), request a reset, enter 5 wrong codes, request a new code, enter 5 more: the next attempt shows the too many requests message and keeps the form.
- The same on the verification screen for a pending user.
