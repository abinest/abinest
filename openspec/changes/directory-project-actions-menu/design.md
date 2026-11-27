# Design

## Context

- `DirectoryTree.vue` renders each project row with two admin-only icon buttons: a pencil that calls `toggleEdit(project)`, and `DirectoryCreate` in `workspace` mode, which is an `NPopover` anchored to its own `+` button.
- `DirectoryCreate` is reused on workspace rows in `room` mode. That use stays unchanged.
- Join token creation, the duration list, `joinUrl()`, `copyLink()` and the "created link" modal all live inside `ProjectMembersView.vue`. The view reads the slug from the route, so it cannot be reused from the directory as is.
- `DirectoryRenameDialog.vue` already shows the project's controlled `NModal` pattern (`show` prop + `update:show` emit). `UserMenu.vue` already uses `NDropdown` with `trigger="click"` and `@select`.
- No API change: `projectsApi.createJoinToken(slug, { duration })` and `queryKeys.projects.joinTokens(slug)` exist.

## Goals / Non-Goals

**Goals:**
- One `NDropdown` per admin project row that owns invite, add workspace, edit, and manage members.
- One shared invite component used by both the directory and the members screen.

**Non-Goals:**
- Changing the workspace row's add-room popover.
- Changing token listing, revoke, role change, or removal on the members screen.
- Keyboard shortcuts or a right-click context menu on the row.

## Decisions

### D1. Click-triggered `NDropdown`, not a right-click context menu
The row gets an icon trigger (`EllipsisIcon` from `@lucide/vue`) wrapped in `NDropdown trigger="click"`, matching `UserMenu.vue`. A right-click menu is not discoverable and does not work on touch, and the directory already uses a drawer on narrow viewports.
The trigger uses `@click.stop` semantics the same way the existing tool buttons avoid toggling the branch (they sit outside the branch button inside `.directory-row-actions`).

### D2. Dropdown items open dialogs, not popovers
`NDropdown` closes on select, so a popover anchored to a menu item has nothing to attach to. `DirectoryCreate` gains a controlled dialog form for workspace creation:
- Add `DirectoryCreateDialog.vue` (controlled `show` / `update:show`, props `projectSlug`), holding the workspace name form and the mutation currently in `DirectoryCreate`'s workspace branch.
- `DirectoryCreate.vue` becomes room-only (`mode` prop removed or narrowed to room), so the popover keeps serving the workspace row.

Alternative considered: one component that renders as either popover or modal. Rejected because the two branches would share little beyond the mutation and would need a mode switch in the template.

### D3. Shared `ProjectInviteDialog.vue`
New component at `apps/panel/src/components/projects/ProjectInviteDialog.vue` with props `show`, `projectSlug` and emit `update:show`. It owns:
- duration select (`unlimited`, `30d`, `7d`, `1d`, `1h`, default `7d`),
- the create mutation, which invalidates `queryKeys.projects.joinTokens(projectSlug)` on success,
- the created URL with copy action and the error lines.

The dialog has two states in one `NModal`: form, then result. Reopening resets to the form state with `7d`.
`joinUrl()` moves to a small helper (`apps/panel/src/lib/join-url.ts`) taking the router-resolved path, so the members table keeps using it for listed tokens.

`ProjectMembersView.vue` replaces its inline form and "created link" modal with a "Create join link" button that opens `ProjectInviteDialog`. This keeps one create flow; the screen's token table, revoke, roles, and removal are untouched.

Alternative considered: keep the inline form on the members screen and only reuse the result modal. Rejected because the duration list, default and error handling would then exist twice.

### D4. Edit state and visible Done
`editingProjectId` and `toggleEdit()` stay in `DirectoryTree.vue`. The menu item label is computed per project from `isEditing(project.id)`. When editing, the row renders a compact Done button (check icon, `directory-tool--on` styling) next to the menu trigger; it calls the same `toggleEdit()`. The Done button and the menu item are disabled while `reorderBusy` is true, as the pencil is today.

### D5. Menu options
Built in `DirectoryTree.vue` per project with `h()` icons, keys `invite`, `add-workspace`, `edit`, `members`. `@select` dispatches:

```mermaid
flowchart LR
  Row[Project row - ADMIN] --> Trigger[Ellipsis trigger]
  Row --> Done[Done button - only while editing]
  Trigger --> Menu[NDropdown]
  Menu -- invite --> Invite[ProjectInviteDialog]
  Menu -- add-workspace --> CreateWs[DirectoryCreateDialog]
  Menu -- edit --> Toggle[toggleEdit project]
  Done --> Toggle
  Menu -- members --> Route["router.push project-members"]
  Invite -- createJoinToken --> API[(POST join tokens)]
  Invite -- invalidate --> TokensKey[queryKeys.projects.joinTokens]
  CreateWs -- workspacesApi.create --> API2[(POST workspaces)]
  CreateWs -- invalidate --> DirKey[queryKeys.directory]
  Members[ProjectMembersView] --> Invite
```

Only one dialog instance of each kind is mounted in `DirectoryTree.vue`; the selected project slug is stored in a ref (`inviteSlug`, `createWorkspaceSlug`) and drives `show`.

### D6. Locale keys
Add `directory.projectActions`, `directory.invite`, `directory.manageMembers` in `en.ts` and `tr.ts`. Reuse `directory.addWorkspace`, `directory.edit`, `directory.doneEditing`, and the existing `projects.*` duration, copy, and created-link keys.

## Risks / Trade-offs

- [Members screen visual change: the inline duration form becomes a button + dialog] → Same fields and messages; acceptable since the user asked for one invite flow.
- [Menu trigger inside the row could still bubble to the branch button] → The trigger stays in `.directory-row-actions`, outside the branch `NButton`, like the current tool buttons; a component test asserts the branch does not toggle.
- [Two directory dialogs mounted once with a slug ref] → The slug ref is set before `show` turns true; dialogs reset their form when `show` becomes true.

## Manual verification

- Admin project row shows only the ellipsis trigger; member row shows nothing.
- Invite people → 7d preselected → Create → URL and Copy appear in the same dialog; members screen lists the token.
- Add workspace dialog creates a workspace and closes.
- Edit → Done button appears on the row; Done exits edit mode; menu reads Done editing while active.
- Manage members opens `/projects/:slug/members`.
- Light and dark themes, and the narrow-viewport drawer.
