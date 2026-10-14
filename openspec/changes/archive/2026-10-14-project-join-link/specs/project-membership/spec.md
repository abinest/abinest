# Spec Delta

## MODIFIED Requirements

### Requirement: Creator is the first admin member
Creating a project MUST create exactly one membership, for the caller, with membership role `ADMIN`. The membership role set MUST be `ADMIN` and `MEMBER`. The system MUST NOT expose an operation that removes a member or creates a membership except by creating a project or by accepting a valid join token. Accepting a valid join token MUST be the only way to add a new `MEMBER` membership. A membership admin MUST be able to change an existing member's role to `ADMIN` or `MEMBER`. Changing the only remaining `ADMIN` to `MEMBER` MUST be rejected with `409` and `PROJECT_LAST_ADMIN` and MUST leave that role unchanged. A target user who is not a member MUST produce `404` and `MEMBERSHIP_NOT_FOUND`. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`. A request without a valid session MUST be rejected with `401`. A caller MUST have at most one membership on a given project.

#### Scenario: Creator membership
- **WHEN** a user creates a project
- **THEN** that user is the only member and their membership role is `ADMIN`

#### Scenario: No member assignment API
- **WHEN** a client looks for an operation that removes a member or creates a membership without creating a project or accepting a join token
- **THEN** no such operation exists

#### Scenario: Admin changes a membership role
- **WHEN** a membership admin sets an existing member's role to `ADMIN` or to `MEMBER` while another `ADMIN` remains
- **THEN** that membership has the requested role

#### Scenario: Last admin stays
- **WHEN** a membership admin changes the only `ADMIN` membership to `MEMBER`
- **THEN** the system responds with `409` and `PROJECT_LAST_ADMIN` and that membership stays `ADMIN`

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
