# Spec Delta

## MODIFIED Requirements

### Requirement: Registry source is host config
The API MUST read the registry from the `index.json` file at the default branch root of the GitHub repository named by the `plugins.registryRepo` system setting, which defaults to `abinest/plugin-registry`. The value MUST be `<owner>/<name>`, otherwise the settings write MUST be rejected with `422` and `VALIDATION_FAILED`. A changed value MUST apply to the next registry read without a restart. The registry has no enable flag and is always available to admins.

#### Scenario: Default repository
- **WHEN** no `plugins` setting is stored
- **THEN** the registry index is read from `abinest/plugin-registry`

#### Scenario: Invalid repository rejected
- **WHEN** an admin sets `plugins.registryRepo` to `not-a-repo`
- **THEN** the write is rejected with `422` and `VALIDATION_FAILED` and the previous repository stays in use

#### Scenario: Repository changed at runtime
- **WHEN** an admin changes `plugins.registryRepo` to `acme/registry` and lists plugins
- **THEN** the index is read from `acme/registry` without a restart

### Requirement: Registry token is optional
The API MUST accept an optional `plugins.registryToken` secret setting. When it is readable, the API MUST send it as a bearer token on every registry request to `https://api.github.com`, and on no other host. When it is unset or unreadable, the API MUST send registry requests without credentials. The token MUST NOT appear in logs, error details, or responses.

#### Scenario: Token sent to GitHub
- **WHEN** `plugins.registryToken` is set and the API reads the index
- **THEN** the request to `api.github.com` carries `Authorization: Bearer <token>`

#### Scenario: Anonymous registry
- **WHEN** `plugins.registryToken` is unset and the index repository is public
- **THEN** the index is read without an `Authorization` header

#### Scenario: Unreadable token
- **WHEN** `plugins.registryToken` was stored under a different encryption key
- **THEN** the index is read without an `Authorization` header

#### Scenario: Token not forwarded off GitHub
- **WHEN** an asset download is redirected from `api.github.com` to another host
- **THEN** the request to the other host carries no `Authorization` header

### Requirement: Registry index is cached
The API MUST cache the parsed index for `plugins.registryCacheTtlSeconds` seconds, a non-negative integer setting that defaults to 300. `0` MUST disable the cache. A negative or non-integer value MUST be rejected on write with `422` and `VALIDATION_FAILED`. Changing the repository or the token MUST make the next read fetch the index again. Archive and checksum downloads MUST NOT be cached.

#### Scenario: Cached within TTL
- **WHEN** the TTL is 300 and the admin lists plugins twice within 300 seconds
- **THEN** the index is fetched from GitHub once

#### Scenario: Cache disabled
- **WHEN** the TTL is 0 and the admin lists plugins twice
- **THEN** the index is fetched from GitHub twice

#### Scenario: Invalid TTL rejected
- **WHEN** an admin sets `plugins.registryCacheTtlSeconds` to `-1`
- **THEN** the write is rejected with `422` and `VALIDATION_FAILED`

#### Scenario: Repository change bypasses the cache
- **WHEN** the index is cached and an admin changes `plugins.registryRepo`
- **THEN** the next list fetches the index from the new repository
