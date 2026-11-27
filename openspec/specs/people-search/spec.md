# people-search Specification

## Purpose

Lets any signed-in user find other registered users by name, email, or id so person pickers such as the private-chat search and the group dialog can choose participants.

## Requirements

### Requirement: Signed-in caller searches people
A signed-in caller MUST be able to search registered users through `GET /people?search=<value>`. The route MUST NOT require the platform `ADMIN` role. `search` MUST be trimmed and contain 2 to 120 characters; an invalid query MUST produce `422` and `VALIDATION_FAILED`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Regular user searches
- **WHEN** a signed-in user whose platform role is `USER` searches with `search=ada`
- **THEN** the response is `200` with matching users

#### Scenario: Short search is rejected
- **WHEN** the trimmed search value has fewer than two characters
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

#### Scenario: Missing session
- **WHEN** a people search has no valid session
- **THEN** the system responds with `401`

### Requirement: People search matching and order
When the value exactly equals a user id, the result MUST contain only that user. Otherwise the system MUST match name or email case-insensitively, MUST exclude the caller, MUST return at most 20 results, and MUST order by name with null names last, then email, then id.

#### Scenario: Name match
- **WHEN** the caller searches with `search=ada` and three other users match
- **THEN** the response contains those three users in name, email, id order

#### Scenario: Exact id lookup
- **WHEN** the search value exactly equals another user's id
- **THEN** the response contains only that user

#### Scenario: Caller excluded
- **WHEN** the caller's own name matches the search value
- **THEN** the caller is absent from the response

### Requirement: People search returns public fields only
Each result MUST contain only `id`, `email`, `name`, and `avatarUpdatedAt`. It MUST NOT contain room context, platform role, availability, or secrets. Search MUST NOT create or change any row.

#### Scenario: Result shape
- **WHEN** a search returns a user who has a private room with the caller
- **THEN** that result has the four public fields and no room field

#### Scenario: No side effects
- **WHEN** a valid search returns users
- **THEN** no room, participant, hidden state, read cursor, or message is created or changed
