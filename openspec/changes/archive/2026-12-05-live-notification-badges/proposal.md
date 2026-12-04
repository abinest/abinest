# Proposal

## Why

A newly stored notification reaches the panel only through a 60-second poll, so a missed call or a mention can take up to a minute to show on the Notifications and Mentions rail badges, while the related call end notice or room message arrives at once. Marking a notification read in one tab also leaves it unread in the user's other tabs until their next poll. The realtime layer already has a personal channel per user but carries no notification event (abinest/abinest#70).

## What Changes

- The API sends the recipient a personal `notification.created` realtime event as soon as an in-app notification row is stored, before its channel deliveries are dispatched. The event carries only the notification's type, as a refetch signal.
- The API sends the owner a personal `notification.read` realtime event when marking one notification read, or marking all read, actually changes a row. A single mark carries that notification's type; mark-all carries none. A mark that changes nothing sends nothing.
- Both events share one schema in `@abinest/contracts`, next to the other personal realtime events.
- The panel refetches its notification queries when either event arrives and after every realtime connect or reconnect, so the rail badges, the Notifications view and the Mentions view update immediately in every open tab of that user.
- The 60-second `refetchInterval` on the unread notification query, the unread mention query and the mention list is removed. Switching to a view still requests its lists again.

No persisted data changes. No HTTP endpoint changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `notification-inbox`: the Notifications and Mentions views catch up immediately while the realtime connection is up, and after a reconnect, instead of within 60 seconds. A notification marked read in one session shows as read in the user's other sessions.
- `realtime-room-events`: the personal connection carries `notification.created` and `notification.read` events to the owning user only.

## Impact

- `packages/contracts/src/realtime/realtime.schema.ts`: one new event schema covering both events, added to `realtimeEventSchema`. Published package, so the change needs a changeset.
- `apps/api/src/realtime/realtime.publisher.ts`: `PersonalRealtimeEvent` gains the notification event.
- `apps/api/src/notification/notification.service.ts`: `notify`, `markRead` and `markAllRead` emit through `RealtimePublisher`; `NotificationModule` imports `RealtimeModule`.
- `apps/panel/src`: a new app-scope composable mounted in `AppLayout`; `useNotificationUnread`, `useMentionUnread` and `MentionsView` lose their poll.
- Self-hosting is unaffected: no env vars, images or Compose/Swarm changes. Realtime fan-out stays single-instance, as it is for every other event.
