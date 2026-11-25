# Design

## Context

See proposal.md — Why. Message create writes the sequence + `Message` in the `MessagesService` transaction; after commit, realtime and unread are published. Notifications are called from the feature with the `NotificationService.notify` + `ProjectNotifier` pattern. The panel body is TipTap markdown (`RichMessageField`) and `renderMessageMarkdown`. In the CHAT/ANNOUNCEMENT directory there is no participant list; PRIVATE/GROUP have one. The read cursor is held with `RoomParticipant` rows.

## Goals / Non-Goals

**Goals:**

- In the create path: parse body → validate → `MessageMention` in the same transaction.
- After commit, a deduped `message.mentioned` in-app fan-out that excludes the author.
- A per-room candidates API + a TipTap `@` popover + mention printing in the renderer.

**Non-Goals:**

- A mentions inbox / stream filter, an email-SMS channel, `@here`, re-syncing mentions on message edit.
- Making project membership the mention set.

## Decisions

### Schema: USER rows + a single EVERYONE row

`MessageMentionKind` = `USER` | `EVERYONE`. `userId` is required for `USER`; `@@unique([messageId, userId])`. For `EVERYONE`, `userId` is null; at most one row per message is guaranteed with dedupe at create time (PostgreSQL null unique allows multiple nulls; a partial unique is not enforced with Prisma create-only).

Alternative: expanding `@everyone` into N `USER` rows — the first-class "is there an everyone?" is lost; rejected.

### Body token

User: `@[Display](user:<cuid>)`. Global: the literal `@everyone`. The shared parse (`@abinest/contracts` or an api-local pure function) recognizes the same shape in create and in the panel renderer. The TipTap Mention extension's markdown serialize/deserialize is tied to this shape.

Alternative: a plain `@name` — fragile under rename and collisions; rejected.

### Create pipeline

```mermaid
sequenceDiagram
  participant Panel
  participant API as MessagesService
  participant DB
  participant Notify as MentionNotifier

  Panel->>API: POST message body
  API->>API: parse mention tokens
  API->>DB: load RoomParticipant ids
  alt invalid target or self
    API-->>Panel: 422 MENTION_INVALID
  else valid
    API->>DB: tx message + MessageMention rows
    API->>API: emit realtime after commit
    API->>Notify: fan-out after commit
    Notify->>DB: Notification per target user
    API-->>Panel: message
  end
```

Validation: each `user:<id>` ∈ room participants and `id !== authorId`. `@everyone` is only an index row; expansion happens in notify. An announcement with an empty body → no mention.

Fan-out targets = `USER.userId` ∪ (the participants if EVERYONE exists) − author; deduped with a Set. `mentionKind`: `USER` if there is a direct USER, otherwise `EVERYONE`. If `NOTIFICATION_ENABLED` is false, notify is a no-op; the mention rows stay.

`MentionNotifier` is feature-local like `ProjectNotifier`; a queue failure for one recipient does not cut off the others.

### Candidates endpoint

`GET` rooms/:id/mention/search, query `q` optional. Visibility is the same as the existing room get. Response: `{ everyone: true, users: PublicUser[] }`. No `q` → users at most 5, name asc + id. With `q` → name/email ILIKE, max 20, excluding the caller. The panel calls it with TanStack Query after `@`.

### Panel

`RichMessageField` has a TipTap Mention + Suggestion; the popover is Naive UI or a light list. While open, it blocks Enter submit (hooked to the existing keydown). `renderMessageMarkdown`: mention tokens become a sanitized span/chip; the `user:` link is not opened like http.

## Risks / Trade-offs

- [CHAT participants are sparse] → `@everyone` covers only those who have opened a cursor; a product decision. Mitigation: the participant set is explicit in the spec.
- [Fake Display text] → the id is validated, Display is free; XSS is cut off by renderer sanitization.
- [Notify after commit fails] → the mention row stays, the notification is missing; the same trade-off as the join notifier. Mitigation: per-recipient try/log.
- [MENTION_INVALID is a new code] → contracts + panel i18n are needed.

## Migration Plan

1. Prisma schema + `pnpm --filter @abinest/api db:create-migration -- --name message-mentions`.
2. Local/dev: hard reset (no backfill).
3. Deploy: the migration is applied in the ops process; the code stays compatible with bodies without mentions.
4. Rollback: no feature flag; reversing the migration is an ops decision. Mention rows are tied to the message by cascade.

## Open Questions

None — the exploration decisions are folded into the proposal/specs.
