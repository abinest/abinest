# Spec Delta

## MODIFIED Requirements

### Requirement: Participants are shown as tiles
The view MUST show one tile per participant whose state is `RINGING` or `JOINED`, ordered with the current user first. A tile MUST show the participant's label, and either their avatar or, while this tab holds the call's media and their camera is on, their camera video in place of the avatar. The current user's tile MUST be identified as the current user with an active-locale label. Tiles MUST come from the call's participant list, not from a fixed two-person layout.

#### Scenario: Ringing callee
- **WHEN** Ada's call to Bora rings
- **THEN** the view shows Ada's tile and Bora's tile, and Bora's tile marks him as ringing

#### Scenario: Camera on
- **WHEN** Bora's camera is on during his live call with Ada
- **THEN** Ada's view shows Bora's tile with his video in place of his avatar, and his label below it
