# project-join-link Specification

## Purpose

Defines how a membership admin generates a time-limited join link, how a signed-in user joins the project as `MEMBER` with the link, and how that join writes an in-app notification record to the admins.

## Requirements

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

### Requirement: Membership admin lists join tokens
A membership admin MUST be able to list every join token for that project, including active, expired, and revoked tokens. Each item MUST include the raw token value, the expiry or an empty expiry, the status `active`, `expired`, or `revoked`, and the creation time. A token with a revoke time MUST have status `revoked`. A token with no revoke time and an expiry at or before the current time MUST have status `expired`. Any other token MUST have status `active`. The list MUST be ordered by creation time descending. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Admin sees earlier tokens
- **WHEN** a membership admin lists join tokens and the project has an active token and a revoked token
- **THEN** both tokens are returned with their raw token values and those statuses

#### Scenario: Expiry wins when the token was not revoked
- **WHEN** a membership admin lists a token whose expiry is in the past and that has no revoke time
- **THEN** that token's status is `expired`

#### Scenario: Member cannot list
- **WHEN** a caller whose membership role is `MEMBER` lists join tokens
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE`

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

### Requirement: Reading a token does not join
A read of an active token MUST return the project name and MUST NOT create a membership, with or without a session. An expired or revoked token MUST produce `409` and `JOIN_TOKEN_INACTIVE` and MUST NOT return the project. An unknown token MUST produce `404` and `JOIN_TOKEN_NOT_FOUND`. A request without a valid session MUST still return the project name for an active token and MUST NOT create a membership.

#### Scenario: Active token names the project
- **WHEN** an authenticated user reads an active join token
- **THEN** the system returns that project's name and the user has no new membership

#### Scenario: Signed-out read names the project
- **WHEN** a caller without a session reads an active join token
- **THEN** the system returns that project's name and creates no membership

#### Scenario: Opening the address is not acceptance
- **WHEN** an authenticated user reads an active join token and does not submit acceptance
- **THEN** the user is not a member of that project

### Requirement: Authenticated user joins through an active token
An authenticated user who submits acceptance of an active token MUST gain exactly one membership on that project with role `MEMBER` when they had none. The response MUST include the project slug and the caller's membership role. A user who already has a membership MUST keep that single membership and its existing role, and the response MUST still succeed. An expired or revoked token MUST produce `409` and `JOIN_TOKEN_INACTIVE` and MUST NOT create a membership. An unknown token MUST produce `404` and `JOIN_TOKEN_NOT_FOUND`. A request without a valid session MUST be rejected with `401` and MUST NOT create a membership. Two different users who accept the same active token MUST each receive their own `MEMBER` membership.

#### Scenario: New member
- **WHEN** an authenticated user who is not a member accepts an active join token
- **THEN** that user has one membership with role `MEMBER` and the response includes the project slug

#### Scenario: Existing member
- **WHEN** an authenticated user who is already a member accepts an active join token
- **THEN** the system succeeds, the user still has one membership, and the role stays the role they had before

#### Scenario: Expired token
- **WHEN** an authenticated user accepts a token whose expiry is in the past
- **THEN** the system responds with `409` and `JOIN_TOKEN_INACTIVE` and does not create a membership

#### Scenario: Two people use one token
- **WHEN** two authenticated users who are not members accept the same active token
- **THEN** each user has a `MEMBER` membership on that project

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
### Requirement: Members screen shows public status
The project members table MUST show the compact shared presence indicator for each listed member. The panel MUST watch those member user ids while the members screen is open and MUST drop them from the watch set when the screen closes, unless another visible surface still shows them. Member HTTP payloads MUST NOT include stored availability or public status.

#### Scenario: Member row shows status
- **WHEN** a membership admin opens the members screen and a listed member is publicly `BUSY`
- **THEN** that row shows the compact Busy indicator

#### Scenario: Member payload omits preference
- **WHEN** the members list HTTP response is returned
- **THEN** each item does not include `availability` or a public status field

### Requirement: A join notifies each project admin
When acceptance creates a new `MEMBER` membership, the system MUST create one notification of type `project.member_joined` for each user whose membership role on that project is `ADMIN`. The joined user MUST NOT receive that notification. Acceptance that does not create a membership MUST NOT create a notification.

#### Scenario: Admins receive a record
- **WHEN** a user joins through an active token
- **THEN** each membership admin has an in-app notification of type `project.member_joined` and the joined user has none

#### Scenario: Already a member stays quiet
- **WHEN** an existing member accepts an active token
- **THEN** no new `project.member_joined` notification is created

#### Scenario: Default install still notifies
- **WHEN** a user joins through an active token on an instance without Redis or mail
- **THEN** each membership admin has an in-app notification of type `project.member_joined`

### Requirement: A join notification identifies the project and the user
The notification's data MUST identify the project by slug and the joined user by id. Its title and body MUST be non-empty English text that includes the project name and the joined user's email.

#### Scenario: Notification content
- **WHEN** a user joins a project through an active token
- **THEN** each admin's notification data includes the project slug and the joined user's id, and its title includes the project name and the joined user's email

### Requirement: A join notification follows the delivery policy
The notification MUST be delivered as the `notification-delivery` capability defines, so it also uses email or SMS when that delivery is enabled. When the notification queue rejects the job, acceptance MUST still succeed and the new membership MUST remain.

#### Scenario: Queue failure keeps the membership
- **WHEN** a user joins through an active token and the notification queue rejects the job
- **THEN** the accept response succeeds and the membership remains

#### Scenario: Join is also emailed
- **WHEN** mail and notification email are enabled and a user joins through an active token
- **THEN** each admin's notification has an in-app delivery and an email delivery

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
