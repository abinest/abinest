# Design

## Context

`AuthService` calls argon2 directly for register, login, password change, password history and password reset confirm; `PluginsService` hashes a random password for bot users. argon2 runs on the libuv thread pool, so by default at most 4 operations (about 256 MiB) run at once, in a 512M container shared with plugin workers. `main.ts` sets `trust proxy` to 1. Redis is optional, `ioredis` is already a dependency, and CI has no Redis service. Settings are read through `SystemSettingsService.get("security")`; in the panel each section of the Security tab owns its own form over that group. Server keys come from `AppConfigService.deriveKey(purpose)`.

## Goals / Non-Goals

**Goals:** the behaviour in the `auth-rate-limits` spec, with one code path for both counter backends.

**Non-Goals:** a general-purpose throttling decorator for all routes, a rate limit library, counters on code endpoints, a configurable proxy hop count.

## Decisions

### Limits are fields of the `security` group
They sit with the other sign-in settings and inherit validation, defaults for missing fields and the no-restart behaviour. A separate `signInProtection` group was rejected when the security settings were merged into one group.

### Account limit ranges follow OWASP
`maxFailedLogins`, `maxFailedPasswordChanges` (3 to 10) and `lockoutMinutes` (5 to 30) take the typical lockout threshold and duration of OWASP WSTG-ATHN-03. OWASP gives no number for the per-IP and registration limits, so those ranges are our own.

### A fixed hourly cap per account
The per-address limits leave guessing from many addresses unbounded. A second bucket per account caps it at 100 failures per hour, the number of OWASP ASVS 4.0.3 2.2.1. It is not a setting, so it cannot be raised past that number. Password change has its own cap bucket: sharing the sign-in one would stop a user whose account is under attack from changing the password.

### Own counter store instead of `@nestjs/throttler` or `rate-limiter-flexible`
The limits need an atomic check across several keys, a block that starts at the limit, and a partial refund on success. A guard-based library runs before the checks that registration must pass first, and cannot express the refund. The store is small: `consume(buckets)`, `refund(ticket)`, `clear(key)`.

A bucket is `{ key, limit, windowMs, blockMs? }`. `consume` rejects when any bucket's count has reached its limit, without touching any bucket. Otherwise it increments all of them; the first increment sets the expiry to `windowMs`, and reaching `limit` on a bucket with `blockMs` resets the expiry to `blockMs`. The limit is read at each call and only the count is stored, so a changed limit applies at once.

| Use | Key | Window | Block |
|---|---|---|---|
| sign-in pair | `login:{hmac(email)}:{ip}` | `lockoutMinutes` | `lockoutMinutes` |
| sign-in IP | `login-ip:{ip}` | 1 hour | none |
| sign-in account cap (100) | `login-account:{hmac(email)}` | 1 hour | none |
| registration | `register-ip:{ip}` | 1 hour | none |
| password change | `password:{userId}` | `lockoutMinutes` | `lockoutMinutes` |
| password change cap (100) | `password-hourly:{userId}` | 1 hour | none |

### Email keys are keyed hashes
`hmac(email)` is HMAC-SHA-256 under `deriveKey("rate-limit")`, a new `SecretPurpose`. A plain SHA-256 was rejected: anyone who can read Redis could test known addresses against the keys.

### Two backends and a fallback
- Memory: a `Map` with expiry timestamps, swept periodically, capped at a fixed number of keys with the oldest evicted first.
- Redis: one Lua script per operation, so multi-key consume is atomic. Keys are prefixed `abinest:ratelimit:`. The client disables the offline queue and uses a short command timeout so an outage fails fast.
- A wrapper uses Redis when configured and falls back to memory on error. The ticket records which store served it so a refund goes to the same one. The warning is logged once per outage.

Failing closed was rejected because a Redis outage would stop every sign-in; failing open was rejected because it removes the protection.

### `PasswordHasher` is the only request-time argon2 entry point
A provider wraps `argon2.hash` and `argon2.verify` with a semaphore (2 running, 20 waiting, 5 s wait) and throws `RATE_LIMITED` with a 5 s retry. `AuthService` and `PluginsService` use it; the seed does not. A cap of 2 bounds argon2 at about 128 MiB and leaves thread pool threads for file and image work. The slot is held per call, not per request.

### `Retry-After` travels on `AppException`
`AppException` gains an optional `retryAfterSeconds`, and `AllExceptionsFilter` sets the header from it.

### Flow

```mermaid
flowchart TD
  A[login / register / password change] --> B[cheap checks<br/>register only: access, email, policy]
  B --> C{AuthThrottle.consume<br/>reads the security group}
  C -->|a bucket is full| R[429 RATE_LIMITED + Retry-After]
  C -->|reserved| H{PasswordHasher slot}
  H -->|queue full or timed out| F[refund ticket] --> R
  H -->|slot| V[argon2]
  V -->|login or change: verified| S[clear pair or user bucket<br/>refund the hourly buckets]
  V -->|login or change: wrong| K[keep the count, 401]
  V -->|register: hashed| U[create user, keep the count]
  C -.-> M[(Redis, or memory<br/>when unset or down)]
```

## Risks / Trade-offs

- Without a proxy, `X-Forwarded-For` can be spoofed to avoid the IP limits. → State it in the self-hosting docs.
- The Swarm stack publishes the API port in ingress mode, so without a reverse proxy every client has the same address and the IP limits become instance-wide (by default 5 registrations and 50 failed sign-ins per hour). Two proxies in front have the same effect. → State it in the self-hosting docs; an admin can raise the limits.
- Anyone can lock an account out of sign-in for the rest of the hour with 100 failures, which takes 20 addresses at the default limit and 10 at the highest. Accepted as the price of bounding distributed guessing; a password reset does not lift it.
- Memory counters reset on restart and are per replica, and key eviction can drop a block. The stack runs one replica.
- Changing `APP_SECRET` changes the account keys, which resets the sign-in pair and account counters.
- Password history verifies up to 24 hashes one by one, so a busy server can reject a change halfway. Nothing is written in that case.
- Password reset confirm counts a code attempt before hashing, so a `429` from the hasher uses one of the code's attempts.
- An admin can be locked out by low values. → Ranges, the warning, and a block of at most 30 minutes.

## Migration Plan

No database change. The limits are active with their defaults after the upgrade; the changeset says so. Rollback is deploying the previous image: leftover Redis keys expire on their own, and the previous `security` schema rejects a row that holds the new fields, so it falls back to the defaults for that whole group until the row is saved again.

## Testing

Store behaviour is one test suite run against the memory store, and against Redis only when `REDIS_URL` is set, as the database integration tests do with `DATABASE_URL`. Fallback is tested with a failing fake client.

## Manual verification

- Fail sign-in 5 times and see the too many requests message on the sign-in screen.
- The sign-in protection section on Settings > Security and its warning, in both languages and both themes.
