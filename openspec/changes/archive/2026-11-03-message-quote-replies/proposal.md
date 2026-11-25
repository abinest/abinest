# Proposal

## Why

In the chat, private and group stream there is no way to link to a message. `parentId` is valid only in an announcement thread; if sent in a flat room it is `409 ROOM_KIND_INVALID`. The user is left with a mention or quote text inside the body; the target message cannot be jumped to.

## What Changes

- The Prisma schema does not change. `Message.parentId` (nullable FK, `onDelete: Cascade`, the existing index) may be filled on a chat / private / group row as well. There is no new column, index, enum, cascade or migration. There is no backfill. The delta spec must list this data rule: "the schema stays, a chat `parentId` value is no longer forbidden".
- `CHAT` / `PRIVATE` / `GROUP` create accepts an optional `parentId`. The parent may be any message in the same room (including a quoted message). Another room, an unknown id → `404 MESSAGE_NOT_FOUND`. There is still no `title`. The parent's `lastActivityAt` / `sequence` is not touched. The announcement room, `GET /messages/:id/replies` and the reply-to-reply ban stay the same.
- **BREAKING (API shape):** `messageSchema` in the list, get, create, patch responses and the `message.created` / `message.updated` body carries `replyTo`. On a chat quote `{ id, author, bodyPreview }`; `null` if `parentId` is empty or on an announcement message. `bodyPreview` is the first line of the parent body, at most 80 characters (`…` when cut). Author is the existing public user (`id`, `email`, `name`, `avatarUpdatedAt`). `replyTo` is a join at read time; there is no snapshot column.
- A quote does not produce a new notification type and does not add a mention token automatically. Unread is the existing create path; whoever wants a ping puts a mention in the body.
- Panel: hover Reply on a confirmed chat row (not on archive and outbox rows). In the composer, a quote strip similar to the edit strip; the field + send stay on the same row. Reply and edit do not stand at the same time. A single-layer quote on the row (author + preview); clicking opens the existing permalink. There is no nested quote stack. A quoted row is always lead. The outbox `chat` draft carries `parentId`.

`design.md` must show with a diagram create → parent join → `replyTo` and the panel Reply / strip / the quote update with `message.updated`.

## Capabilities

### New Capabilities

- (none)

### Modified Capabilities

- `room-messages`: The chat `parentId` ban is lifted; `replyTo`; quote create rules; the list still returns every message in the room.
- `realtime-room-events`: A chat quote has `threadId` null; `message.updated` updates the `replyTo` summaries in the cache.
- `message-composer`: The quote strip; Reply does not print a mention; edit XOR reply.
- `panel-directory-shell`: Hover Reply, a single-layer quote on the row, permalink, the lead rule.
- `message-outbox`: The chat draft `parentId` / quote preview; live matching by `parentId`.

## Impact

- `@abinest/contracts`: `createChatMessageSchema.parentId` optional; `messageSchema.replyTo`; the PATCH schema continues not to take `parentId` (`updateChatMessageSchema` must not stay an alias of create).
- `apps/api`: `MessagesService.createChat` validates and persists the parent; `toMessage` joins the parent; a Bruno create example. No Prisma / migration.
- `apps/panel`: `MessageStream` hover + strip + quote row, outbox, `matchesInFlight`, `applyMessageUpdated` child `replyTo` patch, i18n.
- The announcement thread, mention inbox, notification types, message deletion and the directory badge are outside this round.
