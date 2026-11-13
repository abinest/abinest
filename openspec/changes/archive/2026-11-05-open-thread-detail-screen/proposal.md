# Proposal

## Why

A thread permalink today opens the announcement room’s thread list and scrolls to a card. Sharing a root or a reply should open that conversation alone, not a feed of other threads. The list still needs in-place replies, so this adds a detail screen rather than turning cards into summaries.

## What Changes

- Opening `/rooms/:roomId/messages/:messageId` in an `ANNOUNCEMENT` room shows **one** thread: the same `ThreadCard`, isolated, with every reply loaded, focused on the message in the path. It MUST NOT render the room’s thread list or fetch that list to seek a card.
- The list at `/rooms/:roomId` stays a mini-conversation: last three replies, in-place “show all”, reply composer, and edit. Posting a new root still happens on the list and stays there after submit.
- The thread title and a separate visible control on each list card are real links to `/rooms/:roomId/messages/:rootId`. “Show all”, reply, edit, and the time label MUST NOT change the route. The time label copies that message’s permalink; opening the link in a new browsing context still opens the isolated thread.
- The detail screen offers a back control to `/rooms/:roomId` using the existing `rooms.back` copy. Chat, private, and group permalinks stay the around-window stream.
- No new public URL, no API or schema change, no database work. `design.md` is required and MUST diagram list vs detail routing and data loading.

**Non-goals:** `/threads/:id` URLs; a chat-like stream or bottom dock for thread detail; turning list cards into scanners; changing mention or Spotlight contracts; embedding reply previews on the list payload (`embed-thread-reply-previews`); chat around-window behavior.

## Capabilities

### New Capabilities

- None

### Modified Capabilities

- `panel-directory-shell`: Thread list title/control open the isolated card; announcement permalinks land on that card instead of seeking in the list; back returns to `/rooms/:roomId`.

## Impact

- `apps/panel`: `RoomView` branches announcement + `messageId` to an isolated thread; `ThreadList` drops permalink seek; `ThreadCard` gains title + open links; back control; TR/EN for the open control (`rooms.back` already exists).
- Mention inbox, Spotlight, and time-label hrefs keep `/rooms/:roomId/messages/:messageId`.
- `apps/api`, Prisma, and `@abinest/contracts` are unchanged.
