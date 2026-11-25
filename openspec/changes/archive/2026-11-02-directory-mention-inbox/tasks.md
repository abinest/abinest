# Tasks

## 1. List type filter

- [x] 1.1 Add optional `type` and `excludeType` (1–120) to `notificationListFilterSchema`. Both together, or an empty value, should be `422` `VALIDATION_FAILED`. `listForUser` should write the equality and `not` condition ANDed with `unread`. When neither is present, no type condition should be written. Service spec: only mention, excluding mention, unread+type, all types without a filter. In the schema spec or the same file, the joint rejection of both type fields. This spec should pass with `pnpm --filter @abinest/api test`.
- [x] 1.2 `bruno/notifications/list.bru` should document the `filter[type]` and `filter[excludeType]` parameters and that the two cannot be sent together. The existing request without a filter stays.

## 2. Panel queries and bell

- [x] 2.1 `notificationsApi.list` should make `unread` optional. If absent, `filter[unread]` should not be sent. `type` and `excludeType` should be sent. Under `queryKeys.notifications` there should be `bell.unread`, `bell.read`, `mentions`, `mentions.unread`. The old `unread` and `read` keys should be removed. A read write should invalidate the `["notifications"]` prefix.
- [x] 2.2 `NotificationBell` should request the tabs with `excludeType=message.mentioned`. A `message.mentioned` row should not appear in either tab. A row click should not change the route. The badge should count only the first non-mention unread page. When only mentions are unread, the badge should be empty and the Read tab selected. The eye, tab selection and 60-second refresh should stay.

## 3. Mention box

- [x] 3.1 `mentionRoomLabel`: once the directory is loaded, `name` for channel, announcement and group, the trimmed name or email for a private room. It should not eliminate `hiddenAt` and `archivedAt`. On a directory error or when the room is missing, fallback text in the active language. It should not return the raw id and `private`. While the directory is pending, the caller should not print the second line.
- [x] 3.2 `MentionInbox`: `AtSign` in the toolbar, a single list `filter[type]=message.mentioned`, no tabs, page 10, a more control. Unread title `type="primary"`, read `depth="3"`. The eye leaves the row in the list, does not change the route, the busy state lasts until it finishes, an error is `errors.*` in the popover, no `useMessage` on success. A row click closes the box, marks read and opens `room-message`. It navigates even if the mark fails, and `useNotificationNavError` is filled. If `roomId` or `messageId` is missing, the route does not change. The badge is the first page of `mentions.unread`, `10+` if full. Refresh on open and every 60 seconds. `en` and `tr` texts.
- [x] 3.3 `AppDirectory` should keep the archive on the left and the `@` control immediately to the left of the search icon. The permalink row should emit `navigate` and close the narrow drawer. The eye should not emit. The control should not appear on the sign-in, registration and join screens. No mention strip should be added to the content frame.

## 4. Verification

- [x] 4.1 `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/api typecheck` and `pnpm --filter @abinest/panel typecheck` should pass. By hand: there is no mention in the bell and membership stays. In the `@` mixed list, unread is emphasized, read is dimmed, and the second line is the directory label. The eye does not go to the message. A row opens the permalink. A private room does not show `private`. The narrow drawer closes on the permalink.
