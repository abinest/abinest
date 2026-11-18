# Tasks

## 1. Client and texts

- [x] 1.1 In `apps/panel/src/api/rooms.api.ts`, add `GET /directory` and `GET /rooms/:id`; validate the responses with `directorySchema` and `roomSchema`. In `apps/panel/src/api/messages.api.ts`, add the room message list, message create and `GET /messages/:id/replies`. In `query-keys.ts`, add the keys for `directory`, room detail, room messages and replies. Verify that these endpoints and keys are in the three files.
- [x] 1.2 Add the directory, room and write-success keys to `en.ts` and `tr.ts` (including `rooms.sent`, `rooms.threadPosted`, `rooms.replied`). Add `errors.ROOM_NOT_FOUND` and `errors.MESSAGE_NOT_FOUND` to both files. Verify that these keys exist in both files.

## 2. Shell

- [x] 2.1 `AppLayout` should hold `NLayoutContent` and `RouterView` on the content side. There should be no shared frame and no `Teleport`.
- [x] 2.2 `DirectorySearch.vue` should be an `NInput` in the top bar. The text should stay local; there should be no watcher, route or request. `AppNav.vue` should show Dashboard and Projects to everyone and Users only to the platform `ADMIN` role, and go to the current routes. Verify that the search box makes no request and the Users condition is present.
- [x] 2.3 Add `useDirectoryQuery`, `DirectoryTree.vue` and `AppDirectory.vue`. The tree should use `GET /directory`. Private and group rooms with `hiddenAt` set should be dropped. The private room label should be the other person's name, or their email if absent. An empty workspace should be visible. A project and workspace row should only open and close the branch. A room row should open `/rooms/:roomId`. The error should stay in the column as a translated code and not look like an empty tree. Verify that this filtering and the row behavior are in the code.
- [x] 2.4 `AppLayout.vue` should use `AppDirectory` on a wide screen, put the same component in the left drawer below 1024 px, and close the drawer when a room or an existing destination is selected. `AppTopbar.vue` should take `DirectorySearch` in the middle; language, theme, bell and user menu should stay. `AppSidebar.vue` should be removed. Verify that no sidebar remains in the shell and the breakpoint is present.
- [x] 2.5 The project `ADMIN` row should have a `+` that creates a workspace, and the workspace row one that creates a room. A `MEMBER` should not see them. A row click should open and close the branch. Success should refresh the directory.

## 3. Existing pages

- [x] 3.1 The dashboard, project list, project create, project detail, members, user list and user detail inside the shell should print their own `PageTitle` component. The leading links should stay on that page. The routes should stay the same. Sign-in, registration and join should leave `PageTitle`.

## 4. Room screens

- [x] 4.1 Add `rooms` (`/rooms/:roomId`) to `router/index.ts`. It should be under the authenticated shell. `/rooms/:roomId/messages/:messageId` should return to the room route. The shell should not choose a height by route.
- [x] 4.2 `RoomView.vue` should read the room with `GET /rooms/:id`. For `CHAT`, `PRIVATE` and `GROUP`, it should print `MessageStream.vue` and the `MessageComposer.vue` below it. The page title should be the other person in a private room and the room name in the others. Consecutive messages from the same person should be grouped under a single avatar and each message should have a time label. The stream should reverse the `sort=createdAt:desc` pages and show the newest message at the bottom; the next cursor should add an older page to the top. The composer should take only a body, and an empty body should not go out. On success the returned message should be added to the bottom and `rooms.sent` shown. The error should be an `NText` in the flow. `ROOM_NOT_FOUND` should be visible on the page and the composer should not be printed. Verify that this order and the error arm are in the code.
- [x] 4.3 `ThreadList.vue` should show the threads newest on top, in separate cards. The post form should come closed; the control that opens it should be `rooms.postInChannel` and the open state should be a card that closes from the top right. An empty title should not go out. On success the new thread should appear in the list, the form should close and `rooms.threadPosted` should be shown. Selecting a card should not change the route. The owner and time should sit at the top of the card, with an inert avatar. The root and the replies should be separated by a horizontal line. The newest three replies should be visible; each reply should have an avatar and time; "show all" should open the earlier replies above. The reply control on the horizontal line should open the body form. On success the reply should appear in the card and `rooms.replied` shown.

## 5. Verification

- [ ] 5.1 `pnpm --filter @abinest/panel typecheck` should pass. Verify the following in the browser: search text does not change the directory or the route; project and workspace rows have an open/closed icon; a room row opens the stream and the composer is stuck to the bottom; a thread card does not go to detail, replies expand in the card; on a narrow screen the drawer closes after selection; the `USER` role does not see Users; a project admin adds a workspace and a room from the directory.
