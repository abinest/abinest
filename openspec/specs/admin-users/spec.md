# admin-users Specification

## Purpose

Defines how a platform admin lists users, views a single record, and updates its name and role. Demoting the last admin is rejected.

## Requirements

### Requirement: Only a platform admin can manage users
User list, user detail, and user update MUST be available only to an authenticated caller whose platform role is `ADMIN`. An authenticated caller whose role is `USER` MUST be rejected with `403` and `AUTH_INSUFFICIENT_ROLE`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Admin is allowed
- **WHEN** an authenticated admin requests the user list, a user by id, or a user update
- **THEN** the request is authorized and proceeds to the operation

#### Scenario: Regular user is forbidden
- **WHEN** an authenticated user with role `USER` requests the user list, a user by id, or a user update
- **THEN** the system responds with `403` and `AUTH_INSUFFICIENT_ROLE` and does not change any user

#### Scenario: Missing session
- **WHEN** a request for the user list, a user by id, or a user update has no valid session
- **THEN** the system responds with `401`

### Requirement: Admin lists users without secrets
The system MUST return a cursor page of users to an admin. Each item MUST include id, email, name, role, email verification state, and creation time, and MUST NOT include the password hash or any token. The page MUST use the shared cursor envelope (`data`, `nextCursor`, `hasMore`). The admin MUST be able to filter by exact role and by a case-insensitive email substring, and MUST be able to sort by creation time or email.

#### Scenario: First page
- **WHEN** an admin requests the user list with a limit and no cursor
- **THEN** the system returns at most that many users, a `nextCursor` when more rows exist, and `hasMore` reflecting that

#### Scenario: Role and email filters
- **WHEN** an admin requests the list filtered to role `ADMIN` and an email substring
- **THEN** every returned user has role `ADMIN` and an email containing that substring regardless of letter case

#### Scenario: Secrets stay off the wire
- **WHEN** an admin receives a user list or a single user
- **THEN** the payload does not contain a password hash or a refresh token

### Requirement: Admin reads one user
The system MUST return the same public user shape for an existing id. A missing id MUST produce `404` and `USER_NOT_FOUND`.

#### Scenario: Existing user
- **WHEN** an admin requests a user id that exists
- **THEN** the system returns that user's public fields

#### Scenario: Unknown user
- **WHEN** an admin requests a user id that does not exist
- **THEN** the system responds with `404` and `USER_NOT_FOUND`

### Requirement: Admin updates name and role
An admin MUST be able to change a user's name, role, or both. The update MUST NOT change email or password. A body with neither name nor role MUST be rejected with `422` and `VALIDATION_FAILED`. A missing target MUST produce `404` and `USER_NOT_FOUND`. A successful update MUST return the updated public user.

#### Scenario: Rename
- **WHEN** an admin updates only the name of an existing user
- **THEN** the stored name changes, the role stays the same, and the response is the updated public user

#### Scenario: Promote to admin
- **WHEN** an admin sets a `USER` account's role to `ADMIN`
- **THEN** the stored role becomes `ADMIN`

#### Scenario: Empty update
- **WHEN** an admin submits an update body that includes neither name nor role
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not change the user

### Requirement: At least one admin remains
When an update would change a user's role from `ADMIN` to `USER` and that user is the only remaining admin, the system MUST reject the update with `409` and `USER_LAST_ADMIN` and MUST leave the role unchanged. The same rejection MUST apply when the caller is that last admin. A name-only update of the last admin MUST succeed. Demotion MUST succeed when at least one other admin remains. Concurrent demotions MUST NOT leave zero admins: if two updates would each remove one of the last two admins, exactly one update succeeds and the other returns `USER_LAST_ADMIN`.

#### Scenario: Last admin cannot be demoted
- **WHEN** an admin sets the only admin user's role to `USER`
- **THEN** the system responds with `409` and `USER_LAST_ADMIN` and the user remains `ADMIN`

#### Scenario: Last admin cannot demote self
- **WHEN** the only admin sets their own role to `USER`
- **THEN** the system responds with `409` and `USER_LAST_ADMIN` and the role stays `ADMIN`

#### Scenario: Demotion while another admin exists
- **WHEN** an admin sets one admin's role to `USER` and at least one other admin exists
- **THEN** the target user's role becomes `USER` and at least one admin remains

#### Scenario: Renaming the last admin
- **WHEN** an admin updates only the name of the only admin
- **THEN** the update succeeds and the role stays `ADMIN`

#### Scenario: Concurrent demotion of the last two admins
- **WHEN** two updates each try to set one of the only two admins to `USER` at the same time
- **THEN** one update succeeds, the other responds with `409` and `USER_LAST_ADMIN`, and one admin remains

### Requirement: Panel exposes user management only to admins
The panel MUST show a users navigation entry and users list and detail screens only when the signed-in role is `ADMIN`. A signed-in `USER` MUST NOT see that entry and MUST NOT be left on the admin user screens. When an update returns `USER_LAST_ADMIN`, the panel MUST show the translated message for that code.

#### Scenario: Admin sees user management
- **WHEN** a signed-in admin opens the app shell
- **THEN** a users navigation entry is visible and the list and detail screens show public user fields and allow name and role edits

#### Scenario: Regular user does not see user management
- **WHEN** a signed-in user with role `USER` opens the app shell or visits the users path
- **THEN** the users navigation entry is absent and the users screens are not shown

#### Scenario: Last-admin error is translated
- **WHEN** the panel receives `USER_LAST_ADMIN` from a role update
- **THEN** it shows the locale message for that code

### Requirement: Admin user screens show public status
The admin users list MUST show the compact shared presence indicator for each row. The admin user detail screen MUST show the compact indicator and the localized public-status text for that user. Those screens MUST watch the user ids currently listed or opened. Admin HTTP payloads MUST NOT include stored `availability` or public status. An admin MUST NOT see `INVISIBLE` as a distinct value for another user; an invisible user MUST appear as `OFFLINE`.

#### Scenario: List row shows offline for an invisible user
- **WHEN** an admin views the users list and a listed user is connected with stored availability `INVISIBLE`
- **THEN** that row's indicator is the localized Offline status

#### Scenario: Detail names the public status
- **WHEN** an admin opens a connected user whose stored availability is `AWAY`
- **THEN** the detail screen shows the compact Away indicator and the localized Away text

#### Scenario: Admin payload omits preference
- **WHEN** an admin receives a user list or a single user JSON body
- **THEN** that body does not include `availability` or a public status field

### Requirement: Admin user APIs exclude BOT accounts
Admin list MUST omit users whose role is `BOT` even when no role filter is set. Role filter values MUST remain `USER` and `ADMIN`. Admin get of a `BOT` id MUST respond `404` and `USER_NOT_FOUND`. Admin update MUST NOT change a `BOT` row and MUST NOT accept role `BOT`; a body with role `BOT` MUST be `422` and `VALIDATION_FAILED`. Last-admin checks MUST count only `ADMIN` rows.

#### Scenario: List hides plugin personas
- **WHEN** an admin lists users and hello's persona user exists
- **THEN** that persona is absent from `data`

#### Scenario: Get bot is not found
- **WHEN** an admin gets the hello persona user id
- **THEN** the system responds with `404` and `USER_NOT_FOUND`

#### Scenario: Role bot is rejected
- **WHEN** an admin updates a `USER` with role `BOT`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the stored role stays `USER`

### Requirement: Admin marks a user as verified
`POST /users/:id/verify-email` MUST be available only to `ADMIN` callers, MUST set the target's `emailVerified` to `true`, and MUST answer `200` with the updated public user. Calling it for a user who is already verified MUST succeed without change. A missing id and a `BOT` id MUST produce `404` and `USER_NOT_FOUND`. No endpoint MUST exist that sets `emailVerified` to `false`, and the update endpoint MUST NOT accept `emailVerified`.

#### Scenario: Pending user released
- **WHEN** an admin marks a pending user as verified
- **THEN** the response is `200`, `emailVerified` is `true` and that user's next request is no longer rejected with `EMAIL_NOT_VERIFIED`

#### Scenario: Already verified
- **WHEN** an admin marks a verified user as verified
- **THEN** the response is `200` and nothing changes

#### Scenario: Unknown user
- **WHEN** an admin marks a user id that does not exist
- **THEN** the system responds with `404` and `USER_NOT_FOUND`

#### Scenario: Non-admin
- **WHEN** a signed-in `USER` calls the endpoint
- **THEN** the system responds with `403` and `AUTH_INSUFFICIENT_ROLE` and the user is unchanged

#### Scenario: No way back
- **WHEN** an admin sends `emailVerified` `false` in a user update
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the user is unchanged

### Requirement: The user detail screen offers Mark as verified
The admin user detail screen MUST show a Mark as verified action only for a user whose `emailVerified` is `false`. After success the screen MUST show the user as verified. The screen MUST NOT offer an action that marks a user as unverified.

#### Scenario: Unverified user
- **WHEN** an admin opens a user with `emailVerified` `false`
- **THEN** the screen shows Mark as verified

#### Scenario: Verified user
- **WHEN** an admin opens a user with `emailVerified` `true`
- **THEN** the screen shows no verification action
