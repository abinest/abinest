# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
