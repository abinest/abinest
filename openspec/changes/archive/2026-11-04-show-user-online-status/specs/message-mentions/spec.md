# Spec Delta

## ADDED Requirements

### Requirement: Mention suggestions show public status
The mention suggestion list MUST show the compact shared presence indicator for each user candidate. The `@everyone` candidate MUST NOT show a presence indicator. Rendered mention tags inside a message body MUST NOT show a presence indicator. The panel MUST watch the user ids currently listed as mention candidates while that list is open and MUST drop those ids from the watch set when the list closes, unless another visible surface still shows them.

#### Scenario: User candidate shows status
- **WHEN** the mention popover lists a participant whose public status is `AVAILABLE`
- **THEN** that row shows the compact Available indicator

#### Scenario: Everyone has no status
- **WHEN** the mention popover includes `@everyone`
- **THEN** that row has no presence indicator

#### Scenario: Body tag has no status
- **WHEN** a confirmed message renders a user mention tag
- **THEN** that tag has no presence indicator
