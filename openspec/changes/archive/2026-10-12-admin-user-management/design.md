# Design

## Context

`User.role` is `USER | ADMIN`. `RolesGuard` and `@Roles(...)` check the claim rank; `ADMIN` satisfies a `USER` requirement, and the reverse returns `403` / `AUTH_INSUFFICIENT_ROLE`. The global JWT guard returns `401` for unauthenticated requests. `GET /auth/me` and login drop `passwordHash` through `toPublicUser`. The list contract is `createCursorQuerySchema` / `buildCursorPage`, and the notification list uses `limit + 1`. The panel has no users route, role metadata or table component; errors are translated through `errors.<ErrorCode>`. See proposal.md.

## Goals / Non-Goals

**Goals:**

- Admin user list, detail and name/role update live in a single users module.
- Demoting the last admin fails with `USER_LAST_ADMIN`, even under a race between the count and the write.
- The panel menu and route hide the screen from non-admins; authorization stays enforced in the API.

**Non-Goals:**

- Revoking access tokens when a role is demoted. Refresh already reads the role from the database.
- Changes to the schema, migrations or `AuthService.register`.

## Decisions

### Separate users module

`apps/api/src/users/` holds the controller, service and DTOs. `AppModule` imports it. The controller has no business logic; Prisma is used only in the service. `@Roles("ADMIN")` is on all three routes.

Alternative: put the endpoints under `AuthController`. `auth/me` is about the caller; these endpoints manage someone else.

### Contract in `@abinest/contracts`

The new `users` schema repeats the `publicUserSchema` fields and builds the list query with `createCursorQuerySchema`. Sortable fields are `createdAt` and `email`. Filters: `role` (`USER` | `ADMIN`, optional) and `email` (optional substring). The update body requires at least one of `name` (trimmed, 1–120 or `null`) and `role`. `USER_LAST_ADMIN` maps to `409` in `errorCodeSchema` and `DEFAULT_STATUS_BY_CODE`.

Alternative: keep the DTOs only in the API. The panel builds its forms and queries from the same schema, so they are shared.

### List uses the same envelope as notifications

The service uses `take: limit + 1` and `buildCursorPage`. The cursor is the user `id`. `orderBy` adds `id` after the requested field so that equal `createdAt` values or emails do not make the page skip rows. The default order is `createdAt desc`, then `id`. The email filter is Prisma `contains` + `mode: insensitive`. The response maps to `publicUser` fields without selecting `passwordHash`; dates become ISO strings.

### Last-admin lock

A name-only update takes no lock. If a role is changing from `ADMIN` to `USER`, the update runs in a transaction: the `role = ADMIN` rows are locked with `FOR UPDATE`, the target row is read, and if zero admins remain other than the target, `AppException(ErrorCode.USER_LAST_ADMIN)` is thrown and nothing is written. If at least one remains, the role is updated. Two concurrent demotions wait on the same lock; the second one sees zero remaining admins.

Alternative: `count` first, then `update`. Two admins could demote each other at the same time.

### Panel

`/users` (list) and `/users/:id` (detail) use `meta.requiresAuth` and `meta.requiresRole: "ADMIN"`. If the session role is not sufficient, the guard redirects to the dashboard. The sidebar item is added when `user.role === "ADMIN"`. The list and detail call `src/api/users.api.ts` through TanStack Query; server data is not written to Pinia. The `USER_LAST_ADMIN` text is added to `en.ts` and `tr.ts`. If there is no table primitive, a shadcn table is added; pagination is "load more" through the cursor.

Bruno: list, get and update under `bruno/users/`.

## Risks / Trade-offs

- [A demoted admin's access token still carries the `ADMIN` claim until it expires] → Refresh issues the new role. This change does not revoke sessions.
- [The client hides the menu, but the API still enforces authorization] → A `USER` who opens the URL directly gets a guard redirect, and the API returns `403`.
- [`FOR UPDATE` locks all admin rows] → The number of admins is small. A name update does not take this lock.

## Migration Plan

1. The contract and error code ship first, then the API and panel together. The schema does not change, so there is no migration.
2. Rollback: removing the users module, the panel route and the error code is enough. Existing roles stay.

## Open Questions

None.
