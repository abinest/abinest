# Spec Delta

## ADDED Requirements

### Requirement: A mention notifies each target user
After a message create that persisted at least one `MessageMention` commits successfully, the system MUST create an in-app notification of type `message.mentioned` for each distinct target user. Target users MUST be every `userId` from `USER` mention rows, plus, when an `EVERYONE` row exists, every `RoomParticipant.userId` of that room except the author. The author MUST NEVER receive a `message.mentioned` notification for their own message.

#### Scenario: Direct mention notifies the user
- **WHEN** Alice posts a message that mentions Bob
- **THEN** Bob receives one unread `message.mentioned` notification whose `data` includes that `messageId` and `mentionKind` `USER`

#### Scenario: Everyone expands to other participants
- **WHEN** Alice posts `@everyone` in a room where Bob and Carol are the other participants
- **THEN** Bob and Carol each receive one `message.mentioned` notification with `mentionKind` `EVERYONE` and Alice does not

#### Scenario: Default install still notifies
- **WHEN** an instance has no Redis and no mail settings and Alice posts a body that mentions Bob
- **THEN** the `MessageMention` row for Bob is stored and Bob has one unread in-app `message.mentioned` notification

### Requirement: Mention notifications dedupe and carry the mention kind
If the same user appears both via `USER` and via `@everyone` expansion, the system MUST create at most one notification for that user for that message. Each notification's `data` MUST include `messageId`, `roomId`, and `mentionKind`. `mentionKind` MUST be `EVERYONE` only when the user was included solely by `@everyone`, and `USER` when they were mentioned directly, even if `@everyone` is also present.

#### Scenario: Overlap dedupes
- **WHEN** Alice posts a body that both `@`-mentions Bob and includes `@everyone`
- **THEN** Bob receives exactly one `message.mentioned` notification for that message with `mentionKind` `USER`

### Requirement: Mention notifications follow the delivery policy
Each `message.mentioned` notification MUST be delivered as the `notification-delivery` capability defines, so it is also emailed when email delivery is enabled. When a notification cannot be queued for one recipient, the other recipients MUST still be attempted.

#### Scenario: Mention is also emailed
- **WHEN** mail and notification email are enabled and Alice mentions Bob
- **THEN** Bob's notification has an in-app delivery and an email delivery

#### Scenario: One recipient fails to queue
- **WHEN** Alice mentions Bob and Carol and the queue rejects the job for Bob
- **THEN** Carol still receives her notification and the message is created

### Requirement: A content patch notifies only newly mentioned users
After a content patch that changed the stored body commits successfully, the system MUST create a `message.mentioned` notification only for target users who are in the new mention expansion and were not in the previous one. The expansion rules MUST be those of message create, with at most one notification per user and `mentionKind` `USER` when the user is in a `USER` row. The author MUST NEVER receive one for their own patch, and a user in both expansions MUST NOT receive another.

#### Scenario: Newly mentioned user is notified
- **WHEN** Alice patches a message that mentioned nobody so that it mentions Bob
- **THEN** Bob receives one unread `message.mentioned` notification whose `data` includes that `messageId` and `mentionKind` `USER`

#### Scenario: Already mentioned user is not notified again
- **WHEN** Alice patches a message that already mentioned Bob so that it still mentions Bob and also mentions Carol
- **THEN** Carol receives one `message.mentioned` notification and Bob does not receive another for that patch

#### Scenario: New everyone notifies the rest of the room
- **WHEN** Alice patches a message that had no `@everyone` so that the body contains `@everyone`, and Bob and Carol are the other participants
- **THEN** Bob and Carol each receive one `message.mentioned` notification with `mentionKind` `EVERYONE` unless they were already in the previous expansion

### Requirement: A content patch keeps notifications for dropped mentions
A user present only in the previous mention expansion MUST NOT have their existing notification deleted by a content patch.

#### Scenario: Dropped mention keeps the old notification
- **WHEN** Alice patches a message that mentioned Bob so that Bob is no longer mentioned
- **THEN** Bob's existing `message.mentioned` notification for that message remains

## REMOVED Requirements

### Requirement: Mentioned users receive an in-app notification
**Reason**: Notifications can no longer be disabled, and each notification now follows the delivery policy. The requirement is split into narrower ones so that its disabled-notifications clause and scenario can be dropped.
**Migration**: See "A mention notifies each target user", "Mention notifications dedupe and carry the mention kind", and "Mention notifications follow the delivery policy".

### Requirement: A content patch notifies only newly added mention targets
**Reason**: Notifications can no longer be disabled. The requirement is replaced by narrower ones so that its disabled-notifications clause can be dropped.
**Migration**: See "A content patch notifies only newly mentioned users", "A content patch keeps notifications for dropped mentions", and "Mention notifications follow the delivery policy".
