# Spec Delta

## MODIFIED Requirements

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
