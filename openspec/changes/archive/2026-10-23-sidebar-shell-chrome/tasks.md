# Tasks

## 1. Texts

- [x] 1.1 Add the account menu group labels to `en.ts` and `tr.ts`: Account, Work, Preferences. The Admin group should use the existing `nav.admin` key. Profile, projects, time, users and sign-out should stay in the existing keys. Verify by comparing the files that the same keys exist in both.

## 2. Top bar

- [x] 2.1 `AppLayout` should not print `AppTopbar` and `AppTopbar.vue` should go out of use. The main column should be a flex column; `NLayoutContent` should take the remaining height. Below 1024 pixels a single directory button should sit above the content, carry the name `nav.directory` and open the drawer. This row should not print search, bell, theme or locale. On a wide screen the button row should not be rendered. Verify that `pnpm --filter @abinest/panel typecheck` passes.

## 3. Search dialog

- [x] 3.1 `useShellSearch` should hold a single module-level `open` state. The dialog and the capture-phase `Cmd/Ctrl+K` listener should be in `AppLayout`. `preventDefault` should be called when the shortcut is handled. If the target is `input`, `textarea` or `contenteditable` and the dialog is closed, the event should not be handled. If the dialog is open, the same shortcut should close it. Verify that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 3.2 `DirectorySearch` should drop the always-visible box. In the directory toolbar, a search icon next to the archive should open the same `open` state. The dialog should print a single field without a title, give focus to the field when it opens, and close with Escape and the mask. Typing in the field should not change the directory query, the route or the requests. `AuthLayout` and `JoinLayout` should not print this dialog. Verify this by reading the templates of `AppLayout` and the two auth layouts.

## 4. Account menu

- [x] 4.1 `DirectoryFooter` should not print the pages and admin dropdowns; a single strip-wide `UserMenu` should remain. The trigger should not be a circle: an avatar and the name with `NEllipsis` (the email if there is no name). If `avatarUpdatedAt` is set, `authApi.avatarUrl("thumb", ...)` should be the same-origin `src`; if empty or if the image errors, `PersonAvatar` should print initials. No blob address and no `Authorization` header should be used. The menu should open upward. Verify that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 4.2 The menu should print the email and role, then the groups Account (profile), Work (projects, time), Admin (users) for `ADMIN`, and Preferences (`ThemeToggle`, `LocaleSwitcher`). Sign-out should sit below the groups, separated by a divider. A `USER` should not see the admin group. The selected route should show a check icon on the relevant row. A theme or locale click should not close the menu or change the route. Profile, projects, time and users should open today's routes and emit `navigate`. Sign-out should end the session with the existing flow and open the sign-in screen. `AuthLayout` and `JoinLayout` should keep printing the theme and locale in their own templates. Verify this by reading the `UserMenu` option list and the two auth layouts.

## 5. Bell

- [x] 5.1 `NotificationBell` should sit in the directory toolbar, next to the archive. The popover should open `bottom-start`. The tab, badge, paging and read mark should stay the same. Since `AppTopbar` is gone, the bell should not be in the top bar. The sign-in and join layouts should not print the bell. Verify this by reading the `AppDirectory` template and the two auth layouts.

## 6. Verification

- [x] 6.1 Verify that `pnpm --filter @abinest/panel typecheck` passes.
- [ ] 6.2 By hand: on a wide screen there is no top bar; the toolbar has the search icon, the archive and the bell; the bottom strip shows an avatar and a name. The menu has groups, a `USER` does not see users, the theme does not close the menu. The search dialog opens with the icon and `Cmd/Ctrl+K`, and typing does not change the route. Below 1024 there is only the directory button in the content, the shortcut opens the dialog while the drawer is closed, and selecting a page from the menu closes the drawer.
