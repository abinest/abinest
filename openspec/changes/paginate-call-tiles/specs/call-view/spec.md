# Spec Delta

## MODIFIED Requirements

### Requirement: Participants are shown as tiles
The view MUST show one tile per participant whose state is `RINGING` or `JOINED`, spread over pages, with the current user first, except ringing participants that are summarised. A tile MUST show the participant's label, and their avatar or, while this tab holds the call's media and their camera is on, their camera video. The current user's tile MUST be identified with an active-locale label. Tiles MUST come from the call's participant list.

#### Scenario: Ringing callee
- **WHEN** Ada's call to Bora rings
- **THEN** the view shows Ada's tile and Bora's tile, and Bora's tile marks him as ringing

#### Scenario: Camera on
- **WHEN** Bora's camera is on during his live call with Ada
- **THEN** Ada's view shows Bora's tile with his video in place of his avatar, and his label over the video's lower edge

## ADDED Requirements

### Requirement: Tiles are 16:9 and paged
Tiles MUST be 16:9. A page MUST hold at most 4 columns by 4 rows, and fewer when the stage cannot hold tiles at least 160px wide. When the tiles need more than one page, the view MUST show previous and next controls with active-locale names and the current and total page numbers, and every page MUST use the same tile size. The view MUST NOT scroll to reach tiles.

#### Scenario: Twenty participants on a wide screen
- **WHEN** twenty participants are `JOINED` and the stage fits 4 by 4
- **THEN** the first page shows sixteen tiles, the label reads "1 / 2", and previous is disabled

#### Scenario: Phone
- **WHEN** the same call is viewed on a stage that fits 2 columns by 4 rows
- **THEN** each page shows at most eight tiles

#### Scenario: Everyone fits
- **WHEN** four participants are `JOINED` on a wide screen
- **THEN** all four are shown and no page controls appear

#### Scenario: The last page empties
- **WHEN** Ada is on the last page and its only participant leaves
- **THEN** the view shows the new last page

### Requirement: Participants with a camera on come first
Tiles MUST be ordered as the current user, then participants whose camera is on, then the other joined participants, then ringing participants, keeping the participant list order within each. When a camera turns on or off, participants with a camera on MUST again come before those without, keeping their relative order. Without media in this tab, no camera counts as on.

#### Scenario: Camera turns on from a later page
- **WHEN** Cem, on the second page, turns his camera on
- **THEN** Cem's tile moves ahead of every tile without a camera

#### Scenario: Not holding the call
- **WHEN** Ada views a group call she has not joined
- **THEN** tiles follow the participant list order

### Requirement: A speaker on a later page comes to the first page
When a participant on a later page is speaking, the view MUST swap them with a first-page participant who is neither the current user nor speaking: one without a camera before one with, then the one silent longest. The speaker MUST stay there after they stop, until displaced. This applies whichever page is shown. When no first-page participant qualifies, the order MUST NOT change.

#### Scenario: Speaker brought forward
- **WHEN** Ece, on the second page, speaks
- **THEN** Ece takes the place of a quiet first-page participant without a camera, who takes Ece's old place

#### Scenario: Speaker stops
- **WHEN** Ece stops speaking
- **THEN** no tile moves

#### Scenario: Viewing the later page
- **WHEN** Ada is on the second page and Ece, shown there, speaks
- **THEN** Ece moves to the first page and Ada stays on the second

### Requirement: Ringing participants are summarised when tiles do not fit
When joined and ringing participants together need more than one page, ringing participants MUST NOT get tiles, and the view MUST show their count in the active locale below the tiles. Otherwise they MUST keep their ringing tiles. The count MUST disappear when nobody is ringing.

#### Scenario: Large group starts ringing
- **WHEN** Ada starts a call in a group of fifty
- **THEN** Ada sees her own tile and that 49 people are ringing

#### Scenario: Small group
- **WHEN** Ada starts a call in a group of four on a wide screen
- **THEN** the three ringing participants have tiles and no count is shown
