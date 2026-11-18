# Design

## Context

The directory column is in `AppDirectory`. The tree is `DirectoryTree`; the text menu under it is the `NMenu` rows in `AppNav`. The account menu is `UserMenu` on the right of `AppTopbar` and prints the name text as a button. The panel route is a welcome and account card in `DashboardView`. Directory data is read with `useDirectoryQuery` and `queryKeys.directory`. Project creation goes through `projectsApi.create`, workspace and room creation through `workspacesApi.create` and `workspacesApi.createRoom`. Room creation returns an `id`. The initial-letter rule is in `PersonAvatar`. The motivation is in `proposal.md`. The behavior is in `specs/panel-directory-shell/spec.md`.

## Goals / Non-Goals

**Goals:**

- Keep the bottom strip in the existing directory column's flex layout, outside the tree.
- Derive the panel landing inside `DashboardView` from the shared directory query.
- Derive the setup step from the directory data. Do not keep a separate setup record.

**Non-Goals:**

- Changing the `ProjectCreateView` flow. That screen keeps going to the project detail.
- Moving the router's sign-in, unknown address and unauthorized role returns to another route.
- Remembering the last opened room.
- A settings screen.

## Decisions

### The bottom strip replaces `AppNav`

After the tree, `AppDirectory` prints `DirectoryFooter`. `AppNav` is removed. The top toolbar and the scrolling tree stay in place. The column is a `height: 100%` flex column. The tree scrolls with `flex: 1` and `min-height: 0`. The footer is the last child of the column, so it stays in place when scrolling. On a narrow screen the same column goes into `NDrawer`, so the footer is in the drawer too.

`DirectoryFooter` holds three `NDropdown`s. Pages and admin use `placement="top-start"`, account `placement="top-end"`. A single `openKey` leaves only one menu open at a time. The pages icon is `LayoutGridIcon`, the admin icon `UsersIcon`. The selected route becomes `NButton` `type="primary"`. The account uses the existing `UserMenu` sign-out flow. The trigger becomes `PersonAvatar` instead of the name text. `size` 28. The email row in the menu stays. The role row is printed with `users.roleAdmin` and `users.roleUser`. `AppTopbar` does not print `UserMenu`.

Alternative: turning the text rows into icons and leaving the account in the top bar. Skipped. The two groups and the account are gathered in the same strip.

### The panel landing is in the view

`DashboardView` reads `useDirectoryQuery`. While the query is pending, `common.loading` is printed; on error, `useErrorMessage`. If the first active workspace room is found, `router.replace({ name: "rooms", params: { roomId } })` runs. `replace` leaves the panel route out of the history. Other routes do not open this view, so the redirect does not run on them. The panel returns in `router.beforeEach` do not change.

The first-room walk is in a pure function. Projects are in the order of the directory array. Workspaces are in `position` order. The first `ANNOUNCEMENT` or `CHAT` room with `archivedAt === null` is the target.

```mermaid
flowchart TD
  dash[DashboardView]
  query["useDirectoryQuery"]
  dash --> query
  query -->|pending| loading["common.loading"]
  query -->|error| err["locale error"]
  query -->|success| walk["firstActiveRoom"]
  walk -->|room id| replace["router.replace rooms"]
  walk -->|none| step["setupStep"]
  step -->|no project| projectForm["projectsApi.create"]
  step -->|admin project, no workspace| workspaceForm["workspacesApi.create"]
  step -->|admin project, first workspace| roomForm["workspacesApi.createRoom"]
  step -->|no admin project| memberCopy["member explanation"]
  projectForm -->|invalidate directory| query
  workspaceForm -->|invalidate directory| query
  roomForm -->|room id| replace
```

### The setup step is derived from the directory

`setupStep` reads the same directory object.

- If there is no project, the step is `project`.
- If there is no first project with `membershipRole === "ADMIN"`, the step is `member`.
- If that project has no workspace, the step is `workspace`.
- If it has, the step is `room` and the target is that project's first workspace.

The project form is validated with `createProjectSchema`. On success, `queryKeys.projects.all` and `queryKeys.directory` are invalidated. The view does not go to the project detail. The workspace and room forms use the same schema as `DirectoryCreate` and the `CHAT` initial value. On room success, `replace` runs with the returned `WorkspaceRoom.id` and the directory is invalidated. An empty name sends no request. The error stays in the step with `messageFor`. The send button is busy until the mutation finishes.

The member copy prints no form. Adding a workspace or room from a directory row stays with today's `DirectoryCreate`. If the directory changes while the guide is open, the step is derived again.

The guide uses `NCard` and `NForm`. There is no new color palette and no helper-class page. The texts are added to `en.ts` and `tr.ts` under `dashboard.setup`. The icon names are `nav.pages` and `nav.admin`.

### Relation to the shell

```mermaid
flowchart LR
  subgraph column [AppDirectory]
    name[app name]
    archive[archive control]
    tree[DirectoryTree]
    footer[DirectoryFooter]
  end
  subgraph bar [AppTopbar]
    search[DirectorySearch]
    locale[LocaleSwitcher]
    theme[ThemeToggle]
    bell[NotificationBell]
  end
  footer --> pages[pages NDropdown]
  footer --> admin[admin NDropdown]
  footer --> account[UserMenu avatar]
  pages --> projectsRoute["/projects"]
  pages --> timeRoute["/time"]
  admin --> usersRoute["/users"]
```

The admin button is printed only when `user.role === "ADMIN"`. When a route is opened from the footer, `AppDirectory` passes the `navigate` event up as today and `AppLayout` closes the drawer.

## Risks / Trade-offs

- [A cold directory query shows loading text for a moment on the panel] → The sidebar starts the same query when the shell opens. If the cache is full, the redirect happens in the same turn. The welcome card is not printed.
- [The first room is the first project by name, not the last used room] → The spec chooses this. There is no separate last-room record.
- [A member in a project with no room sees no form] → The copy says so. Project creation is open only when there is no project at all in the directory.
- [`ProjectCreateView` still goes to the detail] → The guide is a separate entry point. The two flows do not share each other's success.

## Migration Plan

A panel release is enough. No data is moved. Rolling back means returning the panel shell and the panel page to their old state. The old text rows and the welcome card are not tied to the API.

## Open Questions

None.
