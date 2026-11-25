# Tasks

## 1. Contract

- [x] 1.1 Add the project response, list query, and create/update bodies under `packages/contracts/src/projects/` and export them from the package index. The response carries `id`, `name`, `description` (`string | null`), `slug`, `membershipRole` (`ADMIN` | `MEMBER`), and ISO `createdAt` / `updatedAt`. The list sorts by `createdAt` and `name` with `createCursorQuerySchema`, has no filter schema, and the page is `createCursorPageSchema`. Create is `.strict()`: `name` trimmed 1–120, `description` trimmed at most 500 or `null`, optional. Update is `.strict()` and requires at least one of `name` or `description`. Verify that `pnpm --filter @abinest/contracts typecheck` passes. Rejection of the `slug` key and of an empty update is verified in the 3.2 unit test.
- [x] 1.2 Add `PROJECT_NOT_FOUND` (`404`) and `PROJECT_INSUFFICIENT_ROLE` (`403`) to `errorCodeSchema` and `DEFAULT_STATUS_BY_CODE`. In the API unit test, verify that the `defaultStatusForCode` values match these statuses.

## 2. Schema

- [x] 2.1 Add the `MembershipRole` (`ADMIN` | `MEMBER`), `Project` (`slug` unique, `description` nullable) and `Membership` (`@@unique([projectId, userId])`, `@@index([userId])`, `onDelete: Cascade` on project and user) models to `schema.prisma`. Connect the `User` reverse relation. The tables are `projects` and `memberships`. Generate the migration with `pnpm --filter @abinest/api db:create-migration -- --name add-projects`, and do not apply it. Verify in the generated SQL that both tables, the unique slug index and the unique membership pair are present.

## 3. API

- [x] 3.1 Write the dependency-free slug generation in `apps/api/src/projects/slug.ts`. `İş Takibi` → `is-takibi`; Turkish letters are transliterated, the base is cut to 48 characters, and an empty result becomes `project`. Verify these mappings with a unit test.
- [x] 3.2 Write the `apps/api/src/projects/` module and connect it to `AppModule`. `POST /projects` writes the project and the caller's `ADMIN` membership in the same transaction. The slug never comes from the client; on a collision use the `-2`, `-3` suffix, and retry on a unique index violation. Update does not change the slug. The list returns only the caller's memberships, using `limit + 1`, `buildCursorPage`, the cursor is the project `id`, and the default order is `createdAt desc`. `GET`, `PATCH` and `DELETE` use the slug. If the project or membership is missing, return `PROJECT_NOT_FOUND`; during `PATCH` / `DELETE`, if the role is `MEMBER`, return `PROJECT_INSUFFICIENT_ROLE` and leave the record unchanged. Delete returns `204` and deletes the memberships with it. A platform `ADMIN` who is not a member is not allowed into the list or into reads. The test Prisma writes the `MEMBER` row; there is no endpoint over HTTP that assigns `MEMBER`. Verify in the service unit test: create, slug collision, slug unchanged after rename, list isolation, `404` for an outsider, `403` for `MEMBER`, and `404` for a read after delete.
- [x] 3.3 Add create, list, get, update and delete requests under `bruno/projects/`. Verify that the files use `{{baseUrl}}` and bearer `{{accessToken}}`, that the create/update bodies have no `slug`, and that delete takes the slug in the path.

## 4. Panel

- [x] 4.1 Add `src/api/projects.api.ts` and the query keys. Define the `projects`, `projects/new` and `projects/:slug` routes under the shell with `requiresAuth`. `projects/new` comes before the slug route. The slug `new` is reserved. The sidebar projects entry is visible to every signed-in user. The list does not carry the create form; the form is on the `/projects/new` screen, and on success it opens `/projects/:slug` with the slug returned. The project page shows the name, description, read-only slug (labeled `Slug`) and the membership role. A name update regenerates the slug and the panel goes to the new slug. For role `ADMIN`, show edit and delete; after delete, return to the list. For role `MEMBER`, do not offer edit or delete. Add the `PROJECT_NOT_FOUND` and `PROJECT_INSUFFICIENT_ROLE` texts to `en.ts` and `tr.ts`. Verify that `pnpm --filter @abinest/panel typecheck` passes.

## 5. Verification

- [x] 5.1 Verify that `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/api typecheck` and `pnpm --filter @abinest/contracts typecheck` pass.
