# Spec Delta

## ADDED Requirements

### Requirement: Format icon row hosts plugin composer actions
The compact composer format icon row for a non-archived `CHAT` room MUST render host attach and every `composer-actions` contribution from plugins in that room's `activePluginIds`. Contributions MUST sit on the same row as the attach control. The field and the send control MUST stay on one row. A `PRIVATE`, `GROUP`, or thread-reply composer MUST NOT render plugin composer actions. An archived `CHAT` composer MUST remain absent. The composer MUST NOT import a plugin package by name.

#### Scenario: Active poll adds Anket on the format row
- **WHEN** a member views a compact composer for a non-archived chat whose `activePluginIds` includes `poll`
- **THEN** Anket sits in the format icon row with attach and the field and send control stay on one row

#### Scenario: Private composer has no plugin actions
- **WHEN** a member views a compact composer for a private room while `poll` is installed
- **THEN** the format icon row has attach and no Anket control
