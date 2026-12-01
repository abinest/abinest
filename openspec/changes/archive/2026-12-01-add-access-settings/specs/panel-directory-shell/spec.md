# Spec Delta

## MODIFIED Requirements

### Requirement: Panel route guides setup until a workspace room exists

When the panel route's directory read succeeds and no active workspace room exists, the content frame MUST show a setup guide in the active locale and MUST NOT show a welcome card. The guide MUST offer one current step. When the directory has no project, that step MUST be a project form with a name and an optional description, for every signed-in user who can create projects. When the public `access.projectCreation` is `admins` and the user's platform role is not `ADMIN`, that step MUST instead explain that they need an invitation to a project and MUST NOT show a write form. A successful project create MUST stay on the panel route, include the new project in the directory, and advance the guide to the workspace step for that project. It MUST NOT open the project screen. When the caller is membership `ADMIN` of a project in the directory, the guide MUST target the first such project in directory order. When that project has no workspace, the step MUST be a workspace name form. A successful workspace create MUST stay on the panel route and advance the guide to the room step for that project's first workspace. When that project has a workspace, the step MUST be a room form with a name and a kind of `CHAT` or `ANNOUNCEMENT`, starting on `CHAT`. A successful room create MUST open `/rooms/:roomId` for the created room. A blank name MUST NOT be sent. Each invalid field MUST show a message in the active locale and MUST NOT send the request. A failed write MUST keep the current step and show the active-locale message for that error code. The submit control MUST stay busy until the write settles. When every project in the directory has membership role `MEMBER` for the caller, the guide MUST explain that a project admin has to add the workspace or room and MUST NOT show a write form.

#### Scenario: Empty directory asks for a project

- **WHEN** `access.projectCreation` is `everyone` and a signed-in user whose platform role is `USER` opens the panel route and the directory has no project
- **THEN** the guide shows the project form

#### Scenario: Restricted creation asks for an invitation

- **WHEN** `access.projectCreation` is `admins` and a signed-in user whose platform role is `USER` opens the panel route and the directory has no project
- **THEN** the guide explains that they need an invitation to a project and shows no write form

#### Scenario: Admin keeps the project form

- **WHEN** `access.projectCreation` is `admins` and a signed-in platform `ADMIN` opens the panel route and the directory has no project
- **THEN** the guide shows the project form

#### Scenario: Creating a project advances to the workspace step

- **WHEN** a signed-in user submits a valid project name from the guide
- **THEN** the panel stays on the panel route and the guide shows the workspace form for that project

#### Scenario: Creating the first room opens it

- **WHEN** a project admin submits a room name from the guide's room step
- **THEN** the panel opens `/rooms/:roomId` for the created room

#### Scenario: A member of an empty project sees no form

- **WHEN** a signed-in user whose only project membership is `MEMBER` opens the panel route and that project has no active workspace room
- **THEN** the guide does not show a write form

#### Scenario: Blank project name is not sent

- **WHEN** a signed-in user submits a blank project name from the guide
- **THEN** the name field shows a message in the active locale and no project is created
