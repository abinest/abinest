# Tasks

## 1. Copy

- [x] 1.1 Add `rooms.openThread` in `apps/panel/src/locales/en.ts` and `tr.ts` (accessible name for the list open control). Leave existing `rooms.back` as-is. Verify both locale files export the new key and `rooms.back` still reads "Back to threads" / "Konulara dön".

## 2. List card links and isolated mode

- [x] 2.1 Run Impeccable context against `apps/panel/src/components/rooms/ThreadCard.vue`. Add `isolated` (default false). On the list (`isolated` false), make the thread title a `RouterLink` to `{ name: "room-message", params: { roomId, messageId: thread.id } }` and add a trailing visible `NButton` `quaternary` `size="tiny"` with a lucide chevron, `aria-label` `t("rooms.openThread")`, same `to`. Keep show-all, reply, and edit from changing the route. Verify the title and open control `href`s resolve to `/rooms/:roomId/messages/:rootId` and that activating show-all or reply does not call `router.push`.
- [x] 2.2 When `isolated` is true, turn `showAll` on immediately, run the existing `revealAll` until replies have no next page, hide the open control, and do not use the title as a list navigation link. Verify an isolated card with more than three replies loads older pages without showing the list “show all” control.

## 3. Isolated detail route

- [x] 3.1 Add `apps/panel/src/components/rooms/ThreadDetail.vue`: take `roomId`, `readOnly`, and the focused `Message` from `RoomView`; resolve the root (`parentId` or `GET /messages/:parentId`); on parent 404 show `errors.MESSAGE_NOT_FOUND` and no composer; render `RouterLink` `{ name: "rooms" }` with `t("rooms.back")` then one `ThreadCard` `isolated` with `focusRoot` / `focusReplyId`; call `useActiveRoomMarkRead` from `rendered-sequence`; pending uses `RoomPendingState` `variant="replies"`. Verify a reply focus message loads its parent and does not query `queryKeys.rooms.messages`.
- [x] 3.2 In `RoomView`, when the room is `ANNOUNCEMENT` and `focusMessageId` is set and `focusError` is empty, mount `ThreadDetail` with the focused query data instead of `ThreadList`; while that query is pending, show `RoomPendingState` `variant="replies"` and do not mount `ThreadList`. Keep chat/private/group on `MessageStream`. Verify `pnpm --filter @abinest/panel typecheck` passes and that an announcement permalink does not trigger `GET /rooms/:id/messages` for roots.
- [x] 3.3 Remove `focusMessageId`, the focused `messages.detail` query, prepend-on-focus, and scroll-to-card from `ThreadList`. Verify `ThreadList` only renders on `/rooms/:roomId` (no `messageId`) and no longer reads `queryKeys.messages.detail`.

## 4. Time label copy

- [x] 4.1 In `MessagePermalinkTime`, after a successful clipboard write show `rooms.permalinkCopied` and do not `router.push`. Keep `@click.prevent.stop`. On clipboard failure, show `errors.unknown`. Verify a list-root time click copies the absolute permalink, shows the acknowledgement, and stays on `/rooms/:roomId`; new-tab / middle-click still open the isolated thread.

## 5. Verification

- [x] 5.1 Run `pnpm --filter @abinest/panel typecheck` and `pnpm --filter @abinest/panel lint` and verify both pass.
- [ ] 5.2 Manually confirm at desktop and `<1024px`, light and dark: list title and open control open `/rooms/:roomId/messages/:rootId` as the isolated card; show-all and in-place reply stay on `/rooms/:roomId`; root permalink shows one distinguished thread, no other threads, no new-thread composer, back returns to the list; a reply permalink not in the latest three shows that reply distinguished; archived list still has title/open links and no composers; time label from the list copies and stays on the list; chat permalink still uses the around window; mention and Spotlight message hits still use `room-message`.
