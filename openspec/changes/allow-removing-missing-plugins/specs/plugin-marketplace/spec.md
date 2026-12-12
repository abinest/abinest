## MODIFIED Requirements

### Requirement: Plugin state and available actions
Each entry MUST derive one primary state and its actions from `install` and `registry`, in this priority order, and the derivation MUST be a pure function covered by tests:

1. `install` null and `registry` null: not shown (cannot occur from the API; ignored).
2. `install` null and `registry.latestVersion` null: state Incompatible; no action; the page MUST explain that no release fits this host.
3. `install` null: state Available; action Install.
4. `install.present` false: state Missing, whatever `install.source` and `install.enabled` are; Uninstall, and Install when the registry is available and `registry.latestVersion` is not null; no Enable, Disable or Update; the page MUST explain that the plugin's folder is no longer in the plugins directory and that it can be removed from the list or installed again.
5. `install.source` `LOCAL`: state Local; Enable or Disable by `install.enabled`; no Update and no Uninstall; the page MUST explain that the plugin was not installed from the registry.
6. `install.enabled` true and `install.running` false: state Failed to start; Disable, Update (when one is available) and Uninstall.
7. `install.enabled` false: state Disabled; Enable, Update (when one is available) and Uninstall.
8. Otherwise: state Running; Disable, Update (when one is available) and Uninstall.

An Update is available when `registry.latestVersion` is not null, `install.version` is not null, and `latestVersion` is greater than `install.version` by comparing major, minor and patch as numbers. When both versions are equal, or `install.version` is greater, no Update is offered. Update MUST be labelled with the target version.

#### Scenario: Not installed and compatible
- **WHEN** an entry has `install` null and `registry.latestVersion` `0.1.0`
- **THEN** it is Available with an Install action

#### Scenario: No compatible release
- **WHEN** an entry has `install` null and `registry.latestVersion` null
- **THEN** it is Incompatible and offers no action

#### Scenario: Update available
- **WHEN** a registry-sourced entry is installed at `0.1.0` and `latestVersion` is `0.2.0`
- **THEN** it offers Update to `0.2.0`

#### Scenario: Installed is newer or equal
- **WHEN** a registry-sourced entry is installed at `0.3.0` and `latestVersion` is `0.2.0`
- **THEN** it offers no Update

#### Scenario: Version compare is numeric
- **WHEN** installed is `0.9.0` and `latestVersion` is `0.10.0`
- **THEN** it offers Update to `0.10.0`

#### Scenario: Local plugin
- **WHEN** an entry has `install.source` `LOCAL` and `install.present` true
- **THEN** it offers only Enable or Disable and no Update or Uninstall

#### Scenario: Failed start
- **WHEN** an entry has `install.enabled` true, `install.running` false and `install.present` true
- **THEN** it is shown as Failed to start with Disable and Uninstall available

#### Scenario: Local plugin whose folder is missing
- **WHEN** an entry has `install.source` `LOCAL`, `install.present` false and `registry` null
- **THEN** it is Missing with only Uninstall available and the missing-folder explanation is shown

#### Scenario: Missing plugin that the registry offers
- **WHEN** an entry has `install.present` false, the registry is available and `registry.latestVersion` is `0.1.0`
- **THEN** it is Missing with Uninstall and Install available and no Update, Enable or Disable

#### Scenario: Registry install whose folder is gone
- **WHEN** an entry has `install.source` `REGISTRY`, `install.enabled` true, `install.running` false and `install.present` false
- **THEN** it is Missing, not Failed to start

#### Scenario: Missing plugin while the registry is unreachable
- **WHEN** an entry has `install.present` false and the list response has `registry.available` false
- **THEN** it is Missing with only Uninstall available
