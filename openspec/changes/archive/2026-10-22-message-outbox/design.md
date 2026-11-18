# Design

## Context

Chat, the thread root and the thread reply each keep a separate `useMutation`. The composer deletes the draft on send; the success callback deletes the same field once more. The chat button is locked while `isPending`, the field is not locked. The thread root prints `rooms.threadPosted` on success. The three success paths write the message to the head of the first page of the relevant infinite query; if there is no page, they do not write. The live `message.created` ignores the same id with `upsertMessage`. `queryClient` is a single instance in `apps/panel/src/plugins/query.ts` and registers after Pinia. The panel has no unit test runner. See proposal.md and `specs/message-outbox/spec.md`.

## Goals / Non-Goals

**Goals:**

- Three sends in a single in-memory box, with one in-flight request per room.
- An unconfirmed item does not enter the query cache. Confirmation runs the existing cache write on an empty page too.
- The marker next to the time carries loading, success and error. The error code stays untranslated.

**Non-Goals:**

- A control that deletes a failed item, editing the failed text. The success mark and in-flight items are not kept across a refresh.
- A client id in the request, the API or live event schema, Prisma, Bruno.
- A new test runner for the panel.

## Decisions

### The box lives in Pinia, not in the cache

`apps/panel/src/stores/outbox.store.ts` is a setup store. Items are in the `items` array. Confirmed server ids are in the `acknowledgedIds` array. Both are in memory. `failed` items are kept in `localStorage` under the key `abinest.outbox.failed.<userId>`. The store restores this list once the user id is known. Sign-out deletes the key. `queued` and `sending` are not written; they drop on refresh.

An unconfirmed item is not written into `queryKeys.rooms.messages` or `queryKeys.messages.replies`. The `sequence` in that cache drives the read mark. A live event and a page refresh would drop or duplicate a fake id.

Alternative: putting the item into the first page of the infinite query with a fake id. It conflicts with the read mark and with refresh.

```ts
type OutboxKind = "chat" | "thread" | "reply";
type OutboxStatus = "queued" | "sending" | "failed";

interface OutboxItem {
  clientId: string;
  roomId: string;
  kind: OutboxKind;
  threadId: string | null;
  title: string | null;
  body: string;
  author: { id: string; email: string; name: string | null };
  enqueuedAt: string;
  status: OutboxStatus;
  errorCode: string | null;
}
```

`clientId` is `crypto.randomUUID()`. The author is copied as `{ id, email, name: name ?? null }` from the `useAuthStore().user` record at send time. If there is no session user, nothing is queued. `enqueuedAt` is the ISO time of that moment.

### The pump keeps one `sending` per room

`enqueue` appends the item to the end of the array as `queued` and calls `pump(roomId)`. If there is a `sending` in that room, the pump returns. Otherwise it makes the first `queued` item in the array `sending` and calls the existing client by its kind:

- `chat`: `messagesApi.createChat(roomId, { body })`
- `thread`: if the body is empty, `createThread(roomId, { title })`, otherwise `{ title, body }`
- `reply`: `messagesApi.createReply(roomId, { parentId: threadId, body })`

An error makes the item `failed` in place and writes `normalizeError(error).code`. The next `queued` item continues the pump. `retry(clientId)` clears the code, makes the status `queued`, does not move the item in the array, and calls the pump. `queued` and `sending` use the same loading mark.

Success and a matching live event delete the item and put the server id into `acknowledgedIds`. The store gets `queryClient` via `@/plugins/query`; `useQueryClient()` is not called in the store setup because Pinia is set up before the query plugin.

The cache write moves to a shared helper. If the page is missing or empty, a one-page `InfiniteData` is built: `pages: [{ data: [message], nextCursor: null, hasMore: false }]`, `pageParams: [undefined]`. If the page exists, today's prepend stays and the same id is not added a second time. Chat and thread root use `queryKeys.rooms.messages(roomId)`. The thread list already reorders by `lastActivityAt`. A reply uses `queryKeys.messages.replies(threadId)`.

The user id is captured in the closure when the request starts. If the id has changed when the response arrives, or there is no session, nothing is written to the cache or to `acknowledgedIds`. The `failed` mark is not set either.

Alternative: a single global queue. When the room changes, the second room's send waits for the first. The spec does not want that.

### A live event matches the single in-flight item

`matchesInFlight` lives next to the store as a pure function. `useRealtimeRooms` calls it after writing the cache as it does today. For a match, the item must be `sending`, the room must be the same, `message.author.id` must be the session user, and the body must be the same.

- `reply`: `event.threadId` and `message.parentId` are the same as the item's `threadId`.
- `thread`: `event.threadId` and `message.parentId` are empty, `message.title` is the same as the item's title.
- `chat`: `event.threadId` and `message.parentId` are empty, `message.title` is an empty string. A chat row is written in the API as `title: ""`.

On a match, the item is deleted and the server id goes into `acknowledgedIds`. When the HTTP response writes the same id again, the helper does not add a second copy. Another author's event leaves the item in place.

The read mark stays in the array calculation in `MessageStream.highestSequence` and `ThreadList`. This calculation sees only the `sequence` values in the cache.

### The screen merges items outside the cache

After the server rows, `MessageStream` prints that room's `chat` items in array order. The avatar group is computed on this merged list. `ThreadList` prints that room's `thread` items in reverse array order, above the confirmed threads. `ThreadCard` prints the `reply` items for that `threadId` below the visible replies. All three use `MessageDeliveryMark` next to the time. A confirmed row gets the success mark if its id is in `acknowledgedIds`. If an item is `failed`, the translated `errors.<code>` and the resend control are visible. There is no cancel control.

`MessageComposer` and `ThreadComposer` drop the `busy` and write `error` props. The chat composer stays `disabled` until the room messages are loaded. Send clears the field after validation and hands the text up. `ThreadList` closes the form on this event, not on success. The three success paths do not call `useMessage().success`.

The accessible names of the mark go into `en.ts` and `tr.ts`. `.cursor/rules/panel.mdc` leaves these three writes outside the busy control, the write error in the form and the success confirmation; it is written next to the notification-read exception.

When the session id changes from an id to `null` or to another id, the store clears `items` and `acknowledgedIds`. The first `null` → id transition does not delete the box.

```mermaid
flowchart TD
  composer["MessageComposer or ThreadComposer"]
  view["MessageStream, ThreadList or ThreadCard"]
  store["outbox store: items"]
  api["messagesApi createChat, createThread or createReply"]
  cache["queryClient: rooms.messages or messages.replies"]
  live["useRealtimeRooms message.created"]
  auth["auth store user id"]
  ack["acknowledgedIds"]

  composer -->|"valid draft, field cleared"| view
  view -->|enqueue| store
  store -->|"at most one sending per room"| api
  api -->|Message| store
  store -->|"upsert by id, create the page if empty"| cache
  live -->|"upsert by id"| cache
  live -->|matchesInFlight| store
  store -->|"remove the item, add the server id"| ack
  auth -->|"id null or another user"| store
  store -->|"this room's or thread's items"| view
  ack -->|"success next to the time"| view
```

```mermaid
stateDiagram-v2
  [*] --> queued: enqueue
  queued --> sending: pump takes the first queued item in the room
  sending --> [*]: HTTP success or matching message.created
  sending --> failed: HTTP error and the item still exists
  failed --> queued: retry in place
```

## Risks / Trade-offs

- [If another device writes the same body at the same time as this client's in-flight item, the match deletes the item early] → If the HTTP response is for the same user, it still writes the returned message. A short gap is accepted. A client id is outside this change.
- [Sign-out races with the HTTP response] → The response is not written to the cache if the user id captured at the start of the request no longer holds.
- [A failed body stays in memory when the room changes] → The spec wants that. Refresh and sign-out drop it.
- [Chat `title: ""` could be confused with a thread title] → The match requires the kind and the title together. An empty thread title does not go to the API.

## Migration Plan

A panel release is enough. There is no database, contract or Bruno step. Rollback is reverting the panel release. An in-flight item drops on refresh. A failed item stays in the same user's browser.

## Open Questions

None.
