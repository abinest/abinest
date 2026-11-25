# Proposal

## Why

A signed-in user can get into the panel but cannot open a project. The product describes work that revolves around a project and content that is visible only to members; the schema has no project or membership. Invitations, channels and chat will build on this foundation. The first slice is that a user can create a project and manage their own memberships.

## What Changes

- Any signed-in user can create a project. The name is required; the description is optional. The system generates the slug; the client cannot send one. When the name changes, the slug is regenerated. When only the description changes, the slug stays.
- The creator is the project's first member, with the `ADMIN` membership role. Membership roles are `ADMIN` and `MEMBER`. In this slice, nobody is assigned `MEMBER`.
- A user lists only the projects they belong to, opens one by slug, updates the name and description if their membership is `ADMIN`, and deletes the project. A non-member cannot see an existing project: the response is `404`, as if the project did not exist.
- The platform role `ADMIN` and the membership role `ADMIN` are separate. A platform admin who is not a member does not see or manage the project.
- The panel has a project list, a create screen and a project page for every signed-in user. Create is at `/projects/new`. The list does not carry the form. The slug `new` is reserved for the create address; a project that would get that slug receives `new-2`.
- Invitations, member management, role changes, channels and chat are outside this change.

## Capabilities

### New Capabilities

- `project-membership`: a signed-in user creates a project, the system generates the slug from the name, the slug is regenerated when the name changes, the creator gets the `ADMIN` membership, and a member lists, opens, updates and deletes.

### Modified Capabilities

- None. `admin-users` defines platform user management, and `runtime-seed` defines the first admin at startup. Neither changes the project membership requirements.

## Impact

- `@abinest/contracts`: project and membership schemas, cursor list, create/update bodies, project error codes.
- `apps/api`: Prisma `Project` and `Membership`, projects module (`POST /api/v1/projects`, `GET /api/v1/projects`, `GET /api/v1/projects/:slug`, `PATCH /api/v1/projects/:slug`, `DELETE /api/v1/projects/:slug`), Bruno collection.
- `apps/panel`: project list and project page, sidebar entry, `en` / `tr` texts. The panel uses Naive UI.
- Platform user management, auth and runtime seed do not change.
