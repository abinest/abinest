# Design

## Context

See proposal.md - Why. The pieces this design builds on:

- `NotificationService.notify()` stores the notification row with its delivery rows, then hands the deliveries to `NotificationDispatcher`. Without `REDIS_URL` the dispatcher runs them in-process and never throws. With it, it enqueues BullMQ jobs and throws `NOTIFICATION_QUEUE_FAILED` when enqueueing fails. `InAppChannel.send()` is a no-op; the row already exists.
- `markRead()` returns early when `readAt` is already set. `markAllRead()` is an `updateMany` that returns the changed row count. The panel uses only `markRead`, but `POST /notifications/read-all` is a public endpoint.
- `RealtimePublisher.emitToUser()` sends to the `user:<id>` channel. Every authenticated socket of that user is in that channel, so all tabs and devices receive the event and no other user does.
- The panel parses every socket event with `realtimeEventSchema` and drops events that fail to parse. `onRealtimeConnect()` fires on every connect and reconnect; `useCalls` and `usePresenceWatch` already use it to reconcile.
- The notification queries share the `queryKeys.notifications.all` prefix. `useNotificationUnread` and `useMentionUnread` are each used by more than one component (`ActivityRail` and the Notifications or Mentions view).
- The API runs as a single replica (`infra/docker/swarm/stack.yml`) and Socket.IO has no Redis adapter. Every realtime event already assumes one process.

## Goals / Non-Goals

**Goals:**
- One refetch path for the panel: any notification event, or a connect, invalidates `notifications.all`.
- No notification content on the socket; the panel always reads rows over HTTP.

**Non-Goals:**
- Patching query caches from event payloads.
- Not sending the event back to the tab that made the read mark.
- Playing a sound or showing a desktop notification for `notification.created`. `notificationType` makes that possible later.
- Multi-replica realtime fan-out.

## Decisions

### Emit `notification.created` from `notify()`, between create and dispatch

```mermaid
sequenceDiagram
  participant F as Feature (calls, mentions, projects)
  participant N as NotificationService
  participant DB as Postgres
  participant R as RealtimePublisher
  participant D as NotificationDispatcher
  participant P as Panel (every tab of the user)

  F->>N: notify(input)
  N->>DB: create notification + deliveries
  N->>R: emitToUser(userId, notification.created {notificationType})
  R-->>P: event on user:<id>
  N->>D: dispatch(deliveries)
  P->>P: invalidate notifications.all
  P->>DB: GET /notifications (active queries refetch)
```

The panel needs to know that the row is readable, not that a channel delivered it. Emitting before `dispatch()` means a queue failure, which throws out of `notify()`, cannot swallow the event for a row that the list endpoint already returns.

Alternative: emit from `InAppChannel.send()`. Rejected. With Redis the event would wait for the worker, a failed enqueue would never send it, and a job retry would send it again.

### Emit `notification.read` only when a row changed

```mermaid
sequenceDiagram
  participant T1 as Panel tab 1
  participant C as NotificationController
  participant N as NotificationService
  participant DB as Postgres
  participant R as RealtimePublisher
  participant T2 as Panel tab 2

  T1->>C: PATCH /notifications/:id/read
  C->>N: markRead(userId, id)
  N->>DB: findFirst {id, userId}
  alt missing or another user's
    N-->>C: 404 NOTIFICATION_NOT_FOUND (no event)
  else already read
    N-->>C: row unchanged (no event)
  else unread
    N->>DB: update readAt
    N->>R: emitToUser(userId, notification.read {notificationType})
    R-->>T1: event
    R-->>T2: event
  end
  T1->>T1: invalidate notifications.all (mutation onSuccess)
  T2->>T2: invalidate notifications.all (event)
```

`markAllRead()` emits one `notification.read` without `notificationType` when `count > 0`. That mark covers every type, so no single type applies.

The tab that made the mark also receives the event and invalidates twice. TanStack Query deduplicates an in-flight refetch for the same key, so this costs at most one extra request. Skipping the origin tab would need the socket id on the HTTP request. Rejected as more machinery than the saving is worth.

### Contract shape

In `packages/contracts/src/realtime/realtime.schema.ts`, next to `directoryChangedEventSchema`:

- `notificationEventSchema`: `{ type: "notification.created" | "notification.read", notificationType?: string }`

It joins `realtimeEventSchema`, and `PersonalRealtimeEvent` in the publisher gains `NotificationEvent`. The field is `notificationType` because `type` is the union discriminator.

One schema serves both events because the panel treats them alike. The trade-off is that `notificationType` is optional in the contract although `notification.created` always carries it; the API tests hold that guarantee. Alternative: one schema per event. Rejected as duplication for two events with the same shape and handling.

An older panel bundle that does not know these types drops them in its `safeParse`, so the rollout needs no ordering between API and panel.

### API wiring

`NotificationModule` imports `RealtimeModule` and `NotificationService` injects `RealtimePublisher`. `RealtimeModule` imports `AuthModule` through `forwardRef`, and nothing in that graph injects `NotificationService`, so this adds no module cycle. `RealtimePublisher` no-ops until the gateway binds its server, so the call is safe during boot and in workers.

### Panel wiring

A new `useNotificationLive()` in `apps/panel/src/composables/`, called once in `AppLayout` next to `useRealtimeRooms()`:

- `onRealtimeEvent`: on `notification.created` or `notification.read`, `invalidateQueries({ queryKey: queryKeys.notifications.all })`.
- `onRealtimeConnect`: the same invalidation.
- Both listeners are removed on unmount.

The listener cannot live in `useNotificationUnread` or `useMentionUnread`, because each is mounted by several components and would invalidate once per mount. It also stays out of `useRealtimeRooms`, which owns room and message state.

`invalidateQueries` refetches only active queries. The two unread queries behind the rail badges are always mounted, so the badges refresh at once. The Notifications read tab and the mention list refetch when their view is active, and the inactive ones are marked stale and refetch on the next switch, which they already do.

The `refetchInterval: 60_000` on `useNotificationUnread`, `useMentionUnread` and the `MentionsView` list is removed. The `NotificationsView` read query never polled.

## Risks / Trade-offs

- [The socket is down without the panel noticing, so no event and no poll] -> Socket.IO's own heartbeat detects a dead transport and reconnects, and every reconnect invalidates `notifications.all`. Switching views still refetches.
- [Scaling the API to more than one replica would drop events emitted on another instance] -> The same applies to every existing realtime event. Scaling needs a Socket.IO adapter for all of them, outside this change.
- [`NotificationModule` now depends on `RealtimeModule`, and `test/notification/notification.module.spec.ts` compiles the module with a stub host] -> That spec stubs or mocks the realtime module so it still checks only the queue wiring.
- [A burst of notifications, such as `@everyone` in a large room, sends one event per recipient] -> Each recipient receives one event and makes one refetch per active query. That is the same per-user cost as one poll tick.

## Migration Plan

No data migration. API and panel can ship in either order: an old panel ignores the new events and keeps polling, and a new panel against an old API falls back to view-switch and reconnect refreshes. Rollback is a revert.

## Manual verification

- With two browsers signed in as different users, start a call from one and let it go unanswered: the callee's Notifications rail badge increases without a reload, and the caller's does not.
- Mention a user in a message: their Mentions rail badge increases and the Notifications badge does not change. With the Mentions view open, the row appears at the top.
- With two tabs of the same user, mark a mention read in one: the other tab's Mentions badge drops and the row turns muted.
- Take one tab offline in devtools, have another user mention that user, then bring the tab back online: after the socket reconnects the Mentions badge counts the mention.
