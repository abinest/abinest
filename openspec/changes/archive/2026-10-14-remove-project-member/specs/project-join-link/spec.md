# Spec Delta

## MODIFIED Requirements

### Requirement: Panel manages tokens from the project list
The project list MUST show an action that opens `/projects/:slug/members` on each row whose membership role is `ADMIN`. A row whose membership role is `MEMBER` MUST NOT show that action. The members screen MUST list each member's email and membership role, and MUST list every join token with its join URL, expiry or unlimited state, and status. The join URL MUST contain the raw token and MUST open `/join/:token`. The screen MUST let a membership admin create a token by choosing one of `unlimited`, `30d`, `7d`, `1d`, and `1h`, and MUST let them revoke an active token. The screen MUST let a membership admin change a listed member's role to `ADMIN` or `MEMBER`. The control that starts that change MUST stay busy until it settles. Failure MUST show the translated error for that code, including `PROJECT_LAST_ADMIN`. Success MUST confirm the role change. The screen MUST offer removal only on a listed row whose membership role is `MEMBER`, and only after the admin confirms. The control that starts that removal MUST stay busy until it settles. A listed row whose membership role is `ADMIN` MUST NOT offer removal. Failure of that removal MUST show the translated error for that code, including `PROJECT_ADMIN_NOT_REMOVABLE` and `MEMBERSHIP_NOT_FOUND`, in the members list flow. Success MUST confirm the removal and MUST drop that row from the list. A signed-in user whose membership role is `MEMBER` who opens the members screen MUST see the translated `PROJECT_INSUFFICIENT_ROLE` message and MUST NOT be offered create, revoke, or removal. `PROJECT_NOT_FOUND`, `PROJECT_INSUFFICIENT_ROLE`, `JOIN_TOKEN_NOT_FOUND`, `JOIN_TOKEN_INACTIVE`, `PROJECT_ADMIN_NOT_REMOVABLE`, and `MEMBERSHIP_NOT_FOUND` MUST be shown with the translated message for that code.

#### Scenario: Admin opens members from the list
- **WHEN** a signed-in membership admin uses the project list action
- **THEN** the panel opens `/projects/:slug/members` for that project

#### Scenario: Member row has no members action
- **WHEN** a signed-in user whose membership role is `MEMBER` views the project list
- **THEN** that row does not offer the members screen

#### Scenario: Members screen shows people and links
- **WHEN** a membership admin opens the members screen
- **THEN** the screen lists member emails and roles, and lists each token's join URL and status

#### Scenario: Admin changes a role from the list
- **WHEN** a membership admin changes a listed member's role
- **THEN** the role control stays busy until the change settles and a success message names the role change

#### Scenario: Admin removes a member from the list
- **WHEN** a membership admin confirms removal on a listed row whose role is `MEMBER`
- **THEN** that control stays busy until the removal settles, a success message names the removal, and that row leaves the list

#### Scenario: Admin row has no remove action
- **WHEN** a membership admin views a listed row whose role is `ADMIN`
- **THEN** that row does not offer removal

#### Scenario: Remove failure stays on the members screen
- **WHEN** a removal fails with `PROJECT_ADMIN_NOT_REMOVABLE` or `MEMBERSHIP_NOT_FOUND`
- **THEN** the members screen shows the translated message for that code in the list flow and no floating error appears

#### Scenario: Member cannot manage tokens
- **WHEN** a signed-in user whose membership role is `MEMBER` opens `/projects/:slug/members`
- **THEN** the screen shows the translated `PROJECT_INSUFFICIENT_ROLE` message and does not offer create, revoke, or removal
