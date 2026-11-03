# Spec Delta

## ADDED Requirements

### Requirement: Confirmed chat messages offer a hover reply control
On a confirmed message in a `CHAT`, `PRIVATE`, or `GROUP` room whose `archivedAt` is null, hovering the message row MUST show a reply control at the far right of that row. The control MUST have an accessible name in the active locale. The control MUST appear on the caller's own confirmed messages and on another author's confirmed messages. The control MUST NOT appear on an outbox or in-flight row, or in an archived room. Activating it MUST put the stream composer into quote mode for that message. Touch-only gestures and a keyboard-only reply control that appears without hover are out of scope.

#### Scenario: Hover shows reply on another author's row
- **WHEN** a member hovers a confirmed chat message they did not author in a non-archived room
- **THEN** a reply control appears at the far right of that row

#### Scenario: Hover shows reply on own row
- **WHEN** a member hovers their own confirmed chat message in a non-archived room
- **THEN** a reply control appears on that row

#### Scenario: Archived room has no reply control
- **WHEN** a member views a confirmed message in a room whose `archivedAt` is set
- **THEN** no reply control appears

#### Scenario: Outbox row has no reply control
- **WHEN** a member hovers an in-flight or failed outgoing row
- **THEN** no reply control appears on that row

### Requirement: A quoted chat row shows one quote layer
A confirmed or outgoing `CHAT`, `PRIVATE`, or `GROUP` message whose `parentId` is set MUST show one quote bar above its body with the quoted author's label and the `replyTo` body preview. The bar MUST NOT show the quoted message's parent. Activating the bar MUST open that parent's message permalink in the same room (`/rooms/:roomId/messages/:parentId`). A message whose `parentId` is empty MUST NOT show a quote bar. A quoted message MUST start an author run: it MUST show the author's face even when the previous visible row has the same author. Announcement thread replies MUST NOT show this quote bar.

#### Scenario: Quote bar shows the clicked parent
- **WHEN** a chat message on screen quotes a message whose body is `bak su bug`
- **THEN** that row shows one quote bar with that author's label and a first-line preview of `bak su bug`, and does not show a second nested quote

#### Scenario: Quote bar opens the parent permalink
- **WHEN** a member activates that quote bar
- **THEN** the panel opens `/rooms/:roomId/messages/:parentId` for that quoted message

#### Scenario: Quoted row is a lead
- **WHEN** two consecutive visible chat rows have the same author and the second row quotes another message
- **THEN** the second row shows a face and a quote bar

#### Scenario: Unquoted row has no bar
- **WHEN** a confirmed chat message has empty `parentId`
- **THEN** that row has no quote bar
