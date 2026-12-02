## Context

Password rules are hardcoded as `min(8).max(128)` in `registerSchema` and `changePasswordSchema` (`packages/contracts/src/auth/auth.schema.ts`). Settings live in `SYSTEM_SETTINGS` (`packages/contracts/src/system/settings.schema.ts`) with one `defineGroup` per group, and `GET /system/public` already publishes a picked subset of the `access` group. `SessionService.authenticate` loads the session with its user and is the single entry for the HTTP `SessionGuard` and the `RoomsGateway` handshake and periodic re-check. `/auth/logout` and `/auth/csrf` are `@Public()`; `/auth/me` and `/auth/change-password` are the only protected endpoints an expired user needs.

## Goals / Non-Goals

**Goals:**
- Admin-editable complexity, history and expiry without a restart.
- One rule evaluator shared by API and panel.
- Expiry enforced on HTTP and real-time without a stored flag.

**Non-Goals:**
- Lockout, failed sign-in limits, reset by email, admin-set passwords.
- History for passwords chosen before the upgrade, or a backfill.
- A per-user or per-role policy.

## Decisions

**Settings group, not an extension of `auth`.** `passwordPolicy` is its own `defineGroup` with its own panel tab. `auth` keeps session lifetime. Public settings pick only the five complexity fields, as `access` does today.

**Shared evaluator in contracts.** `evaluatePasswordPolicy(rules, password)` returns the failed ids of `minLength | uppercase | lowercase | digit | symbol`. `history` is not part of it, because it needs hashes and only the API can decide it. The fixed 8–128 limit stays in the Zod schemas of `registerSchema` and `changePasswordSchema`; the policy check runs in `AuthService` after the schema.

**Failed rules travel as field errors.** `PASSWORD_POLICY_VIOLATION` (422) uses the existing `problem.errors` list: one entry per failed rule with `path` `password` or `newPassword` and `message` set to the rule id. No new response member.

**Expiry is computed, never stored.** `authenticate()` reads `passwordChangedAt` from the user it already loads and returns `passwordExpired` next to `sessionId`. Changing `expiryDays` therefore takes effect on the next request, and `null` lifts the restriction for everyone with no sweep.

**Default-deny gate in the guard.** `SessionGuard` rejects with `AUTH_PASSWORD_EXPIRED` when `passwordExpired` is set, unless the handler carries `@AllowExpiredPassword()`. Only `GET /auth/me` and `POST /auth/change-password` carry it. A decorator that opts endpoints out, instead of a path list that opts them in, means a new endpoint is blocked until someone decides otherwise. The guard does not clear `sid` on this rejection.

**Real-time.** The handshake refuses an expired user. The periodic re-check, which uses `slideIdle: false`, disconnects when `passwordExpired` is set. `authenticate()` returning the flag instead of throwing is what keeps `/auth/me` reachable.

**History holds every chosen password, including the current one.** Registration and a successful change insert the new hash; the table is pruned to the 24 newest rows per user (the maximum `historyCount`) in the same transaction. The check compares the candidate against the `historyCount` newest rows with `argon2.verify`, so "last N" naturally includes the current password for anyone who chose it after the upgrade. Users from before the upgrade, and the bootstrap admin, have no rows and are not compared until their first change. This is accepted to avoid a backfill.

**Change order.** Verify `currentPassword` first (401), then the policy (422), then write hash, `passwordChangedAt` and the history row in one `prisma.$transaction`, then `revokeOthers`. Registration checks the policy after the email-in-use check, so rejected visitors learn nothing about accounts or rules.

**`passwordExpiresAt` on the caller only.** `publicUserSchema` gains an optional nullable `passwordExpiresAt`, filled only when the API maps the caller (`me`, login, register), following how `availability` is already self-only. Other-user DTOs omit it.

**Panel.** The auth store keeps `user.passwordExpiresAt`. The router guard sends a user with a past `passwordExpiresAt` to a `password-expired` route, and the HTTP client sends the same route when any response carries `AUTH_PASSWORD_EXPIRED`. That route reuses a shared rules checklist component, which the registration form, the profile password form and the forced screen all use. A banner in the shell shows the 7-day warning. After success the router returns to the stored redirect.

```mermaid
flowchart TD
  Req[HTTP request with sid] --> Guard[SessionGuard]
  Guard --> Auth["SessionService.authenticate<br/>loads session + user"]
  Auth --> Exp{"passwordExpired?<br/>passwordChangedAt + expiryDays"}
  Exp -- no --> Handler[Handler runs]
  Exp -- yes --> Allow{"@AllowExpiredPassword()?"}
  Allow -- yes: me, change-password --> Handler
  Allow -- no --> Deny["403 AUTH_PASSWORD_EXPIRED"]

  WS[Socket handshake / 60s re-check] --> Auth
  Auth --> WExp{"passwordExpired?"}
  WExp -- yes --> Drop[Refuse / disconnect]
  WExp -- no --> Keep[Keep connection]

  Change[POST /auth/change-password] --> Cur{current password ok?}
  Cur -- no --> E401[401 AUTH_INVALID_CREDENTIALS]
  Cur -- yes --> Pol["evaluatePasswordPolicy + history check"]
  Pol -- failed --> E422[422 PASSWORD_POLICY_VIOLATION]
  Pol -- ok --> Tx["transaction: hash, passwordChangedAt,<br/>history row, prune to 24"]
  Tx --> Rev[revokeOthers]
```

## Risks / Trade-offs

- **Everyone expires on the same day.** With the default of 90 days, all existing users hit the wall 90 days after the upgrade. Accepted by decision; the changeset and docs say so, and an admin can set `expiryDays` to `null` first.
- **Lowering `expiryDays` expires users at once.** This is the price of computing expiry on read. The settings tab says so.
- **Pre-upgrade passwords are not in history.** A user can reuse their old password once. Accepted to avoid a backfill; the settings tab says so.
- **argon2 cost on history.** Up to 24 verifications per change. Password changes are rare and the cost is bounded by the 24-row cap.
- **A new endpoint is blocked for expired users by default.** Intended; the only places that need the opt-out are listed above.

## Migration Plan

One Prisma migration, created with the API create-only migration script: add `users.passwordChangedAt` with a default of now, which stamps every existing row with the migration time, and create `password_histories`. No data backfill. Rollback is the reverse migration; the settings row is only written on first save and can stay.

## Open Questions

None.

## Manual verification

- Registration, profile and forced-change forms show the same rules and update as you type, in light and dark and in both languages.
- An expired user is sent to the forced screen from a deep link and returns to it after the change.
- The warning appears at 7 days, not at 8, and disappears after a change.
- Settings > Passwords shows the defaults on a fresh install and sends only changed fields.
