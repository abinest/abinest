# Design

## Context

The schema has `User`; it does not have `Project` or membership. The global JWT guard returns `401` for unauthenticated requests. `@Roles` applies to the platform `User.role`, and `ADMIN` satisfies a `USER` requirement in the hierarchy. Project authorization cannot be tied to this guard: a platform admin who is not a member does not see the project. The list contract is `createCursorQuerySchema` and `buildCursorPage` (`limit + 1`, cursor `id`). The panel uses Naive UI, TanStack Query and `errors.<ErrorCode>` i18n. The user list follows the `apps/api/src/users/` and `apps/panel/src/views/users/` pattern. Because the default URI versioning is `1`, the endpoints live under `/api/v1`. See proposal.md and `specs/project-membership/spec.md`.

## Goals / Non-Goals

**Goals:**

- A project and its membership are written in a single transaction. The slug race is broken by a unique index.
- The membership check stays separate from the platform `@Roles` guard.
- The `MEMBER` behavior, though not assigned in this slice, is verified in service tests by writing the row directly.

**Non-Goals:**

- Invitations, member list, role change, channels.
- Adding a new slug library.

## Decisions

### Schema

`MembershipRole`: `ADMIN` | `MEMBER`.

`Project`: `id` cuid, `name`, `slug` `@unique`, `description` nullable, `createdAt`, `updatedAt`. Table `projects`.

`Membership`: `id` cuid, `projectId`, `userId`, `role`, timestamps. `@@unique([projectId, userId])`, `@@index([userId])`. Membership is `onDelete: Cascade` when the project or the user is deleted. Table `memberships`.

The reverse relation on `User` exists only for Prisma.

Alternative: only `ownerId`. A second ownership model would open up with invitations; rejected.

### Slug

A pure function in `apps/api/src/projects/slug.ts`. Turkish letters are transliterated (`çğışöü` and their uppercase forms), the rest of the text is lowercased, anything outside `[a-z0-9]` becomes a dash, repeated and edge dashes are removed, and the base is cut to 48 characters. An empty result becomes `project`. `İş Takibi` → `is-takibi`.

On create and on name update, the transaction reads the base and the `base-<number>` matches and picks the first free candidate. The project's own slug is not counted as a collision. If the write hits the unique `slug` index, the candidate is retried with the next suffix. If the upper limit is exceeded, the operation fails. A description-only update does not change the slug. When the address changes, the panel goes to the new slug.

Alternative: the `slugify` package. A single map does not justify a dependency.

### Authorization

`GET /projects/:slug`, `PATCH` and `DELETE` read the project and the caller's membership row by slug. If the project does not exist or the caller has no row, it returns `PROJECT_NOT_FOUND` (`404`). For `PATCH` and `DELETE`, if a row exists and the role is not `ADMIN`, it returns `PROJECT_INSUFFICIENT_ROLE` (`403`). The list is limited by `where: { memberships: { some: { userId } } }`. The caller comes from `@CurrentUser()`. The platform `@Roles` is not on this controller.

There is no HTTP path that creates a `MEMBER` row. The `403` scenario is set up in tests by writing a `MEMBER` membership with Prisma.

### Contract

`packages/contracts/src/projects/`. Project response: `id`, `name`, `description` (`string | null`), `slug`, `membershipRole` (`ADMIN` | `MEMBER`), `createdAt`, `updatedAt` (ISO). The list uses `createCursorPageSchema`. Sortable fields are `createdAt` and `name`. Default `createdAt desc`, then `id`. No filter.

The create body is `.strict()`: `name` (trimmed, 1–120), `description` (trimmed, at most 500, may be `null`, optional). An empty description is stored as `null`. A `slug` key returns `422` / `VALIDATION_FAILED`.

The update body is `.strict()` and requires at least one field: `name` and/or `description`. If the description is not sent, it stays. `null` or an empty string writes `null`.

Error codes are added to `errorCodeSchema`: `PROJECT_NOT_FOUND` `404`, `PROJECT_INSUFFICIENT_ROLE` `403`.

### API module

`apps/api/src/projects/` holds the controller, service, mapper and DTOs. `AppModule` imports it. The controller has no business rules. `POST /projects`, `GET /projects`, `GET /projects/:slug`, `PATCH /projects/:slug`, `DELETE /projects/:slug`. Delete returns `204`. Create writes the project and the `ADMIN` membership in the same transaction.

Bruno: create, list, get, update and delete under `bruno/projects/`. Uses `{{baseUrl}}` and `{{accessToken}}`.

Migrations are generated only with `pnpm --filter @abinest/api db:create-migration -- --name add-projects`. The migration is not applied.

### Panel

Routes are under the app shell, with `requiresAuth`: `projects`, `projects/new` and `projects/:slug`. `projects/new` comes before the `:slug` route. The slug `new` is reserved for the create address; `claimSlug` treats this base as taken and gives `new-2`. The sidebar entry is visible to every signed-in user; there is no platform admin condition.

List: a Naive UI table and a button to the create screen. The slug column label is `Slug`. The form lives at `/projects/new`. On success, `projects/:slug` opens. The project page shows the name, description, read-only slug (labeled `Slug`) and the membership role. For `ADMIN`, there is an edit form and delete; after delete, the page returns to the list. For `MEMBER`, there is no edit or delete. Server state is in TanStack Query. The error texts are `errors.PROJECT_NOT_FOUND` and `errors.PROJECT_INSUFFICIENT_ROLE` in `en` and `tr`.

## Risks / Trade-offs

- [Concurrent creates pick the same slug] → Unique index and retry with a suffix. Both succeed and the slugs are different.
- [A non-member and a missing slug return the same `404`] → Existence does not leak. The client cannot tell them apart; this is intentional.
- [`MEMBER` cannot be created through HTTP] → The `403` scenario is set up in tests by writing the row. The invitation later builds on top without breaking this rule.
- [The Turkish `I` / `ı` mapping is simplified for URLs] → Both become `i`. A readable address, not linguistic lowercasing.

## Migration Plan

1. Generate a create-only migration. Applying it and `db:push` are not part of this change.
2. Rollback: if the migration was not applied, revert the schema and module. If it was applied, a down migration is enough while the project tables are empty; no other table in this slice is linked to a project.

## Open Questions

None.
