# Spec Delta

## ADDED Requirements

### Requirement: Composer can edit one existing message
The compact composer for a `CHAT`, `PRIVATE`, or `GROUP` room, and the composer inside a thread card, MUST enter edit mode for at most one confirmed message at a time. Edit mode MUST load that message's stored markdown into the same rich field used for a new body, and for an announcement root MUST also load the stored title into the plain title field. The composer MUST show that the member is editing, MUST show enough of the target (the first line of the body, or the title for a root) for the member to know which message it is, and MUST offer a cancel control. Cancel MUST leave edit mode without sending a request, MUST restore the previous new-message draft, and MUST clear the edit target. A valid save MUST send the patch, MUST keep the save control busy until that write settles, MUST leave edit mode on success, and MUST restore the previous new-message draft. A failed save MUST keep edit mode, MUST keep the edited text, and MUST show the active-locale message for that error code in the composer. Enter in the compact edit field MUST submit the patch under the same code-block rules as a send. The authoring set, mention popover, and length limits MUST be the same as for create. A blank compact or reply body, and a blank root title, MUST NOT be sent. Edit mode MUST NOT enqueue an outbox send.

#### Scenario: Compact composer loads the body
- **WHEN** a member starts editing a chat message whose body is `merhaba`
- **THEN** the bottom composer shows that body, shows that the member is editing that message, and offers cancel

#### Scenario: Cancel restores the new-message draft
- **WHEN** a member had typed a new-message draft, starts editing, then cancels
- **THEN** no patch is sent and the composer shows the previous new-message draft

#### Scenario: Successful save restores the new-message draft
- **WHEN** a member had typed a new-message draft, starts editing, and the patch succeeds
- **THEN** the composer leaves edit mode and shows the previous new-message draft

#### Scenario: Failed save stays in edit mode
- **WHEN** a member submits an edit and the patch fails
- **THEN** the composer stays in edit mode with the edited text and shows the active-locale error in the composer

#### Scenario: Empty edit body is not sent
- **WHEN** a member submits a compact edit whose trimmed markdown is empty
- **THEN** the panel does not send a patch and the field shows validation

### Requirement: A live updated body uses the same renderer
A `message.updated` event that replaces a visible message MUST render the new stored markdown with the same renderer as create. The panel MUST NOT mount an editor on each message row to show the updated body.

#### Scenario: Updated stream shows bold
- **WHEN** a `message.updated` event replaces a chat body with `**merhaba**`
- **THEN** that row shows merhaba in bold
