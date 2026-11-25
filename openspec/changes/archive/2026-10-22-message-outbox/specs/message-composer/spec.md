# Spec Delta

## REMOVED Requirements

### Requirement: A disabled composer cannot be edited
**Reason**: The send button staying busy during send is replaced by the row marker in the outbox. A disabled composer still cannot be edited.
**Migration**: The same protection and the new send state are in the requirement `A disabled composer cannot be edited and a send leaves the field ready`.

## ADDED Requirements

### Requirement: A disabled composer cannot be edited and a send leaves the field ready
When the compact composer is disabled, its field MUST NOT accept edits and its send control MUST NOT submit. Submitting a valid body MUST clear that body from the field and MUST leave the field editable unless the composer is disabled for another reason. While a send is in flight, the send control MUST NOT show a busy state and MUST remain able to submit another valid body. A draft entered after that submit MUST remain when the in-flight send settles.

#### Scenario: Disabled field ignores input
- **WHEN** the compact composer is disabled
- **THEN** the member cannot change the body and cannot send

#### Scenario: The send control stays available
- **WHEN** a member sends a valid body
- **THEN** the field is cleared, the send control is not busy, and the member can type and submit another body

#### Scenario: A later draft survives the in-flight send
- **WHEN** a member submits a valid body, types a new draft, and that first send then settles
- **THEN** the new draft is still in the field
