# Tasks

## 1. Contract

- [x] 1.1 Add the admin user schemas under `packages/contracts` and export them from the package index: the list query (sort by `createdAt` and `email`, optional `role` and `email` filters, cursor envelope) and the update body that requires at least one field (`name` trimmed 1–120 or `null`, `role`). The `publicUser` response must have no password hash field. Verify that `pnpm --filter @abinest/contracts typecheck` passes. Rejection of an empty body and acceptance of a valid body are verified in the 2.2 unit test.
- [x] 1.2 Add the `USER_LAST_ADMIN` code to `errorCodeSchema` and `DEFAULT_STATUS_BY_CODE` with `409`. In the API unit test, verify that `defaultStatusForCode("USER_LAST_ADMIN")` is `409`.

## 2. API

- [x] 2.1 Write the `apps/api/src/users/` module and connect it to `AppModule`. `GET /users`, `GET /users/:id` and `PATCH /users/:id` carry `@Roles("ADMIN")`. The list uses `limit + 1`, `buildCursorPage`, the cursor is `id`, an `id` tie-breaker after the sort field, and the default order is `createdAt desc`. The email filter is a case-insensitive substring. The response is a public user with ISO dates and no `passwordHash` selected. A missing id returns `USER_NOT_FOUND`. In the service unit test, verify the list filter, the missing record, and that the hash is not in the response.
- [x] 2.2 Perform the `ADMIN` → `USER` role update in a transaction: lock the `ADMIN` rows with `FOR UPDATE`; if no admin remains other than the target, throw `USER_LAST_ADMIN` and do not write. Demotion while another admin exists, promotion from `USER` to `ADMIN`, and a name-only update of the last admin must succeed. The update schema must reject an empty body and accept a body with a name or a role. Verify these cases with unit tests.
- [x] 2.3 Add list, get and update requests under `bruno/users/`. Verify that all three files use `{{baseUrl}}` and bearer `{{accessToken}}`, and that the bodies match the contract fields.

## 3. Panel

- [x] 3.1 Add `src/api/users.api.ts` and the query keys. Define the `/users` list and `/users/:id` detail routes with `requiresRole: "ADMIN"`. The guard redirects to the dashboard if the role is not sufficient. The sidebar item is visible only for an `ADMIN` session. The list loads more with the cursor; the detail updates name and role. Add the `USER_LAST_ADMIN` text to `en.ts` and `tr.ts`. If there is no table primitive, add a shadcn table. Verify that `pnpm --filter @abinest/panel typecheck` passes.

## 4. Verification

- [x] 4.1 Verify that `pnpm --filter @abinest/api test` and `pnpm --filter @abinest/api typecheck` pass.
