# Spec Delta

## ADDED Requirements

### Requirement: Own confirmed messages offer a hover edit control
On a confirmed message the signed-in user authored, in a room whose `archivedAt` is null, hovering the message row MUST show an edit control at the far right of that row. The control MUST have an accessible name in the active locale. The control MUST NOT appear on another author's message, on an outbox or in-flight row, or in an archived room. Activating it MUST put the matching composer into edit mode for that message. The source row MUST stay visually marked as the edit target until edit mode ends. A room, including a `PRIVATE` or `GROUP` room, MUST allow at most one edit mode at a time; starting another edit MUST replace the target and the loaded text. Touch-only gestures and a keyboard-only edit control that appears without hover are out of scope.

#### Scenario: Author sees the control on hover
- **WHEN** a member hovers their own confirmed chat message in a non-archived room
- **THEN** an edit control appears at the far right of that row

#### Scenario: Other author's row has no control
- **WHEN** a member hovers a confirmed message they did not author
- **THEN** no edit control appears on that row

#### Scenario: Archived room has no control
- **WHEN** a member views their own message in a room whose `archivedAt` is set
- **THEN** no edit control appears

#### Scenario: Outbox row has no control
- **WHEN** a member hovers an in-flight or failed outgoing row
- **THEN** no edit control appears on that row

### Requirement: Edited messages show an edited label
A confirmed message whose `editedAt` is not null MUST show a small label in the active locale after its body (and after a non-empty announcement-root body, or after the title when the root body is empty). The label MUST NOT replace the time label. A message whose `editedAt` is null MUST NOT show that label. After a successful patch, the row on screen MUST show the new body and the label without requiring a reload.

#### Scenario: Patched chat row shows the label
- **WHEN** a chat message on screen has a non-null `editedAt`
- **THEN** a small edited label appears after that body and the original time label remains

#### Scenario: Unpatched row has no label
- **WHEN** a confirmed message has null `editedAt`
- **THEN** no edited label appears on that row

### Requirement: Chat private and group edit uses the room composer
In a `CHAT`, `PRIVATE`, or `GROUP` room that is not archived, activating edit on a confirmed own message MUST use the stream composer at the bottom of the page. While that composer is in edit mode the member MUST NOT send a new chat body from it. Changing the room, signing out, or reloading MUST leave edit mode without sending a patch and MUST NOT keep the unsaved edit text. The list composer at the top of a thread room MUST remain the new-thread form and MUST NOT become the edit composer.

#### Scenario: Pencil fills the bottom composer
- **WHEN** a member activates edit on their chat message
- **THEN** the bottom composer enters edit mode for that message and a new body cannot be sent until that mode ends

#### Scenario: Room change drops the unsaved edit
- **WHEN** a member is editing a chat message and then opens another room
- **THEN** no patch is sent and the previous room's composer is not in edit mode

### Requirement: Thread root and reply edit uses the thread card
In a non-archived `ANNOUNCEMENT` room, activating edit on a thread root or on a reply MUST open the composer inside that thread's card, not the list-level new-thread form. Editing a root MUST show title and body fields in that card. Editing a reply MUST show the body-only composer in that card. The card MUST have at most one edit mode; starting a root edit while a reply is being edited, or the reverse, MUST replace that mode and stash the previous new-reply draft. The list-level new-thread card MUST stay independent of in-card edit mode.

#### Scenario: Root edit opens in the card
- **WHEN** a member activates edit on a thread they authored
- **THEN** that card shows an edit composer with the stored title and body, and the list-level new-thread form is not that composer

#### Scenario: Reply edit opens in the card
- **WHEN** a member activates edit on their reply
- **THEN** that card's composer enters edit mode for that reply body

#### Scenario: One edit per card
- **WHEN** a member is editing a reply in a card and then activates edit on that card's root
- **THEN** the card shows the root edit composer and is no longer editing the reply
