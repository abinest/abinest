# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-sign-in-rate-limits` from the latest `origin/main`. Verify: `git branch --show-current` prints that name.

## 2. Settings fields

- [x] 2.1 Add the five sign-in protection fields to the `security` group in `@abinest/contracts` with the defaults and ranges of the `system-settings` delta, update the settings tests and fixtures in the API and panel, and add no Prisma change. Verify: tests cover the defaults, each boundary, `null` and a stored row without the new fields; `pnpm exec turbo run lint typecheck test --filter=@abinest/contracts --filter=@abinest/api --filter=@abinest/panel` passes.

## 3. Counters

- [x] 3.1 Add the rate limit module to the API with the bucket store interface (`consume`, `refund`, `clear`), the bounded in-memory store, and a shared store test suite. Verify: tests cover the fixed window, the block starting at the limit, all-or-nothing rejection across two buckets, retry time, refund, clear, a changed limit and key eviction.
- [x] 3.2 Add the Redis store (one Lua script per operation, `abinest:ratelimit:` prefix, fast failure) and the wrapper that falls back to memory and warns once per outage. No Redis client is created without `REDIS_URL`. Verify: the shared suite passes against a local Redis with `REDIS_URL` set and is skipped without it; fallback and refund routing are tested with a failing fake client.
- [x] 3.3 Add the `rate-limit` key purpose and the throttle service that builds the keys (HMAC of the lowercased email, /64 for IPv6, IPv4 for mapped addresses) and reads the `security` group on every call. Verify: unit tests cover the account and hourly cap buckets, email case, no email or unkeyed hash in a key, IPv6 subnet, IPv4-mapped addresses, a missing IP and a changed setting.

## 4. Responses and hashing

- [ ] 4.1 Add `retryAfterSeconds` to `AppException` and set `Retry-After` in `AllExceptionsFilter`. Verify: a filter test shows the header is a whole number of at least 1 when set and absent otherwise.
- [ ] 4.2 Add `PasswordHasher` (2 running, 20 waiting, 5 s wait, `429` with retry 5) and route every request-time `argon2` call in `AuthService` and `PluginsService` through it; the seed keeps calling `argon2` directly. Verify: tests cover the concurrency cap, the full queue, the timeout and slot release after an error; no other request-time `argon2` import remains in `apps/api/src`.

## 5. Auth flows

- [ ] 5.1 Limit sign-in: reserve the pair, IP and account buckets before the user lookup, clear the pair and refund the IP and account on a verified password, refund all three on a hasher rejection. Verify: HTTP tests cover the `auth-rate-limits` sign-in scenarios, including parallel guesses, no argon2 call while blocked, and `Retry-After`.
- [ ] 5.2 Limit registration: reserve after the access, email and policy checks and before hashing, refund on a hasher rejection. Verify: HTTP tests cover the over-limit, rejected-input and parallel scenarios and that no user is created on `429`.
- [ ] 5.3 Limit password change: reserve the user and hourly cap buckets before verifying the current password, clear the user bucket and refund the cap on a verified one, refund both on a hasher rejection. Verify: tests cover the block, the hourly cap, clearing when the new password breaks the policy, and a second user being unaffected.

## 6. Panel

- [ ] 6.1 Add the sign-in protection section to the Security tab after the password policy, with its own form over `security`, the five fields, the lockout warning, save bar labels and `en` and `tr` texts. Verify: component tests cover the defaults, the warning, a partial patch and an out-of-range value; `pnpm exec turbo run lint typecheck test build --filter=@abinest/panel` passes.
- [ ] 6.2 Confirm the sign-in, registration, profile and expired password screens show the translated `RATE_LIMITED` message and keep their input. Verify: a component test for sign-in and registration with a `429` response.

## 7. Integration, changeset and docs

- [ ] 7.1 Run lint, typecheck, tests and builds for all touched packages. Verify: `pnpm exec turbo run lint typecheck test build` passes.
- [ ] 7.2 Add a changeset for `@abinest/contracts`, `@abinest/api` and `@abinest/panel` that names the new settings, their defaults, the `429` response and that the limits are on after the upgrade. Verify: the file exists in `.changeset/`.
- [ ] 7.3 Update `abinest/docs`: `self-hosting/docker-swarm.md` and `self-hosting/docker-compose.md` (proxy requirement, spoofing, shared addresses behind Swarm ingress or two proxies), `reference/environment-variables.md` (`REDIS_URL` also holds the counters), `self-hosting/upgrading.md` (limits on by default, and a rollback resets the security settings to defaults until saved again), and the settings, defaults, ranges and the fixed 100 per hour account cap on a new `self-hosting/features/sign-in-protection.md`. Verify: the pages are updated, or an issue in `abinest/docs` lists them.

## 8. Pull request

- [ ] 8.1 Commit the remaining work, push the branch, and open a pull request against `main` that closes #43. Verify: the pull request exists.
