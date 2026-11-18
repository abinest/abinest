# Tasks

## 1. Contract

- [x] 1.1 Add `PROJECT_ADMIN_NOT_REMOVABLE` to `packages/contracts/src/errors/error-code.ts` and set its default status to `409`. Add this code to the `defaultStatusForCode` expectation in `apps/api/src/projects/projects.service.spec.ts`. Verify that `pnpm --filter @abinest/contracts typecheck` and `pnpm --filter @abinest/api test -- projects.service.spec.ts` pass.

## 2. API

- [x] 2.1 Add `removeMember` to `ProjectsService`. After `findForCaller(..., { requireAdmin: true })`, lock the target row with `projectId` and `userId` using `FOR UPDATE` in a transaction. If there is no row, `MEMBERSHIP_NOT_FOUND`; if the role is `ADMIN`, `PROJECT_ADMIN_NOT_REMOVABLE` and no `delete`; otherwise only `membership.delete` with `projectId_userId`. Do not call `timesheet`, `joinToken` or `memberJoined`. Add `membership.delete` to the `join-tokens.service.spec.ts` mock and verify: a `MEMBER` is deleted; an `ADMIN` and the caller's own id stop with `409`; a missing member gives `404`; a `MEMBER` caller gets `403`; a non-member caller gets `404`; `memberJoined` is not called on a successful delete. Verify that `pnpm --filter @abinest/api test -- join-tokens.service.spec.ts` passes.
- [x] 2.2 Add `DELETE :slug/members/:userId` to `ProjectsController` with `@HttpCode(204)`, no body, calling `removeMember`. Verify in `apps/api/src/projects/projects.controller.ts` that these decorators are present.
- [x] 2.3 Add `bruno/projects/remove-member.bru`: `DELETE {{baseUrl}}/projects/{{projectSlug}}/members/{{memberUserId}}`, bearer `{{accessToken}}`, no body, expected status `204`. Verify that the file contains these three variables and the `204` expectation.

## 3. Panel

- [x] 3.1 Make `projectsApi.removeMember` call `DELETE /projects/:slug/members/:userId`, using the existing `http.delete` pattern that expects no body. Verify that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 3.2 Add `errors.PROJECT_ADMIN_NOT_REMOVABLE`, the removal label, the confirmation text and the success text to `en.ts` and `tr.ts`. Verify that these keys exist in both files.
- [x] 3.3 In the `ProjectMembersView` member table, add removal with `NPopconfirm` only on rows where `role === "MEMBER"`. The button stays busy until it finishes. On success, `useMessage().success` names the removal and the member query is invalidated. Errors are `NText` in the table flow using `messageFor`. There is no button on `ADMIN` rows. Verify that `pnpm --filter @abinest/panel typecheck` passes and that the template does not bind removal to an `ADMIN` row.

## 4. Verification

- [x] 4.1 Verify that `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/api typecheck` and `pnpm --filter @abinest/panel typecheck` pass.
- [ ] 4.2 Try the members screen in the browser: on a `MEMBER` row there is a removal with confirmation; after confirming, the row disappears from the list and a success message appears; there is no removal on an `ADMIN` row.
