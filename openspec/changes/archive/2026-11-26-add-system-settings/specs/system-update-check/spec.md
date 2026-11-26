# Spec Delta

## ADDED Requirements

### Requirement: The check is skipped when it is turned off or does not apply
The system MUST make no outbound release lookup and MUST report `status` `unknown` with `null` release fields in three cases: the `updates.checkEnabled` system setting is `false`, `NODE_ENV` is `development`, or `current` has a prerelease suffix (for example a snapshot build). The setting MUST be evaluated on each request, so a change applies without a restart.

#### Scenario: Disabled by setting
- **WHEN** `updates.checkEnabled` is `false` and an admin requests `GET /system/update`
- **THEN** the body has `status` `unknown` and no outbound request is made

#### Scenario: Re-enabled at runtime
- **WHEN** an admin sets `updates.checkEnabled` back to `true` in production and requests `GET /system/update`
- **THEN** a lookup may run without a restart

#### Scenario: Development mode
- **WHEN** `NODE_ENV` is `development` and an admin requests `GET /system/update`
- **THEN** the body has `status` `unknown` and no outbound request is made

#### Scenario: Snapshot build
- **WHEN** `current` is `0.2.0-snapshot-20261125` and an admin requests `GET /system/update`
- **THEN** the body has `status` `unknown` and no outbound request is made

## MODIFIED Requirements

### Requirement: The lookup sends no credentials or instance data
The outbound lookup MUST be an unauthenticated request to `api.github.com`. It MUST NOT send any token, including the `plugins.registryToken` setting, and MUST NOT send instance, user, or usage identifiers.

#### Scenario: Registry token configured
- **WHEN** `plugins.registryToken` is set and a lookup runs
- **THEN** the lookup request carries no `Authorization` header

## REMOVED Requirements

### Requirement: The check is skipped where it does not apply
**Reason**: It named `UPDATE_CHECK_ENABLED`, which is replaced by the `updates.checkEnabled` system setting, so its "Disabled by env" scenario no longer applies.
**Migration**: Covered by "The check is skipped when it is turned off or does not apply". The development and snapshot cases are unchanged.

### Requirement: UPDATE_CHECK_ENABLED controls the check
**Reason**: The switch moves to the `updates.checkEnabled` system setting, which admins change in the panel without a restart.
**Migration**: Remove `UPDATE_CHECK_ENABLED` from the environment. Turn the check off under Settings > General. The variable is no longer read and a leftover value has no effect.
