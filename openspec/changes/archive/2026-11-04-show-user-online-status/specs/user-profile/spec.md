# Spec Delta

## ADDED Requirements

### Requirement: Caller updates own availability
A signed-in caller MUST be able to change only their stored availability through `PATCH /auth/me/status`. The body MUST be `{ availability }` where `availability` is one of `AVAILABLE`, `AWAY`, `BUSY`, `DO_NOT_DISTURB`, or `INVISIBLE`, and MUST NOT include `name`, `email`, or `role`. A successful update MUST persist that value until the caller changes it again, including across logout and later sign-in, MUST return the public user including the raw `availability`, and MUST NOT change `name`, `email`, `role`, `passwordHash`, `emailVerified`, or `avatarUpdatedAt`. An unknown value or a body that omits `availability` MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT change the row. A request without a valid session MUST be rejected with `401`.

#### Scenario: Status update succeeds
- **WHEN** a signed-in caller sends `{ "availability": "BUSY" }`
- **THEN** the stored availability is `BUSY` and the response includes `availability` `BUSY`

#### Scenario: Invisible persists after reconnect
- **WHEN** a signed-in caller sets `INVISIBLE`, signs out, and signs in again
- **THEN** `GET /auth/me` still returns `availability` `INVISIBLE`

#### Scenario: Invalid status is rejected
- **WHEN** a signed-in caller sends `{ "availability": "ONLINE" }`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the stored availability is unchanged

#### Scenario: Unauthenticated status update
- **WHEN** a caller without a valid session patches `/auth/me/status`
- **THEN** the system responds with `401` and does not change any user

## MODIFIED Requirements

### Requirement: Caller updates own name
A signed-in caller MUST be able to update their own `name` through the API. The request body MUST accept `name` as a trimmed string of length 1–120 or null to clear the name. A successful update MUST return the public user including `id`, `email`, `name`, `role`, `avatarUpdatedAt`, and the caller's raw `availability`, and MUST NOT return a password hash. The update MUST NOT change `email`, `role`, `passwordHash`, `emailVerified`, or `availability`. A body that omits `name` MUST be rejected with `422` and `VALIDATION_FAILED`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Name update succeeds
- **WHEN** a signed-in caller sends a valid name
- **THEN** the response is the updated public user with that name and unchanged email, role, and availability

#### Scenario: Name clear
- **WHEN** a signed-in caller sends `name: null`
- **THEN** the stored name is null and the public user returns a null name

#### Scenario: Unauthenticated update
- **WHEN** a caller without a valid session updates the profile name
- **THEN** the system responds with `401` and does not change the user

### Requirement: Public user exposes avatarUpdatedAt
`GET /auth/me` and every successful profile name, availability, or avatar mutation response MUST include `avatarUpdatedAt` as an ISO datetime string when set, or null when the user has no avatar, and MUST include the caller's raw `availability`. Clients MUST NOT receive storage keys or avatar URLs in the JSON body.

#### Scenario: Me includes avatar stamp
- **WHEN** a signed-in caller with an avatar requests `GET /auth/me`
- **THEN** the body includes a non-null `avatarUpdatedAt` and omits storage keys

#### Scenario: Me without avatar
- **WHEN** a signed-in caller without an avatar requests `GET /auth/me`
- **THEN** `avatarUpdatedAt` is null

#### Scenario: Me includes raw availability
- **WHEN** a signed-in caller whose stored availability is `INVISIBLE` requests `GET /auth/me`
- **THEN** the body includes `availability` `INVISIBLE`
