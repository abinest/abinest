# Spec Delta

## MODIFIED Requirements

### Requirement: Message create validates mentions and persists MessageMention rows
Every successful message create path (chat, private, group, announcement root with a non-empty body, and announcement reply) MUST parse mention tokens from the stored `body`, reject invalid targets with `422` and `MENTION_INVALID` without persisting the message, and on success MUST persist the corresponding `MessageMention` rows in the same transaction as the message. An announcement root whose body is empty MUST NOT create mention rows. A chat, private, group, or announcement-reply message whose stored body is empty because it is file-only MUST NOT create mention rows. Mention token shape, participant and self rules, everyone-mention indexing, and notification fan-out MUST follow the `message-mentions` capability. Create responses and list items MUST continue to expose `body` as the stored markdown string including mention tokens; they MUST NOT be required to embed a separate mentions array.

#### Scenario: Chat post with a valid mention indexes the user
- **WHEN** a project member posts to a `CHAT` room a body that mentions another room participant
- **THEN** the message is persisted and one `USER` `MessageMention` row exists for that participant

#### Scenario: Invalid mention blocks chat create
- **WHEN** a project member posts to a `CHAT` room a body that mentions a user who is not a participant of that room
- **THEN** the system responds with `422` and `MENTION_INVALID` and no message is persisted

#### Scenario: Private post with everyone indexes once
- **WHEN** a private-room participant posts a body containing `<mention:everyone>`
- **THEN** the message is persisted and exactly one `EVERYONE` `MessageMention` row exists for that message

#### Scenario: Empty announcement body has no mentions
- **WHEN** a project member posts an announcement root with a title and an empty body
- **THEN** the root is persisted and no `MessageMention` row is created for it

#### Scenario: File-only chat has no mentions
- **WHEN** a project member posts a `CHAT` message with an empty body and one claimable file
- **THEN** the message is persisted and no `MessageMention` row is created for it

## REMOVED Requirements

### Requirement: Chat and group posts dispatch a matching slash command after commit
**Reason**: A plain `/name` prefix no longer invokes a command. Invocation moves to a leading `<command:name>` token.
**Migration**: See `message-commands`: "A leading command token invokes a command", "Create rejects an invalid leading command token", and "Chat and group commands dispatch after commit".

### Requirement: Bot-authored messages do not dispatch commands
**Reason**: Moved to the `message-commands` capability with the token-based invocation.
**Migration**: See `message-commands`: "Bot-authored commands do not dispatch".

### Requirement: Command handle failure does not roll back the caller message
**Reason**: Moved to the `message-commands` capability with the token-based invocation.
**Migration**: See `message-commands`: "Command handle failure does not roll back the caller message".
