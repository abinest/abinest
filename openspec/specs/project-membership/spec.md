# project-membership Specification

## Purpose

Defines how a signed-in user creates a project, gets a read-only slug, and lists, opens, updates and deletes the project according to their membership role.

## Requirements

### Requirement: Authenticated user creates a project
Any authenticated caller MUST be able to create a project, whether their platform role is `USER` or `ADMIN`, unless the access setting restricts project creation to platform admins. The body MUST include a name and MAY include a description. The name MUST be a trimmed string of 1 to 120 characters. A description, when present, MUST be a trimmed string of at most 500 characters or `null`. An empty description MUST be stored as `null`. A missing name, a blank name, or a value outside those limits MUST be rejected with `422` and `VALIDATION_FAILED`. A body that includes `slug` MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT create a project. A request without a valid session MUST be rejected with `401` and MUST NOT create a project. A successful create MUST return the new project, including its id, name, description, slug, the caller's membership role, and creation and update times.

#### Scenario: User creates a project
- **WHEN** `access.projectCreation` is `everyone` and an authenticated user submits a name and an optional description
- **THEN** the system creates the project and returns it with a generated slug and membership role `ADMIN`

#### Scenario: Platform admin creates a project
- **WHEN** an authenticated caller whose platform role is `ADMIN` submits a valid name
- **THEN** the system creates the project for that caller

#### Scenario: Invalid name
- **WHEN** an authenticated user submits a missing, blank, or over-length name
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not create a project

#### Scenario: Client sends a slug
- **WHEN** an authenticated user includes `slug` in the create body
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not create a project

#### Scenario: Missing session
- **WHEN** a create request has no valid session
- **THEN** the system responds with `401` and does not create a project

### Requirement: Slug is generated from the name
On create, the system MUST generate a slug from the name and MUST NOT accept a client-supplied slug. The slug MUST be lowercase, URL-safe, and unique across all projects. When an update changes the name, the system MUST generate a new slug from that name with the same rules, ignoring the project's current slug when detecting collisions. A description-only update MUST leave the slug unchanged. Turkish characters in the name MUST be transliterated, so `İş Takibi` produces `is-takibi`. A second project whose name produces the same base slug MUST receive the next free suffix `-2`, `-3`, and so on. A name that produces no slug characters MUST still receive a unique slug that starts with `project`. The slug `new` is reserved for the panel create screen, so a name that slugifies to `new` MUST receive `new-2` when that suffix is free. Two concurrent creates that would produce the same base slug MUST both succeed and MUST persist two different slugs.

#### Scenario: Name becomes a slug
- **WHEN** a user creates a project named `İş Takibi`
- **THEN** the stored slug is `is-takibi`

#### Scenario: Reserved create slug
- **WHEN** a user creates a project whose name slugifies to `new` and `new-2` is free
- **THEN** the stored slug is `new-2`

#### Scenario: Colliding names
- **WHEN** a user creates a second project whose name also slugifies to `is-takibi`
- **THEN** the second project's slug is `is-takibi-2` and the first slug stays `is-takibi`

#### Scenario: Rename updates the slug
- **WHEN** a membership admin changes the project name to `Yeni Ad` and `yeni-ad` is free
- **THEN** the stored slug becomes `yeni-ad`

#### Scenario: Description-only update keeps the slug
- **WHEN** a membership admin updates only the description
- **THEN** the slug stays the slug assigned before the update

#### Scenario: Concurrent creates
- **WHEN** two creates that slugify to the same base run at the same time
- **THEN** both succeed and the stored slugs differ

### Requirement: Creator is the first admin member
Creating a project MUST create exactly one membership, for the caller, with membership role `ADMIN`. The membership role set MUST be `ADMIN` and `MEMBER`. The system MUST NOT expose an operation that creates a membership except by creating a project or by accepting a valid join token. Accepting a valid join token MUST be the only way to add a new `MEMBER` membership. A membership admin MUST be able to change an existing member's role to `ADMIN` or `MEMBER`. Changing the only remaining `ADMIN` to `MEMBER` MUST be rejected with `409` and `PROJECT_LAST_ADMIN` and MUST leave that role unchanged. A target user who is not a member MUST produce `404` and `MEMBERSHIP_NOT_FOUND`. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`. A request without a valid session MUST be rejected with `401`. A caller MUST have at most one membership on a given project.

#### Scenario: Creator membership
- **WHEN** a user creates a project
- **THEN** that user is the only member and their membership role is `ADMIN`

#### Scenario: No member assignment API
- **WHEN** a client looks for an operation that creates a membership without creating a project or accepting a join token
- **THEN** no such operation exists

#### Scenario: Admin changes a membership role
- **WHEN** a membership admin sets an existing member's role to `ADMIN` or to `MEMBER` while another `ADMIN` remains
- **THEN** that membership has the requested role

#### Scenario: Last admin stays
- **WHEN** a membership admin changes the only `ADMIN` membership to `MEMBER`
- **THEN** the system responds with `409` and `PROJECT_LAST_ADMIN` and that membership stays `ADMIN`

### Requirement: Membership admin removes a member
A caller whose membership role is `ADMIN` MUST be able to remove another user's membership on that project when the target membership role is `MEMBER`. A successful remove MUST delete that membership, MUST respond with `204`, and MUST NOT delete the project, that user's timesheet rows on the project, the project's shared timesheet entries, or its join tokens. A successful remove MUST NOT write a notification. After a successful remove, the former member's project list MUST NOT include that project, and a read of that slug by the former member MUST produce `404` and `PROJECT_NOT_FOUND`. A later acceptance of an active join token by that user MUST create one new `MEMBER` membership. That user's existing timesheet rows on the project MUST remain, and a following week read after the new membership exists MUST include those durations.

Removing a membership whose role is `ADMIN` MUST be rejected with `409` and `PROJECT_ADMIN_NOT_REMOVABLE` and MUST leave that membership unchanged, including when the caller targets their own membership. A target user who is not a member MUST produce `404` and `MEMBERSHIP_NOT_FOUND` and MUST NOT delete anything. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE` and MUST NOT delete a membership. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND` and MUST NOT delete a membership. A request without a valid session MUST be rejected with `401` and MUST NOT delete a membership.

#### Scenario: Admin removes a member
- **WHEN** a membership admin removes a user whose membership role is `MEMBER`
- **THEN** the system responds with `204` and that user no longer has a membership on the project

#### Scenario: Demote then remove
- **WHEN** a membership admin changes another admin's role to `MEMBER` and then removes that user
- **THEN** that user's membership is gone and the caller's `ADMIN` membership remains

#### Scenario: Removed member loses access
- **WHEN** a former member lists projects or reads the project slug after their `MEMBER` membership was removed
- **THEN** the project is absent from the list and the slug request responds with `404` and `PROJECT_NOT_FOUND`

#### Scenario: Timesheets and tokens stay
- **WHEN** a membership admin removes a `MEMBER` who has timesheet rows on that project and the project has join tokens
- **THEN** those timesheet rows, the shared entries, and the join tokens remain

#### Scenario: Removed member can rejoin
- **WHEN** a user whose `MEMBER` membership was removed accepts an active join token for that project
- **THEN** that user has one `MEMBER` membership again and a following week read includes the timesheet durations that existed before the removal

#### Scenario: Admin cannot be removed
- **WHEN** a membership admin removes a user whose membership role is `ADMIN`
- **THEN** the system responds with `409` and `PROJECT_ADMIN_NOT_REMOVABLE` and that membership stays `ADMIN`

#### Scenario: Admin cannot remove self
- **WHEN** a membership admin removes their own user id
- **THEN** the system responds with `409` and `PROJECT_ADMIN_NOT_REMOVABLE` and their membership stays

#### Scenario: Missing member
- **WHEN** a membership admin removes a user who has no membership on that project
- **THEN** the system responds with `404` and `MEMBERSHIP_NOT_FOUND` and no membership is deleted

#### Scenario: Member cannot remove
- **WHEN** a caller whose membership role is `MEMBER` removes another member
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and that membership stays

#### Scenario: Outsider cannot remove
- **WHEN** an authenticated user who is not a member removes a user from a project
- **THEN** the system responds with `404` and `PROJECT_NOT_FOUND` and no membership is deleted

#### Scenario: Missing session
- **WHEN** a remove request has no valid session
- **THEN** the system responds with `401` and does not delete a membership

### Requirement: Caller lists only member projects
The system MUST return a cursor page of projects for which the caller has a membership. Each item MUST include id, name, description, slug, the caller's membership role, and creation and update times. The page MUST use the shared cursor envelope (`data`, `nextCursor`, `hasMore`). The caller MUST be able to sort by creation time or name. The default order MUST be creation time descending. Projects the caller does not belong to MUST NOT appear. A request without a valid session MUST be rejected with `401`.

#### Scenario: Own projects
- **WHEN** an authenticated user requests the project list
- **THEN** every returned project has a membership for that user, and each item includes that membership role and the project slug

#### Scenario: Another user's project is absent
- **WHEN** a user requests the project list and another user owns a project the caller has not joined
- **THEN** that project is not in the page

#### Scenario: First page
- **WHEN** an authenticated user requests the list with a limit and no cursor
- **THEN** the system returns at most that many projects, a `nextCursor` when more rows exist, and `hasMore` reflecting that

### Requirement: Member reads a project by slug
The system MUST return the same project shape when the caller is a member and the slug exists. A slug that does not exist MUST produce `404` and `PROJECT_NOT_FOUND`. A slug that exists but for which the caller has no membership MUST also produce `404` and `PROJECT_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member opens the project
- **WHEN** a member requests the project by its slug
- **THEN** the system returns that project and the caller's membership role

#### Scenario: Unknown slug
- **WHEN** an authenticated user requests a slug that belongs to no project
- **THEN** the system responds with `404` and `PROJECT_NOT_FOUND`

#### Scenario: Non-member
- **WHEN** an authenticated user requests the slug of a project they do not belong to
- **THEN** the system responds with `404` and `PROJECT_NOT_FOUND`

### Requirement: Membership admin updates name and description
A caller whose membership role is `ADMIN` MUST be able to change the project's name, description, or both. A name change MUST replace the slug with one generated from the new name. A description-only update MUST NOT change the slug. The update MUST NOT change the membership. The name and description limits MUST match create. A body with neither name nor description, or a body that includes `slug`, MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT change the project. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE` and the project MUST stay unchanged. A missing slug, or a slug the caller does not belong to, MUST produce `404` and `PROJECT_NOT_FOUND`. A successful update MUST return the updated project. An omitted description MUST leave the stored description unchanged. A `null` or blank description MUST store `null`.

#### Scenario: Rename
- **WHEN** a membership admin updates only the name to `Yeni Ad` and `yeni-ad` is free
- **THEN** the stored name becomes `Yeni Ad`, the slug becomes `yeni-ad`, and the response is the updated project

#### Scenario: Clear description
- **WHEN** a membership admin sends `description: null` and does not send a name
- **THEN** the stored description becomes `null`, the name stays the same, and the slug stays the same

#### Scenario: Empty update
- **WHEN** a membership admin submits a body that includes neither name nor description
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not change the project

#### Scenario: Member cannot update
- **WHEN** a caller whose membership role is `MEMBER` updates the project
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and the project stays unchanged

#### Scenario: Outsider cannot update
- **WHEN** an authenticated user who is not a member updates a project slug
- **THEN** the system responds with `404` and `PROJECT_NOT_FOUND` and the project stays unchanged

### Requirement: Membership admin deletes a project
A caller whose membership role is `ADMIN` MUST be able to delete the project by slug. A successful delete MUST remove the project, its memberships, and its join tokens, and MUST respond with `204`. A later read of that slug by the former member MUST produce `404` and `PROJECT_NOT_FOUND`. A later accept of a token that belonged to the deleted project MUST NOT create a membership. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE` and the project MUST remain. A missing slug, or a slug the caller does not belong to, MUST produce `404` and `PROJECT_NOT_FOUND` and MUST NOT delete anything.

#### Scenario: Admin deletes
- **WHEN** a membership admin deletes the project by slug
- **THEN** the system responds with `204` and a later read of that slug returns `404` and `PROJECT_NOT_FOUND`

#### Scenario: Deleted project token cannot join
- **WHEN** an authenticated user accepts a join token after a membership admin has deleted that project
- **THEN** the system does not create a membership

#### Scenario: Member cannot delete
- **WHEN** a caller whose membership role is `MEMBER` deletes the project
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and the project still exists

#### Scenario: Outsider cannot delete
- **WHEN** an authenticated user who is not a member deletes a project slug
- **THEN** the system responds with `404` and `PROJECT_NOT_FOUND` and the project still exists

### Requirement: Platform admin is not an implicit member
A caller whose platform role is `ADMIN` MUST follow the same membership rules as any other caller. Platform role MUST NOT add a project to their list, MUST NOT allow them to read, update, or delete a project they have not joined, MUST NOT allow them to create, list, or revoke join tokens for a project they have not joined, and MUST NOT bypass `PROJECT_NOT_FOUND` or `PROJECT_INSUFFICIENT_ROLE`. Holding a valid join token MUST still allow that caller to accept it the same way any other authenticated user can.

#### Scenario: Platform admin does not see someone else's project
- **WHEN** a platform admin requests the list or the slug of a project they have not joined
- **THEN** the project is absent from the list and the slug request responds with `404` and `PROJECT_NOT_FOUND`

#### Scenario: Platform admin cannot manage someone else's tokens
- **WHEN** a platform admin who has not joined a project creates, lists, or revokes its join tokens
- **THEN** the system responds with `404` and `PROJECT_NOT_FOUND`

### Requirement: Panel lists and opens projects
The panel MUST show a projects navigation entry to every signed-in user. The list screen MUST list that user's projects and MUST NOT contain the create form. Creating a project MUST happen on `/projects/new`. After a successful create, the panel MUST open `/projects/:slug` for the returned slug. The list and the project screen MUST show the slug with the label `Slug`. The project screen MUST show the name, description, read-only slug, and the caller's membership role. When that role is `ADMIN`, the screen MUST allow editing the name and description and MUST allow deleting the project. When that role is `MEMBER`, the screen MUST NOT offer edit or delete. After a successful delete, the panel MUST return to the project list. `PROJECT_NOT_FOUND` and `PROJECT_INSUFFICIENT_ROLE` MUST be shown with the translated message for that code.

#### Scenario: Signed-in user sees projects
- **WHEN** a signed-in user opens the app shell
- **THEN** the navigation includes projects and the list screen links to the create screen

#### Scenario: Create screen is separate
- **WHEN** a signed-in user opens the project list
- **THEN** the list does not show the create form and offers a way to open `/projects/new`

#### Scenario: Create lands on the project
- **WHEN** a signed-in user creates a project from `/projects/new`
- **THEN** the panel opens `/projects/:slug` using the slug from the create response

#### Scenario: Admin can edit and delete
- **WHEN** a signed-in membership admin opens the project screen
- **THEN** the screen shows the read-only slug labeled `Slug` and offers name and description editing and delete

#### Scenario: Rename opens the new slug
- **WHEN** a membership admin renames the project and the update response has a different slug
- **THEN** the panel opens `/projects/:slug` using that slug

#### Scenario: Member cannot edit or delete
- **WHEN** a signed-in user whose membership role is `MEMBER` opens the project screen
- **THEN** the screen does not offer edit or delete

#### Scenario: Delete returns to the list
- **WHEN** a membership admin deletes the project from the project screen
- **THEN** the panel shows the project list

### Requirement: Project creation follows the access setting
When the resolved `access.projectCreation` is `admins`, a create request from a caller whose platform role is not `ADMIN` MUST be rejected with `403` and `PROJECT_CREATION_RESTRICTED` and MUST NOT create a project. The setting MUST apply to the next request without a restart. It MUST NOT change existing projects, memberships or membership roles.

#### Scenario: User blocked
- **WHEN** `access.projectCreation` is `admins` and a caller whose platform role is `USER` creates a project
- **THEN** the system responds with `403` and `PROJECT_CREATION_RESTRICTED` and no project is created

#### Scenario: Platform admin allowed
- **WHEN** `access.projectCreation` is `admins` and a caller whose platform role is `ADMIN` creates a project
- **THEN** the system creates the project for that caller

#### Scenario: Existing projects untouched
- **WHEN** an admin patches `access` with `projectCreation` `admins`
- **THEN** every existing project keeps its memberships and roles, and its admins can still edit it and create join links

### Requirement: The panel hides project creation from users who cannot create projects
When the public `access.projectCreation` is `admins` and the signed-in user's platform role is not `ADMIN`, the project list MUST NOT offer project creation, and opening `/projects/new` MUST show the project list. A failed create MUST show the translated message for `PROJECT_CREATION_RESTRICTED`.

#### Scenario: Project list for a user
- **WHEN** `access.projectCreation` is `admins` and a signed-in `USER` opens the project list
- **THEN** the list offers no way to create a project

#### Scenario: Direct create address
- **WHEN** `access.projectCreation` is `admins` and a signed-in `USER` opens `/projects/new`
- **THEN** the panel shows the project list

#### Scenario: Admin keeps creation
- **WHEN** `access.projectCreation` is `admins` and a signed-in platform `ADMIN` opens the project list
- **THEN** the list offers project creation
