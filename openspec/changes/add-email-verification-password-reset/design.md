# Design

## Context

- The expired-password gate is the template: `SessionService.authenticate` returns `passwordExpired`, the global `SessionGuard` throws `AUTH_PASSWORD_EXPIRED` unless the handler carries `@AllowExpiredPassword()`, `RoomsGateway` refuses the handshake and the periodic re-check, and the panel turns the error code into a single forced screen through the auth store and a router guard.
- `notifications.emailEnabled` already follows "cannot be switched on while mail is off, and only applies while mail is on" in `SystemSettingsService.assertNotificationsRule`.
- `MailService.sendTemplate` renders `.mjml` templates from `MailTemplateRegistry`. `MailService.send` throws `MAIL_DISABLED` while mail is off.
- The API has no rate-limiting library. `SessionService` only has `revokeOthers`. `PasswordHistory` and the policy helpers live in `AuthService`.
- `User.emailVerified` exists with default `false` and is already shown in the admin list and on the profile. The bootstrap admin and plugin personas already set it to `true`.

## Goals / Non-Goals

**Goals:**
- Reuse the expired-password mechanism so a new endpoint is blocked for a pending user without an extra step.
- Keep every limit (attempts, interval, single use) enforceable under parallel requests and across API instances, using the database only.
- Reveal nothing about registered addresses through the reset endpoints.

**Non-Goals:**
- Email address change, translated emails, an admin setting a user's password, a rate-limiting library, links in emails.

## Decisions

### D1: Effective requirement is computed per request, not stored
`pending = !user.emailVerified && auth.emailVerificationRequired && mail.enabled`, evaluated inside `SessionService.authenticate` from the in-memory settings snapshot. Both settings changes therefore apply on the next request and the next re-check, and "turning it off lifts the screen" needs no data change. Alternative: a stored `verificationRequiredAt` per user. Rejected: it needs a sweep when the setting flips and cannot lift on its own when mail is disabled.

### D2: A mark on handlers, mirroring the expired-password decorator
`@AllowUnverified()` sets metadata read by `SessionGuard`. Marked: `GET /auth/me`, `POST /auth/email-verification/resend`, `POST /auth/email-verification/confirm`. The guard checks pending first, then expired password, so a user fixes the address before the password. `RoomsGateway.handleConnection` and the re-check use the same `pending` flag. Alternative: a separate guard. Rejected: two guards would need an explicit order and each new endpoint would have two marks to think about.

### D3: One `EmailCode` row per user and purpose
`@@unique([userId, purpose])` makes "a new code replaces the previous one" an upsert and caps the table at two rows per user. `issuedAt` is explicit because an upsert does not move `createdAt`. No cleanup job is needed: rows die with the user and are overwritten by the next code.

Issuing, atomically and without raw SQL:
1. `updateMany` where `userId`, `purpose` and `issuedAt <= now - 60s`, setting the new hash, `expiresAt`, `attempts = 0`, `usedAt = null`, `issuedAt = now`.
2. If it updated a row, the code is issued.
3. Otherwise `create`. A unique violation (`P2002`) means a row exists and is younger than 60 seconds, so the request is "too soon".

Because the interval lives in the row, two API instances cannot both issue within 60 seconds.

### D4: Verifying a code is increment first, compare second
1. `updateMany` where `userId`, `purpose`, `usedAt = null`, `expiresAt > now`, `attempts < 5`, data `attempts: { increment: 1 }`. Zero rows means invalid, whatever the reason.
2. Compare the keyed hash in constant time.
3. On a match, `updateMany` where `usedAt = null` setting `usedAt = now`. Zero rows means another request won, so it is invalid.

The increment is atomic per row, so 20 parallel guesses cannot evaluate more than 5 times, and a correct code works once even when submitted twice at the same moment. A correct submission counts as an attempt, which is acceptable.

### D5: The code hash is an HMAC, not a bare hash
There are only 10^6 codes, so a plain SHA-256 of the code can be reversed instantly from a leaked table. The hash is `HMAC-SHA256(key, "userId:purpose:code")`, with `key` derived from the existing `JWT_ACCESS_SECRET` (the same secret the CSRF token already uses), so a stolen table alone is not enough. No new environment variable. Alternative: argon2. Rejected: slow per attempt and no stronger against 10^6 values once the key is known.

### D6: Reset confirm checks the code, then the policy, then commits
`confirm` runs D4 steps 1–2, then complexity and history rules, and only then runs one transaction that marks the code used (D4 step 3), updates `passwordHash` and `passwordChangedAt`, writes `PasswordHistory` (with pruning as change-password does), and sets `emailVerified`. A weak password therefore costs an attempt but not the code. Sessions are revoked after the commit through a new `SessionService.revokeAll(userId)`, which reuses the disconnect hook. The password-write logic is extracted from `changePassword` so the two paths share it.

### D7: The reset request never branches visibly
After `mail.enabled` is checked, every path returns `204`: lookup by lower-cased email, skip when missing or `BOT`, treat `P2002` from D3 as success, send the email in the background with the error logged and swallowed. The response does not wait for SMTP, so response time does not reveal an account. Accepted residual risk: one email per minute can be sent to a registered address by anyone who knows it.

### D8: Registration decides `emailVerified` once
`register` sets `emailVerified = !pending-would-apply` (that is, `true` unless verification is required), and when it is required, issues the code after the user and session exist. The send is not awaited for failure: the user is pending and the verification screen can resend.

### D9: The panel mirrors the expired-password flow
`auth.store` exposes `emailVerificationPending` from the self user, and `http.ts` maps `EMAIL_NOT_VERIFIED` to the same state. A router guard sends a pending user to `/verify-email?redirect=…`, which keeps a `/join/:token` target. The screen requests a code on entry unless the store marks that registration just sent one, and ignores `429`. Forgot and reset screens are public routes. The sign-in link depends on `passwordResetEnabled` from the public settings.

### D10: New error codes
`EMAIL_NOT_VERIFIED` (403), `EMAIL_CODE_INVALID` (422) and `EMAIL_VERIFICATION_NOT_REQUIRED` (409). The resend interval reuses `RATE_LIMITED` (429). Panel messages for each are added in both locales.

## Flows

```mermaid
sequenceDiagram
    participant P as Panel
    participant G as SessionGuard
    participant A as AuthService
    participant C as EmailCodeService
    participant D as Database
    participant M as MailService

    P->>A: POST /auth/register
    A->>D: create user (emailVerified = not required)
    A->>C: issue(EMAIL_VERIFICATION) when required
    C->>D: updateMany or create (60s rule)
    C-->>M: send code email (failure only logged)
    A-->>P: session, emailVerificationPending

    P->>G: any request
    G->>G: pending? (not verified, setting on, mail on)
    G-->>P: 403 EMAIL_NOT_VERIFIED unless @AllowUnverified

    P->>A: POST /auth/email-verification/confirm
    A->>C: verify(code)
    C->>D: increment attempts (atomic)
    C->>C: compare HMAC
    C->>D: set usedAt where null
    A->>D: emailVerified = true
    A-->>P: 200 user
```

```mermaid
sequenceDiagram
    participant V as Visitor
    participant A as AuthService
    participant C as EmailCodeService
    participant D as Database
    participant S as SessionService

    V->>A: POST /auth/password-reset/request
    A->>D: find user by email
    A->>C: issue(PASSWORD_RESET) if user and not BOT
    A-->>V: 204 (same for every address)

    V->>A: POST /auth/password-reset/confirm
    A->>C: verify code (attempt counted)
    A->>A: policy and history check
    A->>D: transaction: usedAt, password, history, emailVerified
    A->>S: revokeAll(userId)
    A-->>V: 204 (no session cookie)
```

## Risks / Trade-offs

- [Mail bombing of a known address, one per minute] → Accepted. Unknown addresses send nothing, and the interval is the only limit available without a rate-limiting library.
- [Response timing could still differ for unknown addresses] → Mail is sent in the background, and the remaining difference is one indexed lookup plus one write.
- [A failed registration email blocks resend for 60 seconds, because the row was already written] → Accepted. The screen explains the wait.
- [Turning verification on locks out existing unverified users who cannot receive mail] → Admins can mark users as verified, and turning the setting or mail off lifts the gate. The settings text states this.
- [A correct code costs one of 5 attempts] → Accepted. It keeps the increment atomic and simple.
- [HMAC key shares `JWT_ACCESS_SECRET`] → Rotating that secret invalidates open codes, which live 15 minutes. Acceptable.

## Migration Plan

One Prisma migration created through the API create-only migration script: it creates `EmailCodePurpose` and `email_codes`, then runs `UPDATE "users" SET "emailVerified" = true`. The backfill is a plain SQL statement inside the migration file, which the create-only script allows and the client API cannot express as a migration step. The column default stays `false`. Rollback: restore the previous release and leave the table; the extra table and the verified flags are harmless to old code. No new environment variable.

## Manual verification

- Register with verification on: the screen shows, the email arrives, a wrong code shows the message, the right code opens the app (and `/join/:token` when it was the target).
- Turn the setting off and on while signed in as an unverified user.
- Forgot password: same message for a known and an unknown address, reset screen with live rules, sign-in message after success.
- Both locales on the new screens.
