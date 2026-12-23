# Spec Delta

## ADDED Requirements

### Requirement: Host warns once about a call to a deprecated context function
When a plugin calls a deprecated function of its server context, the API MUST log one warning that names the plugin and the function and carries the deprecation guidance. The warning MUST be logged at most once per plugin and function for the life of the API process. Only a call triggers it. The call MUST behave as it would without the warning. A call to a function that is not deprecated MUST NOT produce a warning.

#### Scenario: First call is logged
- **WHEN** `users.search` is deprecated with the guidance ``0.4.0 Use `users.find`.`` and plugin `hello` calls it
- **THEN** the API logs one warning that names `hello` and `users.search` and contains the guidance, and the call returns its normal result

#### Scenario: Repeated calls are logged once
- **WHEN** `hello` calls the deprecated `users.search` 100 times
- **THEN** the API log has one warning for `hello` and `users.search`

#### Scenario: Reload does not repeat the warning
- **WHEN** `hello` has been warned about `users.search`, is reloaded and calls it again
- **THEN** the API logs no further warning for `hello` and `users.search`

#### Scenario: Each plugin and function is logged separately
- **WHEN** `hello` calls two deprecated functions and `other` calls one of them
- **THEN** the API logs three warnings, one for each pair of plugin and function

#### Scenario: Registration function
- **WHEN** `commands.register` is deprecated and `hello` calls it during `start`
- **THEN** the API logs one warning and the command is registered

#### Scenario: Reading a function does not warn
- **WHEN** a plugin checks whether a deprecated function exists without calling it
- **THEN** no warning is logged

#### Scenario: Supported function does not warn
- **WHEN** a plugin calls only functions that are not deprecated
- **THEN** no deprecation warning names that plugin
