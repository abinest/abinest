# message-mentions Specification

## Purpose

Persistently index participant and `@everyone` mention tokens in room messages, validate them on create, serve a candidate list, and send in-app notifications to the tagged users.

## Requirements

### Requirement: MessageMention schema is persisted
The Prisma schema MUST include a `MessageMentionKind` enum with values `USER` and `EVERYONE`. The Prisma schema MUST include a `MessageMention` model mapped to table `message_mentions` with: required `id` string primary key defaulting to cuid; required `messageId` string foreign key to `Message.id` with `onDelete: Cascade`; required `kind` of `MessageMentionKind`; optional `userId` string foreign key to `User.id` with `onDelete: Cascade`; required `createdAt` datetime defaulting to now. When `kind` is `USER`, `userId` MUST be non-null. When `kind` is `EVERYONE`, `userId` MUST be null. The database MUST enforce uniqueness of `(messageId, userId)` for rows whose `userId` is non-null. Creating a message MUST persist at most one `MessageMention` row whose `kind` is `EVERYONE` for that message. The database MUST index `MessageMention` by `messageId` and by `userId`. `Message` MUST relate to zero or more `MessageMention` rows. `User` MUST relate to zero or more `MessageMention` rows as the mentioned user. Schema changes MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT include a data backfill of existing messages.

The move to the `<mention:id>` token shape MUST NOT change the Prisma schema, MUST NOT add a migration, and MUST NOT rewrite stored message bodies or existing `MessageMention` rows.

#### Scenario: USER row stores the mentioned user
- **WHEN** a message is created whose body mentions one room participant
- **THEN** one `MessageMention` row exists with `kind` `USER` and that participant's `userId`

#### Scenario: EVERYONE is a single row without userId
- **WHEN** a message is created whose body contains `<mention:everyone>`
- **THEN** exactly one `MessageMention` row exists for that message with `kind` `EVERYONE` and null `userId`

#### Scenario: Message delete cascades mentions
- **WHEN** a room is deleted and its messages are removed
- **THEN** those messages' `MessageMention` rows are removed by cascade

#### Scenario: Old bodies are not rewritten
- **WHEN** the change is deployed onto a database whose bodies hold `@<user:u1>`
- **THEN** those bodies are unchanged and no migration is applied for this change

### Requirement: Mention tokens in the stored body are stable
A user mention in a stored message `body` MUST be the inline token `<mention:<id>>`, where `<id>` is the mentioned user's id. The everyone mention MUST be the token `<mention:everyone>`, and `everyone` MUST NOT be treated as a user id. Display text MUST NOT be stored in the token. Literal `@everyone` text and the legacy `@<user:<id>>` form MUST NOT be mentions. Mentions MUST follow the `message-inline-tokens` rules, so tokens inside code are not mentions. A body MUST NOT be required to contain any mention. Duplicate `<mention:<id>>` tokens for one user in a body MUST produce a single `USER` row, and multiple `<mention:everyone>` tokens MUST produce a single `EVERYONE` row. Wherever this capability says a body contains or posts `@everyone`, it means the body contains `<mention:everyone>`.

#### Scenario: User mention token shape
- **WHEN** a member selects participant Ada whose id is `u1` from the mention popover
- **THEN** the submitted body contains `<mention:u1>` and does not contain Ada's display text as part of the token

#### Scenario: Everyone token shape
- **WHEN** a member selects `@everyone` from the mention popover
- **THEN** the submitted body contains `<mention:everyone>`

#### Scenario: Literal everyone text is not a mention
- **WHEN** a member posts a body whose text is `@everyone hi` with no mention token
- **THEN** no `EVERYONE` `MessageMention` row is stored and no `message.mentioned` notification is created

#### Scenario: Legacy user form is not a mention
- **WHEN** a client posts a body containing `@<user:u1>`
- **THEN** no `USER` `MessageMention` row is stored for `u1`

#### Scenario: Duplicate user tokens collapse in the index
- **WHEN** a body mentions the same participant user id twice
- **THEN** exactly one `USER` `MessageMention` row is stored for that message and user

### Requirement: Create rejects invalid mention targets
When creating a message (chat, private, group, announcement root, or announcement reply), every `<mention:<id>>` token in the body whose id is not `everyone` MUST identify a user who has a `RoomParticipant` row on that room, and MUST NOT identify the message author. Otherwise the system MUST respond with `422` and `MENTION_INVALID` and MUST NOT persist the message or any `MessageMention` row. A body that contains `<mention:everyone>` MUST be accepted for indexing when the author can post in that room; fan-out targets are resolved separately. A mention token whose id is unknown or not a participant MUST be rejected the same way.

#### Scenario: Non-participant user mention is rejected
- **WHEN** a caller posts a body that includes `<mention:<id>>` for a user with no `RoomParticipant` row on that room
- **THEN** the system responds with `422` and `MENTION_INVALID` and no message row is created

#### Scenario: Self mention is rejected
- **WHEN** a caller posts a body that mentions their own user id
- **THEN** the system responds with `422` and `MENTION_INVALID` and no message row is created

#### Scenario: Valid participant mention persists
- **WHEN** a caller posts a body that mentions another participant of that room
- **THEN** the message and a matching `USER` `MessageMention` are persisted

#### Scenario: Mention inside code is not validated
- **WHEN** a caller posts a body whose only mention-shaped text is `` `<mention:stranger>` `` for a non-participant
- **THEN** the message is persisted and no `MessageMention` row is created

### Requirement: Mention rows are written in the message create transaction
A successful message create whose body contains valid mention tokens MUST insert the corresponding `MessageMention` rows in the same database transaction as the message row. When the create transaction rolls back, those mention rows MUST NOT remain. A successful create with no mention tokens MUST NOT insert `MessageMention` rows.

#### Scenario: Mention and message commit together
- **WHEN** a valid mentioned body is posted and the create transaction commits
- **THEN** the message and its `MessageMention` rows are both visible

#### Scenario: Failed create leaves no mentions
- **WHEN** message create fails or rolls back after parsing mentions
- **THEN** no `MessageMention` row for that attempt remains

### Requirement: Caller lists mention candidates for a visible room
A signed-in caller who can see a room MUST be able to list mention candidates for that room. The response MUST include the global candidate `@everyone` and the room's `RoomParticipant` users as public user fields (`id`, `email`, `name`), excluding the caller. When no query filter is given, the user list MUST return at most the first 5 participants by a stable order (name ascending, then id). When a non-empty query string is given, the user list MUST include only participants whose name or email matches the query case-insensitively, still excluding the caller, and MAY return more than 5 matches up to a documented maximum of 20. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Initial open shows everyone and five users
- **WHEN** a participant opens the mention popover in a room that has eight other participants and no query
- **THEN** the candidates include `@everyone` and at most five of those other participants

#### Scenario: Query filters participants
- **WHEN** the caller types a query that matches two other participants' names
- **THEN** those two appear in the user candidates and unmatched participants do not

#### Scenario: Caller is excluded
- **WHEN** the caller lists mention candidates
- **THEN** the caller's own user is not in the user candidate list

#### Scenario: Hidden room
- **WHEN** a signed-in user who cannot see the room lists mention candidates
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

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

### Requirement: USER mention views include public identity
Each USER mention object on a message create, list, get, patch, or realtime payload MUST include `userId`, `label`, `email`, `name`, and `avatarUpdatedAt`. `label` MUST remain the display text used on the tag (name when non-blank, otherwise email). `avatarUpdatedAt` MUST be an ISO datetime string when that user has an avatar, or null when they do not. The object MUST NOT include avatar URLs or storage keys. EVERYONE mentions MUST NOT appear in that USER mention list. This change MUST NOT alter the `MessageMention` table, mention tokens in `body`, or mention candidate search.

#### Scenario: Mention includes the avatar stamp
- **WHEN** a caller lists a message that mentions a participant who has an avatar
- **THEN** that USER mention includes that user's id, label, email, name, and a non-null `avatarUpdatedAt`

#### Scenario: Mention without an avatar
- **WHEN** a caller lists a message that mentions a participant whose `avatarUpdatedAt` is null
- **THEN** that USER mention includes `avatarUpdatedAt` null and still includes email and name

### Requirement: Rendered USER mention tags are person-profile hotspots
A confirmed or outgoing message body that renders a USER mention tag MUST treat that tag as a person-profile hotspot for the mentioned user, using the mention view's public identity fields. The tag MUST still omit the presence indicator. The `@everyone` tag MUST NOT be a person-profile hotspot. Activating a candidate in the mention suggestion list MUST still insert that mention and MUST NOT open the person preview or dialog.

#### Scenario: Body tag opens the person dialog
- **WHEN** a signed-in user activates a USER mention tag in a confirmed message body
- **THEN** the person-profile dialog opens for that mentioned user and the route is unchanged

#### Scenario: Everyone tag stays inert
- **WHEN** a signed-in user activates an `@everyone` tag in a message body
- **THEN** the person preview and dialog stay closed

#### Scenario: Suggestion still inserts
- **WHEN** a signed-in user activates a user row in the mention suggestion list
- **THEN** that mention is inserted into the composer and the person dialog does not open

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
