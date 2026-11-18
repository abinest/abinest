# Proposal

## Why

A signed-in user can read workspaces and rooms from the API directory, but the panel is still a flat menu. Until chat, private rooms, groups and threads open in the same shell, the directory stays a list and the message endpoints are not wired to the screen.

## What Changes

- The application shell shows the left directory and a search box at the top. The search box is visible; the typed text does not filter the directory, change the route or call an API.
- The left directory prints the `GET /directory` tree: project, workspace, thread and chat rooms, then private rooms and groups. Private and group rooms with `hiddenAt` set are not visible in the tree.
- A project and workspace row only opens or closes the branch. A project admin creates a workspace or a room with the `+` on the same row. A room row opens `/rooms/:roomId`.
- Dashboard, Projects and, for a platform admin, Users stay under the tree and open their current routes. On a narrow screen the left column drops into a drawer.
- The right side is the active route inside `NLayoutContent`. Each page prints its own title and leading links.
- `CHAT`, `PRIVATE` and `GROUP` use the same flat stream. The `ANNOUNCEMENT` room in the contract is the thread room in the panel; a thread is read and replied to on the `/rooms/:roomId/messages/:messageId` route.
- The unread marker, writing `lastReadAt`, message search and live updates are outside this change.

## Capabilities

### New Capabilities

- `panel-directory-shell`: The directory shell for a signed-in user, an inert search box, per-route page layout and a message screen by room kind.

### Modified Capabilities

- None. The navigation entries and routes of `weekly-time-entry`, `project-membership` and `admin-users` stay the same. The `workspace-rooms` and `room-messages` HTTP contract does not change. `panel-feedback` also applies to message writes.

## Impact

- `apps/panel`: the application shell, the directory, room routes, the message stream and thread screens. `en` / `tr` texts. The existing page routes are preserved.
- The API, Prisma and `@abinest/contracts` do not change in this change. The panel uses the existing directory and message endpoints.
