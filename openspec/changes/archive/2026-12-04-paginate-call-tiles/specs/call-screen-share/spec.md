# Spec Delta

## MODIFIED Requirements

### Requirement: The viewer sees the whole shared screen
While the other participant is sharing, the call view MUST show their screen large and uncropped, with an active-locale accessible label naming the sharer. The participant tiles MUST stay visible as a single row of smaller tiles below the screen, paged when they do not fit, in the same order as the grid, keeping the speaking and muted indicators, and MUST NOT cover the screen.

#### Scenario: Wide shared screen
- **WHEN** Bora shares a wide screen and Ada's call view is narrow
- **THEN** Ada sees all of Bora's screen, scaled down, with a row of small tiles for both participants below it

#### Scenario: Speaking while sharing
- **WHEN** Bora speaks while sharing
- **THEN** Bora's small tile on Ada's view shows the speaking indicator

#### Scenario: More tiles than the row holds
- **WHEN** twenty participants are `JOINED` while one of them shares
- **THEN** one row of tiles is shown with page controls below it

#### Scenario: Share starts on a later page
- **WHEN** Ada is on the second page of the grid and Bora starts sharing
- **THEN** the row shows its first page
