# Spec Delta

## ADDED Requirements

### Requirement: Spotlight people rows show public status
Each Spotlight people result MUST show the compact shared presence indicator for that user. Message results MUST NOT show a user presence indicator on the author. The dialog MUST watch the user ids currently listed in the people group while it is open with those results and MUST drop those ids from the watch set when the dialog closes, unless another visible surface still shows them.

#### Scenario: People hit shows status
- **WHEN** Spotlight lists a person whose public status is `BUSY`
- **THEN** that people row shows the compact Busy indicator

#### Scenario: Message hit has no people status
- **WHEN** Spotlight lists a matching message
- **THEN** that message row does not show a presence indicator for the author
