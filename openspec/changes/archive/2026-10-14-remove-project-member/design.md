# Design

## Context

The member list and role change live in `ProjectsService`. Admin writes go through `findForCaller(..., { requireAdmin: true })`: if the project or the caller's membership is missing, `PROJECT_NOT_FOUND`; if the role is `MEMBER`, `PROJECT_INSUFFICIENT_ROLE`. Demoting a role locks the `memberships` rows of the last `ADMIN` with `FOR UPDATE` and returns `PROJECT_LAST_ADMIN`. `Timesheet.userId` is not a foreign key to membership; the week read only selects the projects of the caller's current memberships. Accepting a join creates a `MEMBER` row if there is no membership. See proposal.md and `specs/project-membership/spec.md`.

## Goals / Non-Goals

**Goals:**

- Removal uses the existing admin gate and the row lock used in role changes.
- Only the membership row is deleted. Time entries, entry titles, tokens and the notification path stay unchanged.

**Non-Goals:**

- Self-removal, deleting an `ADMIN` row, deleting or archiving time records.
- Notifying the removed person.

## Decisions

### Endpoint

`DELETE /projects/:slug/members/:userId`. No body. Success is `204`. A session is required. `findForCaller` requires admin; the platform role does not open this gate.

The target is locked inside a transaction, then deleted:

1. `SELECT id FROM "memberships" WHERE "projectId" = ? AND "userId" = ? FOR UPDATE`
2. If there is no row, `404` `MEMBERSHIP_NOT_FOUND`.
3. If `role` is `ADMIN`, `409` `PROJECT_ADMIN_NOT_REMOVABLE`, and `delete` is not called. The caller's own id also takes this branch; there is no separate code.
4. Otherwise, `membership.delete` runs only with the `projectId_userId` key.

`PROJECT_ADMIN_NOT_REMOVABLE` is `409` in the contract. `PROJECT_LAST_ADMIN` stays with role demotion. While there are two admins, one still cannot remove the other; first the target is changed to `MEMBER` with `PATCH`.

Alternative: return `403` `PROJECT_INSUFFICIENT_ROLE` when removing an `ADMIN`. The caller has enough authority; the target is protected. `409` stays in the same family as the role conflict.

Alternative: `findUnique` without a lock, then `delete`. A concurrent role promotion could delete an `ADMIN` row. The `FOR UPDATE` in role demotion prevents this.

### Data

No Prisma schema or migration. `onDelete` does not link membership to the time table; the delete code calls neither `timesheet` nor `joinToken`. `ProjectNotifier.memberJoined` is not called. The accept path stays the same: an active token opens a single new `MEMBER` row for a user whose membership was removed. The week read stays behind the membership filter, so old durations come back when membership returns.

### Panel

`ProjectMembersView` adds the same confirmation pattern as project delete (`NPopconfirm`) to the member table. The button appears only on rows where `row.role === "MEMBER"`. Confirming calls `DELETE` through `projectsApi`. The button stays busy until it finishes. Errors stay in the table flow as `NText` with `errors.<code>`. Success uses `useMessage().success` and names the removal, and invalidates the member query. The screen stays open.

`en.ts` and `tr.ts`: `errors.PROJECT_ADMIN_NOT_REMOVABLE`, the removal, confirmation and success keys.

### Bruno

`bruno/projects/remove-member.bru`: `DELETE {{baseUrl}}/projects/{{projectSlug}}/members/{{memberUserId}}`, bearer `{{accessToken}}`, no body, `204`.

## Risks / Trade-offs

- [The removed person's hours no longer appear in the weekly grid] → The rows stay. When membership returns through an active token, the current week read selects them again. There is no separate report in this change.
- [If the list is stale, a `MEMBER` row may now be `ADMIN`] → The button checks the loaded role. The locked delete returns `PROJECT_ADMIN_NOT_REMOVABLE` and the row stays.
- [Rollback does not restore membership] → Since the schema does not change, rollback only removes the endpoint and the button. A removed membership is regained by joining with a token again.

## Migration Plan

No schema step. The API and panel ship together. The old panel does not call the new endpoint. A new panel on an old API would not find this path; shipping together closes that gap. Rollback does not run a migration.
