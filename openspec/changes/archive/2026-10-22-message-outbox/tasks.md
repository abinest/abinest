# Tasks

## 1. Box

- [x] 1.1 Add `apps/panel/src/stores/outbox.store.ts`. An item should carry `clientId`, `roomId`, `kind` (`chat` | `thread` | `reply`), `threadId`, `title`, `body`, the author at send time, `enqueuedAt`, `status` (`queued` | `sending` | `failed`) and `errorCode`. `enqueue` should put all three kinds at the end of the array as `queued`; it should not enqueue if there is no session user. The pump should keep a single `sending` in a room and send the first `queued` item with `messagesApi.createChat`, `createThread` or `createReply` according to its kind. An empty thread body should not be in the request. An error should make the item `failed` in place, write the `normalizeError` code and move on to the next `queued` item in the same room. `retry` should make the item `queued` without moving it. If the user id from the start of the request does not hold at response time, nothing should be written to the cache or to `acknowledgedIds`, and `failed` should not be set either. When the user id changes from an id to `null` or to another id, `items` and `acknowledgedIds` should be cleared; the first `null` → id transition should not clear them. Verify that the pump, the user guard and the cleanup are in the store.
- [x] 1.2 Add a shared helper for the message cache. If the same id exists, it should not change the page. If the page is missing or empty, it should build `pageParams: [undefined]` and a single page `{ data: [message], nextCursor: null, hasMore: false }`. If the page exists, it should prepend the item to the first page. The store success and a matching live event should use this helper. An unconfirmed item should not be written into `queryKeys.rooms.messages` or `queryKeys.messages.replies`. Chat and thread root should use `rooms.messages(roomId)`, a reply should use `messages.replies(threadId)`. Verify that the helper builds the empty page and does not add the same id a second time.

## 2. Marker

- [x] 2.1 Add accessible names for loading, success, error and resend to `en.ts` and `tr.ts`. Verify that all four keys exist in both files.
- [x] 2.2 `MessageDeliveryMark.vue` should print loading, success or error next to the time. The error should show the `errors.<code>` text and the resend control. There should be no cancel control. The accessible names of the three marks and of resend should come from the active language. Verify that the component has these three states.
- [x] 2.3 In `.cursor/rules/panel.mdc`, leave chat, the thread root and the thread reply outside the busy control, the write error in the form and `useMessage().success`. The marker stays on the row. Verify that these three writes are next to the notification-read exception.

## 3. Composer

- [x] 3.1 `MessageComposer.vue` should drop the `busy` and write `error` props. The send button should not be `loading` or `disabled` because of a request. When a valid body is sent, the field should be cleared once. An empty body and a body over 4000 characters should be validated in the field and not go up. When `disabled`, the field and the button should stay closed. Verify that no `busy` and `error` remain in the composer.
- [x] 3.2 `ThreadComposer.vue` should likewise drop `busy` and the write `error`. When a valid title is sent, the title and body should be cleared once. An empty title should not go out. An empty body should not enter the request object. Verify that no second clear and no busy button remain in the composer.

## 4. Flows

- [x] 4.1 `MessageStream.vue` should leave the chat body to the box. `useMutation`, the `body` clear on success, `writeError` and `useMessage().success` should be removed. The composer should stay `disabled` until the room messages are loaded. Items should be printed below the server rows, in array order, with a merged avatar group. A row in `acknowledgedIds` should have the success mark. `highestSequence` should see only the `sequence` values in the cache. Verify that no mutation and no second clear remain in the stream.
- [x] 4.2 `ThreadList.vue` should leave the thread draft to the box. The form should close when sent, not on success. `useMutation`, the field clear on success and `rooms.threadPosted` should be removed. Pending roots should sit as cards in reverse array order, above the confirmed threads. Verify that no mutation and no toast call remain in the list.
- [x] 4.3 `ThreadCard.vue` should leave the reply body to the box. `useMutation`, the `body` clear on success and `writeError` should be removed. A pending reply should sit below the visible replies even when the thread shows only the last three, and carry an avatar. Verify that no mutation and no composer write error remain in the card.

## 5. Live event

- [x] 5.1 `matchesInFlight` should live next to the store as a pure function. After writing the cache, `useRealtimeRooms` should call it, delete the matching `sending` item and take the server id into `acknowledgedIds`. The match: same room, author is the session user, same body; for a reply the same `threadId`; for a thread root an empty `threadId` and the same title; for chat an empty `threadId` and an empty title. Another author's event leaves the item. Verify that these three arms are in the function.

## 6. Verification

- [ ] 6.1 `pnpm --filter @abinest/panel typecheck` should pass. `apps/api`, `packages/contracts`, `prisma/` and `bruno/` should not be in this change. Verify the following in the browser: on sending in chat the row immediately appears at the bottom as loading, the field empties and a newly typed draft stays on success; a second send waits in the order of the first; an error shows the translated code and resend on the row, and there is no write error in the composer; resend puts the same row back to loading; the thread form closes on send and the card appears at the top of the list; a reply appears below the last three replies; after switching rooms and returning, the in-flight or failed row stays; a refresh keeps the failed row and drops the success mark; sign-out also deletes the failed row; no success confirmation appears.
