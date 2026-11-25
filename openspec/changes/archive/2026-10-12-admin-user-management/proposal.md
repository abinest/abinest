# Proposal

## Why

The system admin can sign in to the panel but cannot see users or change their roles. Registration always creates a `USER`; there is no HTTP path to grant or revoke `ADMIN`. The operator needs to list accounts and update names and roles. If the last admin is demoted, the platform locks itself out.

## What Changes

- Admin-only endpoints for listing users, reading a single user, and updating name/role are added. Responses do not include password hashes.
- Changing a user's role from `ADMIN` to `USER` returns `409` with `USER_LAST_ADMIN` if no `ADMIN` would remain after the operation. Name changes and promotion to `ADMIN` are not subject to this rule. Demoting yourself is allowed while another admin exists.
- The panel gets an admin-only user list and a detail/edit screen. The menu and route are visible only to `ADMIN`.
- Suspension, deletion, admin-created users, email or password changes and session revocation are outside this change. The Prisma schema does not change.

## Capabilities

### New Capabilities

- `admin-users`: the platform admin lists users, views them, and updates their name and role; rejection of demoting the last admin.

### Modified Capabilities

- None. `runtime-seed` creates the first admin at startup; user management requirements do not change.

## Impact

- `@abinest/contracts`: admin user list/update schemas and the `USER_LAST_ADMIN` error code (`409`).
- `apps/api`: new users module (`GET /api/v1/users`, `GET /api/v1/users/:id`, `PATCH /api/v1/users/:id`), `@Roles("ADMIN")`, Bruno collection.
- `apps/panel`: user list and detail views, role-based menu and route guard, `en` / `tr` error text.
- Register, login and `GET /auth/me` do not change. The role in an access token stays as it was until renewal or expiry; refresh already reads the role from the database.
