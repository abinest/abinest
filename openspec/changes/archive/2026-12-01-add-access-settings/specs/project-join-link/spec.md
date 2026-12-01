# Spec Delta

## ADDED Requirements

### Requirement: The join link limit caps every token's lifetime
A token's effective expiry MUST be the earlier of its stored expiry and its creation time plus the resolved `access.maxJoinLinkDuration`. With `unlimited`, it MUST equal the stored expiry. Status, preview, accept, registration and every token response MUST use the effective expiry, computed at request time. It MUST NOT be written to the database.

#### Scenario: Old unlimited token under a 7-day limit
- **WHEN** a token without expiry was created 10 days ago and `access.maxJoinLinkDuration` is `7d`
- **THEN** the token is listed with status `expired` and an expiry 7 days after its creation, and accepting it responds with `409` and `JOIN_TOKEN_INACTIVE`

#### Scenario: Recent token under a 7-day limit
- **WHEN** a token without expiry was created 2 days ago and `access.maxJoinLinkDuration` is `7d`
- **THEN** the token is active and its expiry is 7 days after its creation

#### Scenario: Shorter stored expiry wins
- **WHEN** a token was created with duration `1h` 30 minutes ago and `access.maxJoinLinkDuration` is `7d`
- **THEN** the token's expiry is 1 hour after its creation

### Requirement: Relaxing the limit restores only tokens it expired
When `access.maxJoinLinkDuration` is relaxed, a token whose stored expiry is still in the future and that has no revoke time MUST become active again. A revoked token and a token past its stored expiry MUST stay inactive.

#### Scenario: Limit relaxed
- **WHEN** a token without expiry was created 10 days ago, the limit was `7d`, and an admin sets `access.maxJoinLinkDuration` to `unlimited`
- **THEN** the token is active again

#### Scenario: Revoked token stays revoked
- **WHEN** a token was revoked and an admin relaxes `access.maxJoinLinkDuration`
- **THEN** the token keeps status `revoked`

## MODIFIED Requirements

### Requirement: Membership admin creates a join token
A caller whose membership role is `ADMIN` MUST be able to create a join token for a project. The body MUST include a duration of `unlimited`, `30d`, `7d`, `1d`, or `1h`. `unlimited` MUST store no expiry. `30d`, `7d`, `1d`, and `1h` MUST store an expiry 30 days, 7 days, 24 hours, and 1 hour after creation. A missing or unknown duration MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT create a token. A duration longer than the resolved `access.maxJoinLinkDuration`, where `unlimited` is the longest, MUST be rejected with `422` and `JOIN_LINK_DURATION_NOT_ALLOWED` and MUST NOT create a token. The caller MUST be able to create more than one active token on the same project. A successful create MUST return the token, including its raw token value, expiry, and active status. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE` and MUST NOT create a token. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Unlimited token
- **WHEN** `access.maxJoinLinkDuration` is `unlimited` and a membership admin creates a join token with duration `unlimited`
- **THEN** the system stores a token with no expiry and returns it as active, including the raw token value

#### Scenario: Timed token
- **WHEN** a membership admin creates a join token with duration `1h`
- **THEN** the stored expiry is 1 hour after creation and the returned token is active

#### Scenario: Second active token
- **WHEN** a membership admin creates a join token while another active token already exists on that project
- **THEN** both tokens remain active

#### Scenario: Invalid duration
- **WHEN** a membership admin submits a missing or unknown duration
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not create a token

#### Scenario: Duration above the limit
- **WHEN** `access.maxJoinLinkDuration` is `7d` and a membership admin creates a join token with duration `30d` or `unlimited`
- **THEN** the system responds with `422` and `JOIN_LINK_DURATION_NOT_ALLOWED` and does not create a token

#### Scenario: Duration at the limit
- **WHEN** `access.maxJoinLinkDuration` is `7d` and a membership admin creates a join token with duration `7d`
- **THEN** the system creates the token with an expiry 7 days after creation

#### Scenario: Member cannot create
- **WHEN** a caller whose membership role is `MEMBER` creates a join token
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and does not create a token

#### Scenario: Outsider cannot create
- **WHEN** an authenticated user who is not a member creates a join token for a project
- **THEN** the system responds with `404` and `PROJECT_NOT_FOUND` and does not create a token

### Requirement: Membership admin revokes an active token
A membership admin MUST be able to revoke an active join token. A successful revoke MUST keep the token in the list with status `revoked` and MUST NOT delete it. A later accept of that token MUST NOT create a membership. Revoking a token that is already expired or revoked MUST be rejected with `409` and `JOIN_TOKEN_INACTIVE` and MUST leave the token unchanged. A token that does not belong to that project MUST produce `404` and `JOIN_TOKEN_NOT_FOUND` and MUST NOT revoke anything. The system MUST NOT expose an operation that makes a revoked or expired token active again, except that relaxing `access.maxJoinLinkDuration` ends an expiry that only that limit caused. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Close an active token
- **WHEN** a membership admin revokes an active join token
- **THEN** the token remains listed with status `revoked`

#### Scenario: Revoked token cannot join
- **WHEN** an authenticated user accepts a token that a membership admin has revoked
- **THEN** the system responds with `409` and `JOIN_TOKEN_INACTIVE` and does not create a membership

#### Scenario: Expired token cannot be closed
- **WHEN** a membership admin revokes a token whose status is `expired`
- **THEN** the system responds with `409` and `JOIN_TOKEN_INACTIVE` and the token stays expired

#### Scenario: Member cannot revoke
- **WHEN** a caller whose membership role is `MEMBER` revokes a join token
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and the token stays unchanged

### Requirement: Panel manages tokens from the project list
The project list MUST show an action that opens `/projects/:slug/members` on each row whose membership role is `ADMIN`. A row whose membership role is `MEMBER` MUST NOT show that action. The members screen MUST list each member's email and membership role, and MUST list every join token with its join URL, expiry or unlimited state, and status. The join URL MUST contain the raw token and MUST open `/join/:token`. The screen MUST let a membership admin create a token by choosing one of the durations the invite dialog offers, and MUST let them revoke an active token. The screen MUST let a membership admin change a listed member's role to `ADMIN` or `MEMBER`. The control that starts that change MUST stay busy until it settles. Failure MUST show the translated error for that code, including `PROJECT_LAST_ADMIN`. Success MUST confirm the role change. The screen MUST offer removal only on a listed row whose membership role is `MEMBER`, and only after the admin confirms. The control that starts that removal MUST stay busy until it settles. A listed row whose membership role is `ADMIN` MUST NOT offer removal. Failure of that removal MUST show the translated error for that code, including `PROJECT_ADMIN_NOT_REMOVABLE` and `MEMBERSHIP_NOT_FOUND`, in the members list flow. Success MUST confirm the removal and MUST drop that row from the list. A signed-in user whose membership role is `MEMBER` who opens the members screen MUST see the translated `PROJECT_INSUFFICIENT_ROLE` message and MUST NOT be offered create, revoke, or removal. `PROJECT_NOT_FOUND`, `PROJECT_INSUFFICIENT_ROLE`, `JOIN_TOKEN_NOT_FOUND`, `JOIN_TOKEN_INACTIVE`, `PROJECT_ADMIN_NOT_REMOVABLE`, and `MEMBERSHIP_NOT_FOUND` MUST be shown with the translated message for that code.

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

### Requirement: Panel creates a join link from the directory

Choosing Invite people in a project row's actions menu MUST open a dialog without changing the route. The dialog MUST offer, from `unlimited`, `30d`, `7d`, `1d`, and `1h`, only the durations not longer than the public `access.maxJoinLinkDuration`. It MUST preselect `7d` when offered and otherwise the longest offered duration. Submitting MUST create a join token, keep the control busy until it settles, and then show that token's join URL with a copy action. Copy success MUST be confirmed. A failed create MUST show the translated message for that code in the dialog, including `JOIN_LINK_DURATION_NOT_ALLOWED`.

#### Scenario: Admin creates a link from the directory

- **WHEN** `access.maxJoinLinkDuration` is `unlimited` and a project admin chooses Invite people, keeps `7d`, and submits
- **THEN** the dialog shows a join URL that opens `/join/:token` for a token expiring 7 days after creation, and the route stays unchanged

#### Scenario: Limited durations

- **WHEN** `access.maxJoinLinkDuration` is `1d` and a project admin opens Invite people
- **THEN** the dialog offers only `1d` and `1h`, with `1d` selected

#### Scenario: Admin copies the link

- **WHEN** the admin activates copy on the created join URL
- **THEN** the URL is written to the clipboard and a success message confirms the copy

#### Scenario: Create fails in the dialog

- **WHEN** creating the token fails with `PROJECT_INSUFFICIENT_ROLE`
- **THEN** the dialog shows the translated message for that code and shows no join URL

#### Scenario: Members screen lists the new link

- **WHEN** an admin creates a link from the directory and then opens `/projects/:slug/members`
- **THEN** that token is listed with its join URL and active status

### Requirement: Panel joins from the token address
The panel MUST show `/join/:token`. Loading that screen MUST NOT create a membership. When the token is active and the visitor has a session, the screen MUST show the project name and a join action. When the token is active and the visitor has no session, the screen MUST show the project name, MUST tell them to sign in, or to sign in or sign up when the public `access.registration` is not `closed`, and MUST NOT offer the join action. It MUST NOT offer sign-up when registration is `closed`. Submitting the join action for a signed-in user who was not a member MUST open `/projects/:slug` after the membership is created. Submitting it for a signed-in user who was already a member MUST open `/projects/:slug` without a second membership. An expired, revoked, or unknown token MUST show the translated error for that code and MUST NOT offer a join action that succeeds. A visitor without a session who opens `/join/:token` MUST stay on that screen. The panel MUST open sign-in or sign-up only after they choose that action, and both MUST return that visitor to the same `/join/:token` screen.

#### Scenario: Join action creates the membership
- **WHEN** a signed-in user who is not a member submits the join action on an active token
- **THEN** the panel opens `/projects/:slug` and that user is a member

#### Scenario: Load does not join
- **WHEN** a signed-in user opens `/join/:token` for an active token and does not submit the join action
- **THEN** the screen shows the project name and the user is not a member

#### Scenario: Signed-out visitor stays on the join screen
- **WHEN** a visitor without a session opens `/join/:token` for an active token
- **THEN** the panel shows that join screen and the project name, tells them to sign in or sign up, and does not open sign-in

#### Scenario: Closed registration offers only sign-in
- **WHEN** `access.registration` is `closed` and a visitor without a session opens `/join/:token` for an active token
- **THEN** the screen offers sign-in and no sign-up

#### Scenario: Sign-in returns to the token
- **WHEN** a visitor without a session opens `/join/:token`, chooses sign-in, and signs in
- **THEN** the panel shows that same join screen

#### Scenario: Sign-up returns to the token
- **WHEN** a visitor without a session opens `/join/:token`, chooses sign-up, and signs up
- **THEN** the panel shows that same join screen
