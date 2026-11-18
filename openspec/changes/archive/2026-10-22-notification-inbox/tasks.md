# Tasks

## 1. Contract

- [x] 1.1 In `packages/contracts/src/notification/notification.schema.ts`, update the comment of the `unread` filter: `true` only empty `readAt`, `false` only set `readAt`, both if the parameter is absent. Do not add a new field. Verify that `pnpm --filter @abinest/contracts typecheck` passes.

## 2. API

- [x] 2.1 Split the `listForUser` filter into three: if `unread === true`, `readAt: null`; if `unread === false`, `readAt: { not: null }`; if the field is absent, no `readAt` condition. If sort is empty, keep `createdAt desc`. Add `apps/api/src/notification/notification.service.spec.ts`; mock Prisma and the queue. Verify the three `where` branches, the caller's `userId` condition and the `createdAt desc` order on empty sort. In the same file, verify the following for `markRead`: an empty `readAt` is written, a set `readAt` does not change, another user's id throws `NOTIFICATION_NOT_FOUND` and `update` is not called. Verify that `pnpm --filter @abinest/api test -- notification.service.spec.ts` passes.
- [x] 2.2 `ProjectNotifier.memberJoined` should add `projectName` and `joinedUserEmail` to `data`. `projectSlug`, `joinedUserId`, the English `title` and `body` should stay. `project-notifier.spec.ts` should expect these four fields and the existing title and body. Verify that `pnpm --filter @abinest/api test -- project-notifier.spec.ts` passes.
- [x] 2.3 Add `bruno/notifications/list-read.bru`: `GET` `{{baseUrl}}/notifications`, `filter[unread]=false`, bearer `{{accessToken}}`, 200 and the page envelope (`data`, `nextCursor`, `hasMore`). `list.bru` should state that a request without the parameter returns everything. Verify that both files use `{{baseUrl}}` and `{{accessToken}}`.

## 3. Panel

- [x] 3.1 Add `apps/panel/src/api/notifications.api.ts`. `list` should take `limit`, `cursor` and `unread: boolean`; send `true` or `false` as `filter[unread]`; validate the response with `notificationListPageSchema`. `markRead` should do `PATCH /notifications/:id/read` and validate with `notificationSchema`. Add `queryKeys.notifications.unread` and `queryKeys.notifications.read`. Verify that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 3.2 Add the tab, empty Unread, empty Read, more, the eye's accessible name, the pending text and the `notifications.memberJoined` sentence to `en.ts` and `tr.ts`. The English sentence should carry the email and project name, and the Turkish sentence the same two values inside a Turkish sentence. Verify that these keys exist in both files.
- [x] 3.3 Add `NotificationBell.vue` and place it in `AppTopbar` between the theme and the user menu. Inside an `NPopover`, there should be Unread and Read tabs, page size 10, `useInfiniteQuery`. On opening, once the unread query settles, Unread should be selected if the first page is full and Read if it is empty; when the last unread one is marked while open, it should stay on Unread. `More` should add the next page of the open tab only when `hasMore`. The eye should be only on an unread row, stay busy until it finishes, invalidate the two queries on success and not call `useMessage().success`. The error should be an `NText` with `messageFor` inside the popover. If `project.member_joined` and filled `projectName` and `joinedUserEmail` exist, `memberJoined` should be printed, otherwise `title`; `body` should not be printed. The badge should be the length of the first unread page, `10+` if `hasMore`, and absent if zero. The unread query should refresh every 60 seconds; when the popover opens, both queries should refresh. If the list returns `404`, it should return an empty page. Do not add a notification route. Verify that `pnpm --filter @abinest/panel typecheck` passes and that there is no `useMessage` success call in `NotificationBell.vue`.
- [x] 3.4 Add the following to the UI section of `.cursor/rules/panel.mdc`: marking a notification read does not print `useMessage().success`; the eye stays busy, the error is an `NText` in the popover flow. Verify that this sentence is in the file.

## 4. Verification

- [ ] 4.1 Verify that `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/contracts typecheck` and `pnpm --filter @abinest/panel typecheck` pass.
- [ ] 4.2 With notifications on, try the bell in the shell in the browser: if there are unread ones Unread opens, the eye drops the row from Unread and on the last row the tab stays on the empty Unread, a Read row has no eye, `More` adds the next page, in the Turkish UI the join sentence is in Turkish. With notifications off, the same bell shows an empty tab instead of an error.

## 5. Module boundary

- [x] 5.1 `NotificationModule` should always be loaded in `AppModule`. When `NOTIFICATION_ENABLED` is off, BullMQ, the worker and the channel adapters should not be registered. `NotificationService` should log disabled at setup. `notify` should return `null` and write no row. `listForUser` should return an empty page. `markRead` should throw `NOTIFICATION_NOT_FOUND`. `markAllRead` should return `{ updated: 0 }`. These three branches should be verified in `notification.service.spec.ts`.
- [x] 5.2 `DisabledJoinNotifier`, `join-notifier.ts` and `NotificationJoinNotifier` should be removed. `ProjectNotifier` should write project notifications and `ProjectsModule` should provide it directly. `ProjectsService` should call `memberJoined`.
