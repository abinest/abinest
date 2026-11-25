# Tasks

## 1. Directory row

- [x] 1.1 In `apps/panel/src/components/layout/DirectoryTree.vue`, update only the workspace room loop. A `CHAT` row should show a 16 px `HashIcon`, an `ANNOUNCEMENT` row a 16 px `MessagesSquareIcon`; the icon should be `aria-hidden`. Next to the icon, a `span` hidden with a local class that is clipped out of the flow should carry the `rooms.chat` or `rooms.thread` text in the active language. The visible `room.name` and `NBadge` should stay in the same row. `openRoom` should stay the same. No kind icon should be added to the private and group loops. No new locale key should be added. Verify that the file has the two icon branches and that the private/group templates have no kind icon.

## 2. Verification

- [x] 2.1 `pnpm --filter @abinest/panel typecheck` should pass. In the browser, verify that under a workspace a thread row and a chat row show different icons, the visible room names and the unread badge, that selecting a row opens `/rooms/:roomId`, and that direct and group rows do not have these icons.
