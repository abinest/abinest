# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/live-notification-badges` from the latest `origin/main`. Verify `git branch --show-current` prints it.

## 2. Contracts

- [x] 2.1 Add `notificationEventSchema` (`type` enum of `notification.created` and `notification.read`, optional `notificationType`) to `packages/contracts/src/realtime/realtime.schema.ts`, export its inferred type, and add it to `realtimeEventSchema`. Add `packages/contracts/test/realtime/notification-events.spec.ts` covering: both event types parse through `realtimeEventSchema` with and without `notificationType`, and an unknown notification event type or a non-string `notificationType` is rejected. Verify with `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts`.

## 3. API

- [x] 3.1 Add `NotificationEvent` to `PersonalRealtimeEvent` in `apps/api/src/realtime/realtime.publisher.ts`. Import `RealtimeModule` in `NotificationModule` and inject `RealtimePublisher` into `NotificationService`. Update `apps/api/test/notification/notification.module.spec.ts` so it still compiles the module with and without `REDIS_URL` (stub or mock the realtime module). Verify that spec passes.
- [x] 3.2 In `NotificationService.notify()`, emit `notification.created` with the stored type to the recipient after the row is created and before `dispatch()`. Extend `apps/api/test/notification/notification.service.spec.ts`: the event goes to `userId` with `notificationType` only, it is emitted before `dispatch` runs, and it is still emitted when `dispatch` rejects with `NOTIFICATION_QUEUE_FAILED`. Verify the spec passes.
- [x] 3.3 In `markRead()`, emit `notification.read` with that row's type to the owner only after `readAt` is set; emit nothing for an already-read row or a `404`. In `markAllRead()`, emit one `notification.read` without `notificationType` when `count > 0`, nothing otherwise. Extend `notification.service.spec.ts` with a case for each branch. Verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`.

## 4. Panel

- [x] 4.1 Add `apps/panel/src/composables/useNotificationLive.ts`: on `notification.created` or `notification.read` from `onRealtimeEvent`, and on every `onRealtimeConnect`, invalidate `queryKeys.notifications.all`; remove both listeners on unmount. Call it once in `AppLayout.vue` next to `useRealtimeRooms()`. Add `apps/panel/test/components/use-notification-live.test.ts` covering: each event invalidates `notifications.all`, a connect invalidates it, an unrelated event does not, and unmount stops further invalidation. Verify the test passes.
- [x] 4.2 Remove `refetchInterval: 60_000` from `useNotificationUnread`, `useMentionUnread` and the `MentionsView` list query; keep `refetchOnMount: "always"` on the list. Verify the existing `use-unread-notifications.test.ts`, `notifications-view.test.ts` and Mentions view tests still pass, then run `pnpm exec turbo run lint typecheck test build --filter=@abinest/panel`.

## 5. Integration checks and changeset

- [x] 5.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts --filter=@abinest/api --filter=@abinest/panel` and verify it passes.
- [x] 5.2 Add `.changeset/live-notification-badges.md` with a `minor` bump for `@abinest/contracts`, `@abinest/api` and `@abinest/panel`, describing that new notifications and read marks show on the rail badges and views right away in every open tab, and that the 60-second refresh is gone. Verify `pnpm changeset status` lists it.

## 6. Pull request

- [ ] 6.1 Commit the remaining work, push the branch, and open a pull request against `main`
