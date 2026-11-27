# Tasks

## 1. Shared invite dialog

- [x] 1.1 Add `apps/panel/src/lib/join-url.ts` that builds the absolute `/join/:token` URL from the router and a token, and switch `ProjectMembersView.vue` token rows to it; verify with a `node --test` spec in `apps/panel/test/lib/join-url.spec.ts`
- [x] 1.2 Create `apps/panel/src/components/projects/ProjectInviteDialog.vue` (controlled `show`, `projectSlug`) with the duration select defaulting to `7d`, create mutation that invalidates `queryKeys.projects.joinTokens`, result state with join URL and copy, and in-dialog error lines; add `apps/panel/test/components/project-invite-dialog.test.ts` covering default `7d`, create success showing the URL, copy success message, `PROJECT_INSUFFICIENT_ROLE` error shown without a URL, and reset to the form on reopen
- [x] 1.3 Replace the inline create form and created-link modal in `ProjectMembersView.vue` with a button that opens `ProjectInviteDialog`; remove now-unused state and keys; verify `pnpm exec turbo run lint typecheck test --filter=@abinest/panel` passes

## 2. Workspace create dialog

- [x] 2.1 Add `apps/panel/src/components/layout/DirectoryCreateDialog.vue` (controlled `show`, `projectSlug`) holding the workspace name form, busy submit, in-form error, directory invalidation, close and acknowledgement on success; narrow `DirectoryCreate.vue` to room creation only; add a component test for success closing the dialog and failure keeping the error in the form

## 3. Project actions menu in the directory

- [x] 3.1 Add `directory.projectActions`, `directory.invite`, `directory.manageMembers` to `en.ts` and `tr.ts`; verify typecheck passes with both locales
- [x] 3.2 In `DirectoryTree.vue`, replace the project row's pencil and `DirectoryCreate` with an admin-only `NDropdown` trigger whose options are invite, add-workspace, edit/done-editing, and members; dispatch to `ProjectInviteDialog`, `DirectoryCreateDialog`, `toggleEdit`, and `router.push({ name: "project-members" })`; mount each dialog once driven by a slug ref
- [x] 3.3 Render a Done control on the project row while that project's edit mode is on, calling `toggleEdit`, disabled while `reorderBusy`
- [x] 3.4 Add `apps/panel/test/components/directory-project-actions.test.ts` covering: member row has no trigger; admin menu lists the four items in order; opening the menu does not toggle the branch or change the route; Edit turns on edit mode and shows Done, Done turns it off; the edit item reads Done editing while active; switching to another project's Edit leaves only that project editing; Manage members routes to `project-members`
- [x] 3.5 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/panel` and verify it passes
