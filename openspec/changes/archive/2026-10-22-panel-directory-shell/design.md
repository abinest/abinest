# Design

## Context

The authenticated shell is in `AppLayout.vue`: a 240 px `AppSidebar`, a 56 px `AppTopbar`, and a `RouterView` body. Below 1024 px the sidebar becomes an `NDrawer`. The directory and message endpoints are ready in the API (`GET /directory`, `GET /rooms/:id`, `GET/POST /rooms/:id/messages`, `GET /messages/:id/replies`). The panel does not call these endpoints. `PageTitle` is in each view's own body; some carry a `#leading` slot. Write feedback is the `panel-feedback` rule. See proposal.md and `specs/panel-directory-shell/spec.md`.

## Goals / Non-Goals

**Goals:**

- The left column has the directory tree and the existing app links.
- The right side is a single frame; the title strip is separate from the view body.
- The room kind is chosen from the `GET /rooms/:id` response. Stream pages are reversed so the newest message sits at the bottom.

**Non-Goals:**

- Wiring behavior to the search box. There is no separate filter composable.
- Writing `lastReadAt`, an unread marker, message body search, WebSocket.
- Changing the API, Prisma or `@abinest/contracts`.

## Decisions

### Shell files

`AppSidebar.vue` is removed. In its place:

- `components/layout/AppDirectory.vue` — lays out the column: the tree, with `AppNav` below it.
- `components/layout/DirectoryTree.vue` — project / workspace branches and room rows. Selecting a project and workspace only changes the `expanded` state. Selecting a room goes to the `rooms` route.
- `components/layout/AppNav.vue` — Dashboard `/`, Projects `/projects`, and for admins Users `/users`. Today's role condition stays here.
- `components/layout/DirectorySearch.vue` — an `NInput` in the top bar. `v-model` is a local ref; it is not watched and sends no request.
- `components/layout/ContentFrame.vue` — the title strip and the scrolling body. The body is `RouterView`.

On a wide screen `AppLayout.vue` uses `AppDirectory` as the sider; on a narrow screen it puts the same component in the drawer. The breakpoint stays today's `(min-width: 1024px)`. `AppTopbar.vue` takes `DirectorySearch` in the middle; language, theme, bell and user menu stay on the right.

Alternative: keeping the tree and the app menu in one file. The two jobs would get mixed. Alternative: wiring the search to the directory. In this slice the box is deliberately empty.

### Directory data

`api/rooms.api.ts` calls `GET /directory` and `GET /rooms/:id`, and validates the responses with `directorySchema` and `roomSchema`. `useDirectoryQuery` uses TanStack Query. The key is `queryKeys.directory`. Private and group rooms with `hiddenAt` set are dropped before entering the tree. The private room label is `otherUser.name`, or `otherUser.email` if absent. Group and workspace rooms use `name`. An empty workspace row stays.

The error becomes an `NText` in the column with `useErrorMessage`. While waiting, the existing loading text stays in the column.

### Page layout

`AppLayout` holds `NLayoutContent` and `RouterView` on the content side. Each route prints its own `PageTitle` component; the leading links are inside that page. There is no shared frame and no `Teleport`.

Alternative: putting the title in route meta. The project name and the welcome text do not come with static meta.

### Directory creation

If the project's `membershipRole` is `ADMIN`, the project row has a separate `+` that creates a workspace, and the workspace row has one that creates a room. The row itself still only opens the branch. The requests are `POST /projects/:slug/workspaces` and `POST /projects/:slug/workspaces/:workspaceSlug/rooms`. The room kind stays `ANNOUNCEMENT` or `CHAT` in the contract; the panel shows the `ANNOUNCEMENT` label as thread. Success refreshes the `queryKeys.directory` query.

### Room screens

Routes under `AppLayout`:

- `rooms` → `/rooms/:roomId` → `views/rooms/RoomView.vue`. The shell does not choose a separate height for this route.
- `/rooms/:roomId/messages/:messageId` returns to the room route. There is no separate thread screen.

`RoomView` reads the room with `GET /rooms/:id`. For `CHAT`, `PRIVATE`, `GROUP`, `MessageStream` stretches its own box down to the bottom of the content area, the composer stays under that box, and the input and the send button are vertically aligned on the same row. For `ANNOUNCEMENT`, `ThreadList`. Page title: the other person in a private room, the room name in the others. The panel names this room a thread; the contract kind stays `ANNOUNCEMENT`. The thread form starts closed; "Post in channel" opens it. Each thread is in its own card. Replies sit compact in the card; when expanded, the full body and the reply form appear. Selecting a card does not change the route.

`api/messages.api.ts` calls list, create and reply list. The stream and thread root page by cursor with `useInfiniteQuery`. The stream request uses `sort=createdAt:desc` (this is also the API default). Each page is reversed on screen; the next cursor brings an older page and it is added to the top. So the first screen is the newest page and reading goes from old to new, top to bottom. Thread roots stay in the same descending order, not reversed, with older ones below. Replies use the default ascending order of `GET /messages/:id/replies`; the next page is added to the bottom.

`MessageComposer` takes only a body (`createChatMessageSchema` / `createAnnouncementReplySchema`). `ThreadComposer` takes a title and an optional body (`createAnnouncementRootSchema`) and sits above the thread list. An empty submit stays in Zod and no request goes out.

A successful write adds the returned message to the relevant query and prints `useMessage().success`. Keys: `rooms.sent`, `rooms.threadPosted`, `rooms.replied`. The error becomes an `NText` with `errors.<code>` in that screen's flow. `errors.ROOM_NOT_FOUND` and `errors.MESSAGE_NOT_FOUND` are added to `en` and `tr`.

When the room query errors with `ROOM_NOT_FOUND`, it is shown on the page and the composer is not printed. When the thread query gives `MESSAGE_NOT_FOUND`, the same pattern applies.

### Existing pages

The dashboard, project list, project create, project detail, members, user list and user detail each print their own `PageTitle` component. Their bodies and routes do not change. The project form and the user form stay inside this shell.

## Risks / Trade-offs

- [Reversing a descending page can break the order at a page boundary] → Each page is reversed within itself, and an older page is added to the top as is. A new message does not refetch the query from the start; the returned row is added to the bottom.
- [The title does not come with route meta] → Each view prints its own `PageTitle` component. Auth and join also leave `PageTitle`.
- [A directory error can look like an empty tree] → The error text is printed in place of the tree.

## Migration Plan

Only a panel release. The API and contract stay the same. Rollback is reverting this change's panel diff.
