# Spec Delta

## Purpose

Lets the API learn whether a newer stable abinest release exists than the one it runs, and report that to platform admins without notifications, queues, or stored state.

## ADDED Requirements

### Requirement: Admins read the update status
`GET /system/update` MUST be available only to callers with the `ADMIN` platform role. A caller without a valid session MUST be rejected with `401`. A signed-in caller without `ADMIN` MUST be rejected with `403` and MUST NOT cause an outbound release lookup. For an admin the endpoint MUST answer `200` in every case covered by this capability, including when the release lookup fails.

#### Scenario: Admin reads the status
- **WHEN** a signed-in `ADMIN` requests `GET /system/update`
- **THEN** the system responds with `200` and an update status body

#### Scenario: Regular user is refused
- **WHEN** a signed-in `USER` requests `GET /system/update`
- **THEN** the system responds with `403` and makes no outbound release lookup

#### Scenario: Anonymous caller is refused
- **WHEN** a caller without a valid session requests `GET /system/update`
- **THEN** the system responds with `401`

### Requirement: The update status body
The body MUST include `status` (one of `available`, `current`, or `unknown`) and `current`, the running core version. It MUST include `latest`, `releaseUrl`, and `checkedAt`. These MUST be set when a release was read: the latest stable version as `X.Y.Z`, the release's GitHub page URL, and the ISO-8601 time of that read. Otherwise they MUST be `null`.

#### Scenario: Status with a known release
- **WHEN** the running version is `1.3.2` and the latest stable release read at `2026-11-25T08:00:00Z` is `1.4.0`
- **THEN** the body is `status` `available`, `current` `1.3.2`, `latest` `1.4.0`, the release page URL, and `checkedAt` `2026-11-25T08:00:00.000Z`

#### Scenario: Status without a release
- **WHEN** no release has been read
- **THEN** the body has `status` `unknown`, the running `current`, and `null` for `latest`, `releaseUrl`, and `checkedAt`

### Requirement: The running version is the core package version
`current` MUST be the version of the deployed `@abinest/api` package, which release versioning keeps equal to the release tag. The system MUST NOT take the running version from request input or from the panel.

#### Scenario: Running version reported
- **WHEN** the deployed `@abinest/api` package version is `1.3.2`
- **THEN** `current` is `1.3.2`

### Requirement: The latest stable release comes from the abinest repository
The system MUST read the latest release from GitHub for the fixed repository `abinest/abinest`, and the repository MUST NOT be configurable. Draft and prerelease releases MUST NOT count. A tag with one leading `v` MUST be read without it. A tag that is not a stable `X.Y.Z` version MUST be treated as a failed lookup.

#### Scenario: Tag without prefix
- **WHEN** the latest stable release of `abinest/abinest` is tagged `1.4.0`
- **THEN** `latest` is `1.4.0`

#### Scenario: Tag with a leading v
- **WHEN** the latest stable release is tagged `v1.4.0`
- **THEN** `latest` is `1.4.0`

#### Scenario: Non-semver tag
- **WHEN** the latest release tag is `nightly`
- **THEN** the lookup counts as failed

### Requirement: Versions are compared by semver precedence
When both versions are known, `status` MUST be `available` only when `latest` has higher semver precedence than `current`. It MUST be `current` when `latest` is equal to or lower than `current`.

#### Scenario: Newer release
- **WHEN** `current` is `1.3.2` and `latest` is `1.4.0`
- **THEN** `status` is `available`

#### Scenario: Same release
- **WHEN** `current` and `latest` are both `1.4.0`
- **THEN** `status` is `current`

#### Scenario: Running ahead of the latest release
- **WHEN** `current` is `1.5.0` and `latest` is `1.4.0`
- **THEN** `status` is `current`

#### Scenario: Numeric not lexical comparison
- **WHEN** `current` is `1.9.0` and `latest` is `1.10.0`
- **THEN** `status` is `available`

### Requirement: The check is skipped where it does not apply
The system MUST make no outbound release lookup and MUST report `status` `unknown` with `null` release fields in three cases: `UPDATE_CHECK_ENABLED` is `false`, `NODE_ENV` is `development`, or `current` has a prerelease suffix (for example a snapshot build).

#### Scenario: Disabled by env
- **WHEN** `UPDATE_CHECK_ENABLED` is `false` and an admin requests `GET /system/update`
- **THEN** the body has `status` `unknown` and no outbound request is made

#### Scenario: Development mode
- **WHEN** `NODE_ENV` is `development` and an admin requests `GET /system/update`
- **THEN** the body has `status` `unknown` and no outbound request is made

#### Scenario: Snapshot build
- **WHEN** `current` is `0.2.0-snapshot-20261125` and an admin requests `GET /system/update`
- **THEN** the body has `status` `unknown` and no outbound request is made

### Requirement: The check runs only on demand
The system MUST look up the latest release only while answering `GET /system/update`. It MUST NOT look it up at boot, on a timer, or from a queue job.

#### Scenario: No lookup without a request
- **WHEN** the API starts and no admin requests `GET /system/update`
- **THEN** no outbound release lookup is made

### Requirement: Lookup results are cached and shared
A successful lookup MUST be reused for 24 hours and MUST NOT be repeated within that window. Requests that arrive while a lookup is in flight MUST share that lookup. Results MUST live only in process memory. The system MUST NOT write update-check state to the database.

#### Scenario: Fresh result reused
- **WHEN** a lookup succeeded 2 hours ago and an admin requests `GET /system/update`
- **THEN** the cached result is returned and no outbound request is made

#### Scenario: Stale result refreshed
- **WHEN** the last successful lookup is more than 24 hours old and an admin requests `GET /system/update`
- **THEN** a new outbound lookup is made

#### Scenario: Concurrent requests share one lookup
- **WHEN** two admins request `GET /system/update` while no fresh result exists
- **THEN** exactly one outbound lookup is made and both receive its result

### Requirement: A failed lookup falls back to the last good result
When a lookup fails (network error, timeout, non-success response, or unreadable body), the system MUST answer with the last successful result held in memory, including its original `checkedAt`. With no earlier success it MUST answer `status` `unknown`. A failure MUST NOT produce a non-`200` response or expose its cause in the body.

#### Scenario: GitHub down after an earlier success
- **WHEN** an earlier lookup returned `1.4.0` and the next lookup fails
- **THEN** the body reports `latest` `1.4.0` with the earlier `checkedAt`

#### Scenario: GitHub down with no earlier success
- **WHEN** the first lookup after boot fails
- **THEN** the body has `status` `unknown` and `null` release fields

### Requirement: The lookup sends no credentials or instance data
The outbound lookup MUST be an unauthenticated request to `api.github.com`. It MUST NOT send any token, including `PLUGIN_REGISTRY_TOKEN`, and MUST NOT send instance, user, or usage identifiers.

#### Scenario: Registry token configured
- **WHEN** `PLUGIN_REGISTRY_TOKEN` is set and a lookup runs
- **THEN** the lookup request carries no `Authorization` header

### Requirement: UPDATE_CHECK_ENABLED controls the check
The environment MUST accept `UPDATE_CHECK_ENABLED` with the values `true` or `false`, defaulting to `true` when unset. Any other value MUST fail environment validation at boot.

#### Scenario: Unset defaults to enabled
- **WHEN** `UPDATE_CHECK_ENABLED` is unset in production
- **THEN** the check is enabled

#### Scenario: Invalid value
- **WHEN** `UPDATE_CHECK_ENABLED` is `yes`
- **THEN** the API fails to boot with an environment validation error
