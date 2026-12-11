# Proposal

## Why

Sign-in, registration and password change have no attempt limit, so a client can guess passwords or create accounts as fast as it can send requests. Each of these runs argon2 with 64 MiB of memory per call, and a burst can put the 512M API container under memory pressure. `RATE_LIMITED` already exists in the contracts and the panel locales, but these endpoints never return it. Tracks issue #43.

## What Changes

- Failed sign-ins are limited per account and IP, and separately per IP. Reaching the account limit starts a block that lasts the configured number of minutes. The per-IP limit uses a one-hour window.
- Registrations that reach password hashing are limited per IP per hour. Requests rejected by the earlier checks do not count.
- Failed password changes are limited per user, with the same block behaviour as sign-in.
- Failed sign-ins are also capped at 100 per account per hour across all addresses, and failed password changes at 100 per user per hour (OWASP ASVS 4.0.3, 2.2.1). The cap is fixed in code.
- Attempts are reserved before the password check and given back or cleared on success.
- At most 2 argon2 operations run at once in request handling. Further ones wait in a bounded queue and are rejected when it is full or the wait runs out.
- A rejected request gets `429`, `RATE_LIMITED` and `Retry-After`.
- Counters live in process memory, or in Redis when `REDIS_URL` is set. If Redis cannot be reached, the API counts in memory.
- The `security` settings group gains five limit fields, edited in a new section of Settings > Security with a lockout warning. They apply without a restart. There is no off switch.
- **BREAKING (upgrade behaviour):** the limits are on by default.

Non-goals: a global API rate limit, hiding whether an email is registered, turning registration off, new limits on the email verification and password reset code endpoints, and a setting for the number of proxy hops.

## Capabilities

### New Capabilities
- `auth-rate-limits`: attempt limits for sign-in, registration and password change, the argon2 concurrency cap, the `429` response, and the counter backends.

### Modified Capabilities
- `system-settings`: the `security` group gains the limit fields, with their defaults and ranges.
- `panel-system-settings`: the Security tab gains a sign-in protection section.

## Impact

- **Database:** five new fields in the JSON value of the `security` row in `system_settings`. No Prisma schema change, no migration and no backfill: a stored row without them resolves to the defaults. The delta specs state this.
- **`@abinest/contracts`:** five fields on the `security` group.
- **`@abinest/api`:** auth service, every request-time argon2 call, the exception filter, a new rate limit module, an optional Redis client, a new key purpose derived from `APP_SECRET`.
- **`@abinest/panel`:** one settings section and `en` and `tr` texts. The sign-in and registration screens already translate `RATE_LIMITED`.
- **Docs:** pages in `abinest/docs` for the new settings and the proxy requirement.
- **Versioning:** a changeset for `@abinest/contracts`, `@abinest/api` and `@abinest/panel`.
- **Design:** required, with a diagram of the attempt flow.
