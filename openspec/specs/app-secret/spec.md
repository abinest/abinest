# app-secret Specification

## Purpose

Defines the API's single server secret, `APP_SECRET`, and the separate keys derived from it for each signing and encryption purpose.

## Requirements

### Requirement: APP_SECRET is required
The environment MUST require `APP_SECRET` of at least 32 characters. Boot validation MUST fail when it is missing, empty or shorter, and the error MUST name `APP_SECRET`. The API MUST NOT read `JWT_ACCESS_SECRET` or `SETTINGS_ENCRYPTION_KEY`.

#### Scenario: Missing secret
- **WHEN** the API starts without `APP_SECRET`
- **THEN** boot fails env validation with an error that names `APP_SECRET`

#### Scenario: Short secret
- **WHEN** the API starts with a 31-character `APP_SECRET`
- **THEN** boot fails env validation

#### Scenario: Only the old name is set
- **WHEN** the API starts with a 32-character `JWT_ACCESS_SECRET` and no `APP_SECRET`
- **THEN** boot fails env validation with an error that names `APP_SECRET`

#### Scenario: Valid secret
- **WHEN** the API starts with a 32-character `APP_SECRET`
- **THEN** env validation passes

### Requirement: One key per purpose
The API MUST derive a separate key from `APP_SECRET` for each purpose: `csrf` for the CSRF cookie, `search-cursor` for search pagination cursors, `email-code` for email code hashes and `system-settings` for secret settings. No value MUST be signed, hashed or encrypted with `APP_SECRET` itself. The same `APP_SECRET` MUST always yield the same keys.

#### Scenario: Keys differ per purpose
- **WHEN** the keys for `csrf`, `search-cursor`, `email-code` and `system-settings` are derived from one `APP_SECRET`
- **THEN** all four keys are different

#### Scenario: Stable across restarts
- **WHEN** the API restarts with the same `APP_SECRET`
- **THEN** a CSRF cookie, a search cursor, a pending email code and a stored secret setting from before the restart are still accepted

### Requirement: A signature for one purpose is rejected for another
A value signed with one purpose's key MUST fail verification for every other purpose.

#### Scenario: Search cursor used as CSRF token
- **WHEN** a caller sends a search cursor issued by the API as both the CSRF cookie and the `X-CSRF-Token` header of a state-changing request
- **THEN** the request is rejected as a CSRF failure

#### Scenario: CSRF token used as search cursor
- **WHEN** a caller sends a CSRF cookie value as the people cursor of `GET /search`
- **THEN** the cursor is treated as invalid and the people section returns empty `items` and a null `nextCursor`

### Requirement: A new APP_SECRET invalidates derived values
After `APP_SECRET` changes, CSRF cookies, search cursors and email codes issued under the old value MUST fail verification, and secret settings stored under the old value MUST read as `unreadable`. Sessions MUST stay valid.

#### Scenario: Secret changed
- **WHEN** the API restarts with a different `APP_SECRET`
- **THEN** an earlier CSRF cookie is rejected, a pending email code does not verify, a stored SMTP password reads as `unreadable`, and an existing `sid` session still authenticates

### Requirement: Example env files carry no usable secret
`apps/api/.env.example` and the Compose and Swarm `.env.example` files MUST leave `APP_SECRET` empty and MUST show a command that generates a suitable value. They MUST NOT define `JWT_ACCESS_SECRET` or `SETTINGS_ENCRYPTION_KEY`.

#### Scenario: Copied without editing
- **WHEN** a self-hoster copies the Compose `.env.example` to `.env` without editing it and starts the stack
- **THEN** the deployment stops because `APP_SECRET` is required
