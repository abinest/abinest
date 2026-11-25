# Design

## Context

`Project` and `Membership` exist. `ProjectsService.findForCaller` reads the project by slug: if there is no row or the caller has no membership, it returns `PROJECT_NOT_FOUND`; for a write that needs admin, if the role is `MEMBER`, it returns `PROJECT_INSUFFICIENT_ROLE`. The platform `@Roles` is not on this controller. `NotificationModule` is loaded only when `NOTIFICATION_ENABLED=true` and is `@Global`; when it is off, there is no `NotificationService`. `notify()` writes a row and then puts a job on BullMQ; a queue failure throws `NOTIFICATION_QUEUE_FAILED`. The panel has no notification screen. Sign-in returns through `?redirect=`; sign-up always goes to the panel, and the sign-up link on the sign-in page does not carry that query. See proposal.md and `specs/project-join-link/spec.md`.

## Goals / Non-Goals

**Goals:**

- Token creation, listing and revocation use the existing membership check.
- Acceptance writes the membership permanently before the notification. The membership stays even if notifications are off or the queue fails.
- The raw token appears again in the admin list.

**Non-Goals:**

- Email, member removal, role change, notification inbox.
- Hashing the token and showing the link only at creation time.

## Decisions

### Schema

`JoinToken`: `id` cuid, `projectId`, `token` `@unique`, `expiresAt` nullable, `revokedAt` nullable, `createdById`, `createdAt`. `@@index([projectId, createdAt])`. The token is `onDelete: Cascade` when the project is deleted. Table `join_tokens`. The `User` reverse relation exists only for Prisma.

The duration is not stored. `expiresAt` is computed at creation: `unlimited` → `null`; `1h` / `1d` / `7d` / `30d` → 1 hour, 24 hours, 7 days, 30 days. The status is derived on read: if `revokedAt` is set, `revoked`; otherwise, if `expiresAt <= now`, `expired`; otherwise `active`.

Alternative: store the duration in its own column. The list separates unlimited tokens with `expiresAt === null`; no column is needed.

### Token

`node:crypto` `randomBytes(32).toString("base64url")`. The value is stored in plain text. It is not written to the log. The admin list returns the same value; the panel builds the URL `{origin}/join/{token}`.

Alternative: store only a hash, like refresh tokens. The spec requires the link to be visible in the list again; the hash option is rejected.

### Endpoints

All require a session. Admin endpoints use `findForCaller(..., { requireAdmin: true })`.

- `GET /projects/:slug/members` — `{ data: [{ userId, email, name, role }] }`. `name` is `string | null`. No password. No cursor.
- `POST /projects/:slug/join-tokens` — `.strict()` body, `duration`: `unlimited | 30d | 7d | 1d | 1h`.
- `GET /projects/:slug/join-tokens` — `createdAt desc`. Item: `id`, `token`, `expiresAt` (ISO or `null`), `status`, `createdAt`.
- `POST /projects/:slug/join-tokens/:id/revoke` — writes `revokedAt` only when the token is `active`. If there is no record, `JOIN_TOKEN_NOT_FOUND`. If it is expired or already revoked, `JOIN_TOKEN_INACTIVE`.
- `GET /join-tokens/:token` — does not write a membership. If active, `{ projectName }`. If not, `JOIN_TOKEN_INACTIVE`. If it does not exist, `JOIN_TOKEN_NOT_FOUND`.
- `POST /join-tokens/:token/accept` — returns the project response (`slug`, `membershipRole`).

`JOIN_TOKEN_NOT_FOUND` is `404`, `JOIN_TOKEN_INACTIVE` is `409`. If the project has been deleted, its token row is gone too, so acceptance returns `JOIN_TOKEN_NOT_FOUND`.

Acceptance transaction: if the token is not active, nothing is written. If a membership exists, the project is returned without changing the role; if not, a `MEMBER` row is added. Two concurrent acceptances by the same user hit the `@@unique([projectId, userId])` violation, which is caught, and the existing membership counts as success. Two different users can both join with the same active token.

Alternative: make acceptance a `GET`. The address preview would then create a membership, so it is rejected.

### Notification

`ProjectsService` does not inject `NotificationService` directly. There is a `JoinNotifier` port. When `NOTIFICATION_ENABLED=true`, the application binds `NotificationJoinNotifier`, and since `NotificationModule` is already loaded, it calls `notify()`. When disabled, `DisabledJoinNotifier` writes nothing.

After the new `MEMBER` row is committed, one call is made for each `ADMIN` in the project. `type` is `project.member_joined`, the channel is only `in_app`, and `data` contains `projectSlug` and `joinedUserId`. `title` and `body` are English and include the project name and the joined user's email. Acceptance by someone who is already a member writes no notification. `NOTIFICATION_QUEUE_FAILED` is caught and logged, and the acceptance response stays successful. The row may already have been written before the queue; the membership is not rolled back.

Alternative: put the notification inside the membership transaction. A queue failure would then also remove the membership; the spec does not want that.

### Panel

`projects/:slug/members` (`project-members`) is under the shell and `requiresAuth`. `join/:token` (`project-join`) is outside the shell and opens without a session. The list action opens `project-members` only on rows where `membershipRole === ADMIN`.

The members screen has two tables: members (email, role) and tokens (join URL, expiry or unlimited, status). Role uses an `NSelect` and calls `PATCH /projects/:slug/members/:userId`. The body carries only `role`. The last `ADMIN` cannot be changed to `MEMBER` (`PROJECT_LAST_ADMIN`). Duration is an `NSelect`. Create, revoke and role change make the starting control busy; errors stay in the page flow as `errors.<code>`; success uses `useMessage().success` and names the action. The URL is shown in the row. Copying is not an API call.

On load, the join screen calls only `GET /join-tokens/:token`. This read does not require a session. An active token shows the project name. If there is a session, there is also a join control. Without a session, the screen says that sign-in or sign-up is needed, and when chosen it goes to that screen with `redirect`; the return target is the same `/join/:token` address. After acceptance, join opens `projects/:slug` and invalidates the project list. An invalid token does not offer a join control.

Sign-in and sign-up return to the `redirect` target if the `redirect` query is a relative path beginning with a single `/`. `//` and values with a scheme become `/`. The sign-up link on the sign-in page carries the current `redirect` query. Because sign-up always went to the panel until now, the return is also added to the sign-up screen.

Error texts are `errors.JOIN_TOKEN_NOT_FOUND` and `errors.JOIN_TOKEN_INACTIVE` in `en` and `tr`.

### Bruno

Under `bruno/projects/`: members, member role, join-token create, list, revoke. Under `bruno/join-tokens/`: preview and accept. `{{baseUrl}}` and `{{accessToken}}`.

## Risks / Trade-offs

- [The raw token stays in the database] → Only that project's admin can list it. It is not written to the log. A hash would break the list requirement.
- [The accept address and the API path carry the token] → That is the capability URL. Moving it into the API body would not remove the secret from the panel address.
- [The queue fails after the row is written] → The membership stays. The row may stay without `in_app` delivery. Since there is no inbox in this slice, the delivery is not visible.
- [`redirect` becomes an open redirect] → Only a relative path that starts with a single `/` is followed.
- [Deleting a project removes the token row] → Acceptance returns `JOIN_TOKEN_NOT_FOUND`. No membership is created.

## Migration Plan

1. The migration is generated only with `pnpm --filter @abinest/api db:create-migration -- --name add-join-tokens`. Applying it and `db:push` are not part of this change.
2. Rollback: if the migration was not applied, revert the schema and endpoints. If it was applied, a down migration is enough while `join_tokens` is empty. The membership table does not change in this slice.

## Open Questions

None.
