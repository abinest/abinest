# Spec Delta

## ADDED Requirements

### Requirement: A content patch rewrites MessageMention rows
When a content patch whose trimmed body differs from the stored body commits, the system MUST parse mention tokens from the new stored `body` with the same token shape, participant, self, and `@everyone` rules as create. Invalid targets MUST produce `422` and `MENTION_INVALID` and MUST NOT change the message or any `MessageMention` row. On success the system MUST replace that message's `MessageMention` rows in the same transaction as the message patch so the index matches the new body: insert the rows the new body requires and remove rows the new body no longer requires. An announcement root whose new body is empty MUST end with no `MessageMention` rows. A no-op identical patch MUST NOT change `MessageMention` rows. When the patch transaction rolls back, mention rows MUST remain as they were before the attempt.

#### Scenario: New user mention is indexed
- **WHEN** the author patches a chat body that had no mentions to mention another room participant
- **THEN** one `USER` `MessageMention` row exists for that participant and the message body is the new text

#### Scenario: Removed mention is dropped from the index
- **WHEN** the author patches a body that mentioned Bob so that Bob is no longer mentioned
- **THEN** no `USER` `MessageMention` row remains for Bob on that message

#### Scenario: Invalid mention blocks the patch
- **WHEN** the author patches a body that mentions a user who is not a participant of that room
- **THEN** the system responds with `422` and `MENTION_INVALID` and the stored body and mention rows are unchanged

#### Scenario: Empty announcement body clears mentions
- **WHEN** the author patches an announcement root that mentioned Bob to a title-only empty body
- **THEN** the root is stored with an empty body and no `MessageMention` row remains for it

### Requirement: A content patch notifies only newly added mention targets
After a content patch that changed the stored body commits successfully, the system MUST create an in-app notification of type `message.mentioned` only for target users who are in the new mention expansion and were not in the previous mention expansion. Target expansion MUST use the same rules as create: every `userId` from `USER` rows, plus—when an `EVERYONE` row exists—every `RoomParticipant.userId` of that room except the author, with at most one notification per user and `mentionKind` `USER` when the user is in a `USER` row. The author MUST NEVER receive a `message.mentioned` notification for their own patch. A user present in both the previous and the new expansion MUST NOT receive another notification for that patch. A user present only in the previous expansion MUST NOT have their existing notification deleted. When notifications are disabled, the system MUST still rewrite `MessageMention` rows and MUST NOT require notification rows. When notification enqueue fails for one recipient, other recipients MUST still be attempted.

#### Scenario: Newly mentioned user is notified
- **WHEN** Alice patches a message that mentioned nobody so that it mentions Bob, and notifications are enabled
- **THEN** Bob receives one unread `message.mentioned` notification whose `data` includes that `messageId` and `mentionKind` `USER`

#### Scenario: Already mentioned user is not notified again
- **WHEN** Alice patches a message that already mentioned Bob so that it still mentions Bob and also mentions Carol
- **THEN** Carol receives one `message.mentioned` notification and Bob does not receive another for that patch

#### Scenario: New everyone notifies the rest of the room
- **WHEN** Alice patches a message that had no `@everyone` so that the body contains `@everyone`, and Bob and Carol are the other participants
- **THEN** Bob and Carol each receive one `message.mentioned` notification with `mentionKind` `EVERYONE` unless they were already in the previous expansion

#### Scenario: Dropped mention keeps the old notification
- **WHEN** Alice patches a message that mentioned Bob so that Bob is no longer mentioned
- **THEN** Bob's existing `message.mentioned` notification for that message remains
