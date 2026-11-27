# Proposal

## Why

A project admin can only create a join link from `/projects/:slug/members`, which is reachable only from the projects list. Inviting someone is a common action, but it is hidden behind two navigations away from the directory where the admin spends their time. The project row also carries two separate icon controls (edit and add workspace). They crowd the row, and adding a third would make it worse.

## What Changes

- The project row in the directory replaces its separate edit control and add-workspace control with one actions menu trigger, visible only to project admins.
- The menu offers four items: **Invite people**, **Add workspace**, **Edit** / **Done editing**, and **Manage members**.
- **Invite people** opens a dialog in place. The admin chooses a duration (default `7d`), creates a join token, and copies the join URL from the same dialog. The route does not change.
- **Add workspace** opens the existing workspace-name form in a dialog instead of a popover anchored to the row.
- **Edit** toggles that project's edit mode as before. While edit mode is on, the project row also shows a visible **Done** control so the admin can leave edit mode without reopening the menu.
- **Manage members** opens `/projects/:slug/members`.
- The members screen keeps its own create-link flow and shares the same create and copy behaviour with the directory dialog.
- The workspace row's add-room control stays as a separate control.
- No API, contract, or database change. The existing join token create endpoint is reused.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `panel-directory-shell`: the project row exposes add-workspace and edit mode through an admin actions menu instead of separate controls, adds a visible Done control during edit mode, and adds the Manage members entry.
- `project-join-link`: a membership admin can create and copy a join link from the directory without opening the members screen.

## Impact

- Panel only: `apps/panel/src/components/layout/DirectoryTree.vue`, `DirectoryCreate.vue`, `apps/panel/src/views/projects/ProjectMembersView.vue`, a new shared invite dialog component, and `en`/`tr` locale files.
- Panel component tests under `apps/panel/test/components/`.
- No API, `@abinest/contracts`, Prisma, environment, Docker, or plugin SDK change. No `abinest/docs` page describes this panel control layout, so no docs update is required.
