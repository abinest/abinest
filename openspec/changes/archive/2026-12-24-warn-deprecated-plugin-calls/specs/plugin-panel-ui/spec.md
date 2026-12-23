# Spec Delta

## ADDED Requirements

### Requirement: Panel warns once about a call to a deprecated context function
When a panel plugin calls a deprecated function of its context, or of an object the context gave it, the panel MUST write one warning to the browser console. It MUST name the plugin and the function and carry the deprecation guidance. It MUST be written at most once per plugin and function until the page is loaded again. The call MUST behave as it would without the warning. A call to a function that is not deprecated MUST NOT produce a warning.

#### Scenario: First call is written
- **WHEN** `avatarUrl` is deprecated with the guidance ``0.4.0 Use `avatar`.`` and a component of plugin `hello` calls it
- **THEN** the console shows one warning that names `hello` and `avatarUrl` and contains the guidance, and the call returns its normal result

#### Scenario: Re-render does not repeat the warning
- **WHEN** the component of `hello` renders again and calls `avatarUrl` each time
- **THEN** the console still shows one warning for `hello` and `avatarUrl`

#### Scenario: Each plugin is warned separately
- **WHEN** `hello` and `other` both call the deprecated `avatarUrl`
- **THEN** the console shows one warning for each of them

#### Scenario: Function of an object from the context
- **WHEN** `on` of a realtime channel is deprecated and `hello` calls it on two channels
- **THEN** the console shows one warning for `hello` and that function

#### Scenario: Supported function does not warn
- **WHEN** a panel plugin calls only functions that are not deprecated
- **THEN** the console shows no deprecation warning for that plugin
