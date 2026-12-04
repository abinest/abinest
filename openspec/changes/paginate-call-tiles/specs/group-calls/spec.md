# Spec Delta

## MODIFIED Requirements

### Requirement: Group call tiles form a grid
The call view MUST lay out the tiles of a group call as a grid that fits the view, paged when they do not all fit, with the current user first. Every shown tile MUST show that participant's speaking, muted and camera state while this tab holds the call's media.

#### Scenario: Five participants
- **WHEN** five participants are `JOINED` in a group call on a wide screen
- **THEN** the call view shows five tiles that wrap within the view without scrolling

#### Scenario: Another participant mutes
- **WHEN** Cem mutes himself in a group call with Ada and Bora
- **THEN** Cem's tile on Ada's view and on Bora's view shows muted
