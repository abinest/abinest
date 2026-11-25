# Design

## Context

`Notification.readAt` is the read state. `GET /notifications` returns a cursor page; `filter[unread]=true` selects rows with an empty `readAt`. `false` is a boolean in the schema, but the service ignores it and returns everything. `PATCH /notifications/:id/read` marks a single row; a second call returns 200 with the same `readAt`. `NotificationModule` is always loaded. When `NOTIFICATION_ENABLED` is off, the service does no work and logs disabled; the list returns an empty page. BullMQ and Redis connect only when the flag is on. The `data` field of the join notification carries `projectSlug` and `joinedUserId` today; `title` and `body` are English. The panel does not call notifications. The top bar is the language, theme and user menu. The query client goes stale after 30 seconds and does not refetch on window focus. See proposal.md and `specs/notification-inbox/spec.md`.

## Goals / Non-Goals

**Goals:**

- Unread and Read are separate queries. `filter[unread]=false` selects only read ones.
- The bell, the tab selection and the eye use the existing list and single-read endpoints.
- The `project.member_joined` sentence is built in the active language from the name and email in `data`.

**Non-Goals:**

- A notification route, navigating on row click, mark all read, marking back as unread, WebSocket, body text.
- A new column or migration.

## Decisions

### Read filter

`listForUser` uses three branches. If `unread === true`, `readAt: null`. If `unread === false`, `readAt: { not: null }`. If the field is absent, there is no `readAt` condition. The order is as before, `createdAt desc` if sort is empty. The schema adds no new field; the `notificationListFilterSchema` comment writes `false` as read.

Alternative: `filter[read]=true`. It repeats the same distinction with a second parameter. `false` is already parsed.

### Two infinite queries

`notifications.api.ts` takes `limit`, `cursor` and `unread: boolean`. The request goes as `filter[unread]`; the response is validated with `notificationListPageSchema`. `queryKeys.notifications.unread` and `queryKeys.notifications.read` hold separate cursors. The page size is 10. `More notifications` calls `fetchNextPage` on the open tab. If there is no `hasMore`, the control is not rendered.

The badge comes from the first page of the unread query. If the first page has `hasMore`, the value is `10+`; otherwise it is the length of that page. If the length is 0, there is no badge.

### The tab is chosen once

`NotificationBell` is in `AppTopbar`, between the theme and the user menu. An `NPopover` opens. Inside are two `NTabs`. When the popover goes from closed to open, the choice is made after the unread query settles: `unread` if the first page is not empty, `read` if it is empty. When the last row becomes read while open, the choice does not change; the Unread empty text stays. The user can change the tab by hand. The next opening sets the choice again.

Until loading finishes, a pending text stands in place of the tab text. If there is a cache, the choice looks at the cache immediately, but opening still requests the lists again.

### Eye

The eye is only on a row with an empty `readAt`. Lucide `Eye`. That control is `:loading` until the `PATCH` finishes. On success the two queries are invalidated; `useMessage().success` is not called. The error is an `NText` with `messageFor` inside the popover. Another user's id prints the `NOTIFICATION_NOT_FOUND` text and the row stays in place.

Alternative: dropping the row locally and adding it to the Read cache. Invalidation gives the same result and does not shift the cursor by hand.

### Sentence

`ProjectNotifier.memberJoined` adds `projectName` and `joinedUserEmail` to `data`. `projectSlug` and `joinedUserId` stay. `title` and `body` stay English. If a row has `type === "project.member_joined"` and both fields are non-empty strings, the panel prints `t('notifications.memberJoined', { email, project })`. Otherwise it prints `title`. `body` is not printed. `createdAt` sits on the second line as a short local date.

### Disabled service

`NotificationModule` always stays in `AppModule`. When `NOTIFICATION_ENABLED` is off, BullMQ, the worker and the channel adapters are not registered; Redis is not needed. `NotificationService` logs `Notifications are disabled` at setup. `notify` returns `null` and writes no row. `listForUser` returns `{ data: [], nextCursor: null, hasMore: false }`. `markRead` throws `NOTIFICATION_NOT_FOUND`. `markAllRead` returns `{ updated: 0 }`. `ProjectsModule` provides `ProjectNotifier` directly. There is no `JOIN_NOTIFIER` and no `DisabledJoinNotifier`.

If the list returns `404`, the panel query function still returns an empty page. The global filter gives this response with the `NOT_FOUND` problem code. The popover shows the empty text, and there is no badge. If another status arrives with a domain code, the function throws; the popover prints `errors.<code>`.

The unread query refreshes every 60 seconds while the shell is open. When the popover opens, both queries refresh. The general client's window-focus setting does not change.

### Panel rule

An exception is added to the success sentence in `.cursor/rules/panel.mdc`: marking a notification read does not print `useMessage().success`. The eye stays busy. The error is an `NText` in the popover flow.

## Risks / Trade-offs

- [`filter[unread]=false` returns everything today] → The comment and the Bruno example write the new meaning. A list without the parameter keeps returning everything. The panel must send `false` in the same release as the API.
- [An old join row has no name and email] → The row shows the stored `title`.
- [When notifications are off, the list returns an empty page] → The bell prints no error. Old rows are not read while the flag is off.
- [The success-confirmation rule would also cover the eye] → The `panel-feedback` delta and the panel rule leave this write outside.

## Migration Plan

The schema does not change. The API filter and the panel ship in the same delivery. Rollback is reverting this change's diff. Old rows are read with `title`.
