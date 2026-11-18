# Design

## Context

See proposal.md — Why. `GET /notifications` knows only `filter[unread]`. `NotificationBell` reads the first 10 rows with two infinite queries; the badge is that unread page. `message.mentioned` carries `messageId`, `roomId`, `mentionKind` in `data`. There is no room name. The stored name of a private room is `private`. The directory label is resolved in `DirectoryTree`: channel, announcement and group `room.name`, a private room the `otherUser` name or email. `GET /directory` also returns archived and `hiddenAt`-filled rooms. The tree hides them. Prisma and the mention fan-out do not change.

## Goals / Non-Goals

**Goals:**

- A type filter on the single list endpoint. The bell and `@` are separate pages and separate badges.
- `@` is a mixed list, with emphasis and a dimmed title, a directory label, an eye and a permalink.
- The narrow drawer closes on the permalink row.

**Non-Goals:**

- Writing the room name into the notification row. Localizing the title. A shared inbox component.

## Decisions

### Type filter on the existing list

`notificationListFilterSchema` gets two optional fields: `type` and `excludeType`, both 1–120 characters. If both come, Zod gives `422` `VALIDATION_FAILED`. The service writes `where.type` as equality or `not`. ANDed with `unread`. When neither is present, no type condition enters the where. Bruno `list.bru` documents these parameters.

Alternative: filtering the first page on the client. With many mentions, it breaks the membership rows and both badges. Rejected. Alternative: a separate endpoint. The cursor and mark-read are already on this list. Rejected.

### Four queries, a shared prefix

`notificationsApi.list` makes `unread` optional. If not sent, `filter[unread]` is not sent.

| Key | Request |
| --- | --- |
| `notifications.bell.unread` | `unread=true`, `excludeType=message.mentioned` |
| `notifications.bell.read` | `unread=false`, `excludeType=message.mentioned` |
| `notifications.mentions` | `type=message.mentioned` |
| `notifications.mentions.unread` | `unread=true`, `type=message.mentioned` |

The old `notifications.unread` and `notifications.read` are removed. Only `NotificationBell` uses them. A read write invalidates the `["notifications"]` prefix. The bell unread and the mention badge have `refetchInterval: 60_000`. The mixed mention list refreshes at the same interval. Opening also does a `refetch`.

Alternative: the two components sharing a single unread page. The page is mixed. Rejected.

### Two components

`MentionInbox.vue` is in the toolbar, immediately to the left of `DirectorySearch`. `AppDirectory` builds the right cluster with `archive` on the left, `@` and search on the right. The icon is `AtSign`. The accessible name is in the active language. The popover is the same width as the bell. There are no tabs.

`NotificationBell` drops the mention permalink and the `mentionPermalink` helper. A row click does not change the route. The tabs are filled with `excludeType`.

The eye and the row click use the same `notificationsApi.markRead`. The eye has `@click.stop`. The row click carries an error with `useNotificationNavError`. `RoomView` already shows that text. There is no `useMessage` on success.

Narrow drawer: the row that opens the permalink emits `navigate`. `AppDirectory` forwards it to the shell. The eye does not emit.

```mermaid
flowchart TD
  toolbar["AppDirectory toolbar"] --> mention["MentionInbox"]
  footer["DirectoryFooter"] --> bell["NotificationBell"]
  mention --> mixed["GET filter type=message.mentioned"]
  mention --> badge["GET unread + type=message.mentioned"]
  bell --> bellUnread["GET unread + excludeType=message.mentioned"]
  bell --> bellRead["GET read + excludeType=message.mentioned"]
  mixed --> rows["single list"]
  badge --> count["badge or empty"]
  rows --> eye["eye: markRead, row stays, dimmed"]
  rows --> open["row: close, markRead, permalink, drawer closes"]
  directory["useDirectoryQuery"] --> label["second line"]
  rows --> label
```

### The directory label is resolved live

`mentionRoomLabel(directory, roomId)` is a pure function. In `projects.workspaces.rooms`, `name` for `CHAT` and `ANNOUNCEMENT`. For `groupRooms`, `name`. For `privateRooms`, the trimmed name, or the email if empty. It does not eliminate `hiddenAt` and `archivedAt`. If there is no match or the directory errored, `t("mentions.roomMissing")`. While the directory is `isPending`, the second line is not printed. The raw id and `private` are not printed.

The title is `NText` `type="primary"` when unread, `depth="3"` when read. The room line and the time are `depth="3"` in both states. The Naive theme color is used. There is no fixed hex.

Alternative: writing `roomName` at fan-out time. A private room stays `private`, and on rename the old name stays. Rejected.

### Row states

```mermaid
sequenceDiagram
  participant User
  participant MentionInbox
  participant API
  participant Router
  User->>MentionInbox: row
  MentionInbox->>MentionInbox: popover closes
  MentionInbox->>API: PATCH /notifications/:id/read
  alt mark ok
    MentionInbox->>Router: room-message
  else mark fail
    MentionInbox->>MentionInbox: navError
    MentionInbox->>Router: room-message
  end
  User->>MentionInbox: eye
  MentionInbox->>API: PATCH /notifications/:id/read
  Note over MentionInbox: route unchanged, row stays in the list, title fades
```

## Risks / Trade-offs

- [The badge is the first page, not the total] → The same `10+` rule as the bell. There is no separate count endpoint.
- [If the directory is late, the room line is missing for a moment] → The title and time stay. The row fills when the directory arrives. An error and a missing room fall back to the fallback text.
- [In a private room, the second line is often the author's name] → That is the directory label. The title also contains the same name. Accepted.
- [The panel keeps showing mentions in the bell against an unfiltered API] → The API and panel ship in the same release. An old panel keeps using the unfiltered list on the new API.

## Migration Plan

The schema and data do not change. `filter[type]` and `filter[excludeType]` are added. The response to the old request stays the same. When the panel starts sending these filters, the bell and `@` separate. Rolling back means returning the panel to the previous list call. The notification rows stay in place.
