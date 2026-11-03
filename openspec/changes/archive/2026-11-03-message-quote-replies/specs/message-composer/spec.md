# Spec Delta

## ADDED Requirements

### Requirement: Compact composer can quote one confirmed message
The compact composer for a `CHAT`, `PRIVATE`, or `GROUP` room MUST enter quote mode for at most one confirmed message at a time. Quote mode MUST keep the same rich field and send control on one row. A dismissible quote banner MUST sit above that row and MUST show the target author's label and that target's `replyTo`-style first-line preview. The banner MUST NOT be a formatting bar. Starting quote mode MUST NOT insert a mention token for the target author and MUST NOT replace the current new-message draft. Cancel MUST leave quote mode without sending, MUST keep the draft, and MUST clear the quote target. Submitting a valid body while quoting MUST send that body with the target's id as `parentId`, MUST clear the body, MUST leave quote mode, and MUST leave the field editable. The composer MUST NOT be in edit mode and quote mode at the same time. Starting a quote MUST leave edit mode without sending a patch and MUST restore the previous new-message draft. Starting edit MUST clear the quote target. Quote mode MUST NOT be available when the composer is disabled. An outbox or in-flight row MUST NOT become a quote target.

#### Scenario: Reply opens the quote banner
- **WHEN** a member starts a quote of a confirmed chat message whose body is `bak su bug`
- **THEN** the compact composer shows a banner with that author and a first-line preview, the field and send control stay on one row, and the body is not prefilled with a mention

#### Scenario: Cancel keeps the draft
- **WHEN** a member had typed a new-message draft, starts a quote, then cancels the quote
- **THEN** no message is sent, the quote banner is gone, and the draft remains

#### Scenario: Send includes the parent
- **WHEN** a member in quote mode submits a valid body
- **THEN** the send includes that confirmed message's id as `parentId`, the field is cleared, and the banner is gone

#### Scenario: Quote leaves edit mode
- **WHEN** a member is editing a chat message and then starts a quote of another confirmed message
- **THEN** no patch is sent, the previous new-message draft is restored, and the composer shows the quote banner

#### Scenario: Edit clears the quote
- **WHEN** a member is quoting a message and then starts editing a confirmed own message
- **THEN** the quote banner is gone and the composer is in edit mode for that own message
