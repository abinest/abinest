# Tasks

## 1. Texts

- [x] 1.1 Add the `nav.pages`, `nav.admin` and `dashboard.setup` texts to `en.ts` and `tr.ts`. The project, workspace and room steps, the member explanation and the role labels should use the existing `users.roleAdmin` / `users.roleUser` keys. Verify that the same keys exist in both files.

## 2. Directory bottom strip

- [x] 2.1 Add `DirectoryFooter` and print it in `AppDirectory` in place of `AppNav`. The pages menu should open `/projects`, the admin menu should open `/users`, and a `USER` should not see the admin icon. The selected route should make the relevant icon `primary`. The menus should open upward and when one opens the other should close. The Panel, Projects and Users rows should not stay under the tree. `AppNav` should be removed from use. Verify that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 2.2 Make the `UserMenu` trigger a `PersonAvatar`. The email row, the platform role and sign-out should stay in the menu. Sign-out should close the session and open the sign-in screen. `AppTopbar` should not print the account menu. Search, language, theme and notifications should stay in the top bar. Verify that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 2.3 When a target is selected from the footer, `AppDirectory` should emit `navigate`. The narrow drawer should close with this event. The footer should stay outside the scrolling tree. Verify this by reading that the `AppLayout` drawer-closing flow is tied to the footer selection.

## 3. Panel landing

- [x] 3.1 Add pure functions that derive the first active workspace room and the setup step from the directory object. The walk should skip archived, private and group rooms. The step should be `project` if there is no project, `workspace` if a manageable project has no workspace, `room` if a workspace exists, and `member` if there is no membership admin at all. Verify from the branching in the file that the functions distinguish these four outcomes.
- [x] 3.2 `DashboardView` should print loading while the directory query is pending and a localized error on failure. If there is an active room, it should open `/rooms/:roomId` with `router.replace`. It should not print the welcome card. The redirect should not run on `/projects` and `/time`, since they do not open this view. The `router.beforeEach` panel returns should stay the same. Verify that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 3.3 Print the form of the next step in the guide. Project creation should stay on the panel route and invalidate the directory and project queries. Workspace creation should move to the room step. Room creation should open the room with the returned `id`. An empty name should send no request. The error should stay in the step. The send button should be busy until the write finishes. The member step should print no form. `ProjectCreateView` should keep going to the project detail. Verify that `pnpm --filter @abinest/panel typecheck` passes.

## 4. Verification

- [x] 4.1 Verify that `pnpm --filter @abinest/panel typecheck` passes.
- [ ] 4.2 By hand: a `USER` account has no admin icon, and the account menu is in the bottom strip, not in the top bar. An account with an active workspace room goes to that room when it opens `/`. An account with no project sees the project form. In an empty project where they are only a `MEMBER`, they see no form.
