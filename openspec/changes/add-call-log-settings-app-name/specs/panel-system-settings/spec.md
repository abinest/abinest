# Spec Delta

## ADDED Requirements

### Requirement: The calls switch explains when calls cannot be enabled
The General tab MUST have a voice calls switch for `calls.enabled`. When `runtime.callsConfigured` is `false`, the switch MUST be disabled, MUST appear off whatever is stored, and MUST say that the LiveKit variables have to be set on the server. When it is `true`, the section MUST say that turning calls off blocks new calls only.

#### Scenario: LiveKit missing
- **WHEN** `runtime.callsConfigured` is `false` and the stored `calls.enabled` is `true`
- **THEN** the switch is disabled and off, explains that LiveKit has to be configured, and Save stays disabled

#### Scenario: LiveKit configured
- **WHEN** `runtime.callsConfigured` is `true`
- **THEN** the switch shows the stored value and can be changed

### Requirement: The log level can follow the server default
The General tab MUST have a log level selector in a diagnostics section. It MUST offer a server default option, which stands for `null`, and the levels `fatal`, `error`, `warn`, `info`, `debug` and `trace`. It MUST NOT offer `silent`. The server default option MUST explain that `LOG_LEVEL` then applies.

#### Scenario: No stored level
- **WHEN** `diagnostics.logLevel` is `null`
- **THEN** the selector shows the server default

#### Scenario: Back to the default
- **WHEN** the stored level is `debug` and an admin selects the server default and saves
- **THEN** the panel sends `{ "logLevel": null }`

## MODIFIED Requirements

### Requirement: Page is organized in tabs
The page MUST show the tabs General, Email, Notifications, Plugins, and About. General MUST hold the `general`, `auth`, `updates`, `calls`, and `diagnostics` groups; Email `mail`; Notifications `notifications`; Plugins `plugins`. Each group MUST be introduced by a section title and a short explanation. The selected tab MUST be reflected in the URL so that a reload keeps it.

#### Scenario: Reload keeps tab
- **WHEN** an admin selects the Email tab and reloads the page
- **THEN** the Email tab is selected
