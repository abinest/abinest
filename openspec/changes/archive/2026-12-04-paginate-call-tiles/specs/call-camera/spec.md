# Spec Delta

## ADDED Requirements

### Requirement: Only cameras on screen are received
This tab MUST receive another participant's camera video only while their tile is on the shown page of the call view. Away from the call view it MUST receive none. Pausing reception MUST NOT change whether their camera counts as on, their place in the order, or any audio, and MUST NOT affect what others receive.

#### Scenario: Camera on a later page
- **WHEN** Cem's camera is on and Cem's tile is on the second page while Ada views the first
- **THEN** Ada's tab does not download Cem's video

#### Scenario: Turning to that page
- **WHEN** Ada goes to the second page
- **THEN** Cem's video plays on Cem's tile

#### Scenario: Leaving the call view
- **WHEN** Ada opens a room page during the call and later returns
- **THEN** no camera was downloaded while she was away, and the shown cameras play again
