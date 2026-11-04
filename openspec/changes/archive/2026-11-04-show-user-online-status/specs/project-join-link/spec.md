# Spec Delta

## ADDED Requirements

### Requirement: Members screen shows public status
The project members table MUST show the compact shared presence indicator for each listed member. The panel MUST watch those member user ids while the members screen is open and MUST drop them from the watch set when the screen closes, unless another visible surface still shows them. Member HTTP payloads MUST NOT include stored availability or public status.

#### Scenario: Member row shows status
- **WHEN** a membership admin opens the members screen and a listed member is publicly `BUSY`
- **THEN** that row shows the compact Busy indicator

#### Scenario: Member payload omits preference
- **WHEN** the members list HTTP response is returned
- **THEN** each item does not include `availability` or a public status field
