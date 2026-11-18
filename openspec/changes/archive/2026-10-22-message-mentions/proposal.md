# Proposal

## Why

There is no way to tag a room participant or `@everyone` with `@` in the message body. The mention fact is not persistent; the tagged user also gets no in-app notification. The composer is already a TipTap markdown field; the mention atom and the server index should be added now.

## What Changes

- A `MessageMention` table and a `MessageMentionKind` enum (`USER` | `EVERYONE`) are added to Prisma. In the message create transaction, rows are written from the mention tokens in the body. The migration is produced with the create-only script; there is no backfill.
- A stable token is used in the body: `@[Display](user:<id>)` for a user, `@everyone` for global. There is no other global mention in v1.
- At create time, every `user:<id>` must be a `RoomParticipant` row of that room and must not be the author's own id; otherwise the message is not created (`422`). `@everyone` is indexed at most once and covers the participants of that room.
- After the create commit, a `message.mentioned` in-app notification is written to the mention targets. The author is excluded. Even if the same user appears with both `USER` and `@everyone`, they get a single notification.
- A mention candidate list endpoint arrives for a visible room: `@everyone` + the participants of that room (excluding the author). On first open, at most 5 users; filtered by query.
- `RichMessageField` opens a mention popover with `@` (candidate list + filter). The stream renderer prints the mention tokens as visual mentions.
- Message editing/deletion, `@here`, mentions through project membership, an email/SMS mention channel and a separate "mentions" inbox are outside this change.

## Capabilities

### New Capabilities

- `message-mentions`: Mention tokens, `MessageMention` persistence, create validation, the candidate list, the composer popover, printing in the stream and the `message.mentioned` in-app fan-out.

### Modified Capabilities

- `message-composer`: Mention is added to the authoring set; the `@` popover and the stable token shape in the submitted body are defined.
- `room-messages`: Message create covers mention validation and writing `MessageMention` in the same transaction.

## Impact

- `apps/api` Prisma: `MessageMention`, `MessageMentionKind`, `Message` / `User` relations, indexes, cascade. Create-only migration. The `messages` create path, the rooms candidate list, notification fan-out (`ProjectNotifier` pattern). Bruno requests. A new `ErrorCode` in contracts if needed.
- `@abinest/contracts`: mention token / candidate list / notification `data` shapes.
- `apps/panel`: `RichMessageField` TipTap mention, popover, `renderMessageMarkdown` / `MessageBody`, i18n, the room candidate query.
- The existing `Notification` table is used for delivery; there is no new notification table. If `NOTIFICATION_ENABLED` is off, rows are still written and the notification is skipped.
- `design.md` must contain the create → mention rows → fan-out diagram.
