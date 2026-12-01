# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
