# Proposal

## Why

The `message.mentioned` rows sit in the same bell as the membership notifications. A mention belongs to a room; the directory toolbar is right above the room tree. Since the bell counts a mention and a membership event in the same badge and the same list, the two fill each other's page.

## What Changes

- In the directory toolbar, immediately to the left of the search icon, an `@` control opens. It shows only `message.mentioned` rows. Read and unread are in the same list, from new to old. There are no tabs. An unread row is in the theme's emphasis color. A read row is dimmed. The eye icon stays on an unread row, marks it read without going to the message and leaves the row in the list.
- The second line of a row is the label in the directory the shell has loaded: the room name for a channel, announcement and group, the other person's name for a private room. The room name is not written into the notification record. The stored name `private` of a private room is not shown.
- Pressing a row closes the box, marks the notification read and opens `/rooms/:roomId/messages/:messageId`. The eye does not change the route.
- The bell does not list `message.mentioned` rows and does not include them in its badge. Membership and later general types stay in the bell, with the unread and read tabs. A bell row does not open a message route.
- `GET /notifications` gains `filter[type]` and `filter[excludeType]`. If both are sent together, the request is rejected. When neither is present, the existing all-types behavior stands. `filter[unread]` stays the same and is applied together with the type filter.
- The Prisma schema, the migration and the notification fan-out data do not change. `data` still carries `messageId`, `roomId`, `mentionKind`.

**Non-goals:** localizing the stored English title, showing a snippet from the message body, a notification list route, removing the eye, navigation for `project.member_joined`, email/SMS.

`design.md` must show with a diagram the requests of the two boxes, the badge counting and how the directory label is resolved.

## Capabilities

### New Capabilities

- (none)

### Modified Capabilities

- `notification-inbox`: The list is filtered by type. The bell excludes mentions. The `@` box opens a mixed mention list, the emphasis color, the eye, the directory label and the permalink.
- `panel-directory-shell`: The `@` control is in the directory toolbar, immediately to the left of the search icon. On a narrow screen it is inside the directory drawer.

## Impact

- `@abinest/contracts`: `notificationListFilterSchema` two optional type fields. There is no new persisted shape.
- `apps/api`: the `NotificationService.listForUser` where condition, the service spec, `bruno/notifications/list.bru`. The mark-read endpoint stays the same.
- `apps/panel`: the mention popover in the toolbar, the `notificationsApi.list` type parameter, separate query keys, removing mentions from the bell queries, `en`/`tr` texts. The directory query is reused to resolve the label. `useNotificationNavError` stays.
