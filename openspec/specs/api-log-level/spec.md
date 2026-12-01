# api-log-level Specification

## Purpose

Defines which log level the API uses, so that an operator can set it through the environment and an admin can override it while the API is running.

## Requirements

### Requirement: The effective level follows the setting, then the environment
When `diagnostics.logLevel` is set, the API MUST log at that level. When it is `null`, the API MUST log at `LOG_LEVEL`, and without `LOG_LEVEL` at `info` in production and `debug` otherwise.

#### Scenario: Upgrade without a setting
- **WHEN** the API starts with `LOG_LEVEL=warn` and no `diagnostics` row exists
- **THEN** it logs at `warn`

#### Scenario: Setting overrides the environment
- **WHEN** `LOG_LEVEL=silent` and `diagnostics.logLevel` is `error`
- **THEN** the API logs `error` and `fatal` lines

### Requirement: The level applies to every API log line
The effective level MUST apply to lines written while handling an HTTP request and to lines written outside one, such as background jobs and realtime handlers.

#### Scenario: Both kinds of log
- **WHEN** an admin raises the level from `info` to `debug`
- **THEN** debug lines from an HTTP request and from a background job are both written

### Requirement: A level change takes effect without a restart
A successful write of `diagnostics` MUST change the effective level of that API process at once. Writing `null` MUST restore the level from the environment.

#### Scenario: Raise the level
- **WHEN** the API runs at `info` and an admin patches `diagnostics` with `logLevel` `"debug"`
- **THEN** later debug lines are written without a restart

#### Scenario: Clear the setting
- **WHEN** `LOG_LEVEL=warn`, the setting is `debug`, and an admin patches `logLevel` `null`
- **THEN** the API logs at `warn` again

#### Scenario: Rejected write
- **WHEN** a patch of `diagnostics` is rejected
- **THEN** the effective level does not change

### Requirement: A stored level applies from startup
A stored level MUST apply after a restart as soon as settings are loaded. Lines written before then MUST use the environment level.

#### Scenario: Restart with a stored level
- **WHEN** `diagnostics.logLevel` is `debug` and the API restarts with `LOG_LEVEL=info`
- **THEN** debug lines written after startup completes are logged
