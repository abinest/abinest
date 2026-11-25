# Tasks

## 1. API: single-message read

- [x] 1.1 Add `MessagesService.get`: `MESSAGE_NOT_FOUND` if `findUnique` finds none, `ROOM_NOT_FOUND` if the room is not visible, the existing `toMessage` shape on success. Verify the chat message, thread reply (`parentId` filled), unknown id and hidden room scenarios with a service spec.
- [x] 1.2 `GET messages/:id` controller + `bruno/messages/get.bru`. Verify with Bruno or an e2e expectation that it is 401 without auth. `findThreadRoot` will not be used; add `messagesApi.get` to the panel client and verify that the get specs pass with `pnpm --filter @abinest/api test`.

## 2. Panel route and active room

- [x] 2.1 Remove the `/rooms/:roomId/messages/:messageId` redirect; `name: "room-message"` is the same `RoomView`. `routeActiveRoomId` should return `params.roomId` for both `rooms` and `room-message`. The `AppLayout` `RouterView` key should be only `roomId`. Verify that login returns to the permalink with `redirect=fullPath` and that the directory row still opens `rooms`.
- [x] 2.2 `RoomView` should do `messagesApi.get` if there is a `messageId`; `replace` to the canonical path if `roomId` does not match; `MESSAGE_NOT_FOUND` / `ROOM_NOT_FOUND` as `errors.*` on the page, no composer. Pass `focusMessageId` to `MessageStream` or `ThreadList` by kind. `pnpm --filter @abinest/panel typecheck` should pass.

## 3. Chat around window

- [x] 3.1 Add `queryKeys.messages.detail`, `older`, `newer`. On focus, `MessageStream` should load the target + `createdAt:desc` older + `createdAt:asc` newer (limit 20); `/rooms/:roomId` should keep the old newest-page stream. Verify that it is not walk-from-newest (on the first paint, all pages between the target and the end are not loaded).
- [x] 3.2 Top older / bottom newer load more, `data-message-id`, focus class + `scrollIntoView`, `pinToBottom` only when newer is adjacent + at the live bottom. `useRealtimeRooms` should write `message.created` to the `live` strip when focused + `newer.hasMore`, and not prepend to the around cache; when adjacent, add to newer/stream. Reconnect `rooms.messages` invalidate should not delete the around keys. Mark-read should use the visible max sequence (including live). Verify that on an old chat permalink the live stays under the newer check.

## 4. Thread focus and copy

- [x] 4.1 `ThreadList` / `ThreadCard` `focusMessageId`: if not a root, show the root with `parentId` (place it with a GET if absent), if a reply, `showAll` + page the replies, scroll and distinguish. `findThreadRoot` should not be called. Verify that on a permalink of a reply not in the default last 3, the row is visible.
- [x] 4.2 The time label of a confirmed chat / root / reply should be a `room-message` `RouterLink`; a click should write origin+path to the clipboard, update the path, and show `useMessage().success` copy i18n (`en`/`tr`). The outbox row should have no link. On clipboard denial, `errors.unknown`. The join link copy must not break.

## 5. Bell and verification

- [x] 5.1 `NotificationBell`: a click on a `message.mentioned` + filled `roomId`/`messageId` row should close the popover, do `markRead` and go to the permalink. It should navigate even if the mark fails; the error at the destination. The eye `@click.stop`, the route should not change. `project.member_joined` should not navigate. Verify that a mention click drops from Unread.
- [x] 5.2 Verify that `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/panel typecheck` and the relevant lint/test scripts pass. By hand: chat around + live strip, thread root/reply focus, time copy, mention bell, wrong room `replace`, 404 codes, and that the `/rooms/:roomId` first paint is still the newest page.
