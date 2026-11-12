# Spec Delta

## ADDED Requirements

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
