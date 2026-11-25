# Proposal

## Why

Project membership currently sits only with the person who created the project. The product describes someone else joining a project; email invitations and an inbox are outside this slice. A membership `ADMIN` creates a time-limited join link, sends the link themselves, and whoever joins with it becomes a `MEMBER`.

## What Changes

- A user with the membership role `ADMIN` creates one or more join tokens for a project. The duration is chosen when creating: unlimited, 30 days, 7 days, 1 day or 1 hour. The raw token is stored, and the same admin sees the link again later.
- The same token adds more than one person as a member until it is revoked or expires. Revoking does not delete the record. An expired or revoked token does not open a new membership.
- A signed-in user becomes a `MEMBER` with a valid token through the join action. Opening the address does not write a membership. A person who is already a member does not become one again. If there is no session, the person returns to the same page after sign-in or sign-up.
- A successful join writes an `in_app` notification record for each `ADMIN` in the project. No record is opened for the joining person. If the notification module is off or the queue cannot write, the membership stays. The panel has no notification inbox.
- In the project list, when the caller's role is `ADMIN`, the action column goes to the members screen. A `MEMBER` does not see this screen or token actions. Email, member removal and role change are not part of this change.

## Capabilities

### New Capabilities

- `project-join-link`: the membership admin creates, lists and revokes time-limited join tokens; a signed-in user becomes a `MEMBER` with a token; a join writes an in-app notification record for the admins.

### Modified Capabilities

- `project-membership`: the rule that the creator is the first and only `ADMIN` remains. The sentence forbidding `MEMBER` assignment is narrowed: accepting a join link can open a `MEMBER` membership. There is still no direct role assignment, member removal or role change. A platform admin who is not a member cannot manage tokens.

## Impact

- `@abinest/contracts`: join token schema, duration options, create and accept bodies, join error codes.
- `apps/api`: Prisma join token; create, list, revoke and accept in the projects (or join) module; membership writes; the `in_app` record via `NotificationService.notify`; Bruno collection. The migration is generated only with the create-only script.
- `apps/panel`: `/projects/:slug/members` and `/join/:token`, the list action column, `en` / `tr` texts. Write feedback follows the existing panel rule. No notification list screen is added.
- The behavior of `project-membership` creation, slug, list, read, update and delete does not change. `weekly-time-entry`, `admin-users`, `panel-feedback` and `runtime-seed` do not cover this behavior.
