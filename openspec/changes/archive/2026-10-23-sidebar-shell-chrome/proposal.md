# Proposal

## Why

In the signed-in shell, the top bar, the tools above the directory and the three separate menus below share the same job. Search stands as a visible box but searches nothing; the account, pages and admin are separate icons. Reducing the shell to a single directory column gathers navigation and preferences in one menu.

## What Changes

- **BREAKING** The top bar is removed in the signed-in shell. The search field, language, theme and bell no longer sit in that bar. The content frame starts from the top of the page.
- The bell moves to the toolbar above the directory, next to the archive button. The unread / read tabs, the badge and the marking behavior stay the same. The sign-in and join screens have no bell. On a narrow screen the bell is inside the drawer together with the directory.
- The pages icon, the admin icon and the avatar-only account button in the bottom strip merge into a single account trigger. The trigger is strip-wide: an avatar and the visible name (the name if present, otherwise the email). If the name does not fit it is truncated. Clicking opens the menu upward.
- The menu is grouped: Account (profile), Work (projects, time), Admin (users, only platform role `ADMIN`), Preferences (theme and locale). Sign-out stays outside the groups, at the bottom of the menu. A `USER` does not see the admin group. The panel route is not in the menu.
- Theme and locale are in this Preferences group in the signed-in shell. Changing them does not close the menu and does not change the route. The theme and locale on the sign-in, registration and join screens stay in place, outside the menu.
- The avatar is the same-origin image from `GET /auth/me/avatar` if `avatarUpdatedAt` is set; if empty, it is the existing initials avatar. A blob address or an `Authorization` header is not used.
- Search becomes an icon in the same toolbar. The icon or `Cmd/Ctrl+K` opens a dialog in the center. The dialog's field behaves like today's box: typing does not filter the directory, does not change the route, sends no request. There is no result list. The shortcut works from the shell even when the drawer is closed. When focus is in an editable field the shortcut does not open the dialog; if the dialog is already open the shortcut closes it.
- Below 1024 pixels, the only control that opens the directory is on the left edge of the content frame. It is not a bar; it carries no search, bell, theme or locale. Selecting a room or a page from the menu closes the drawer. In edit mode, selecting a workspace room leaves the drawer open.
- The database, API and contract do not change.

`design.md` shows the shell's columns, the menu groups and where the search dialog sits with a Mermaid diagram.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `panel-directory-shell`: The top bar is removed. Search becomes an empty dialog opened by an icon. The icon menus in the bottom strip merge into a single grouped account menu that shows an avatar and a name. On a narrow screen the directory opens from a single button in the content frame.
- `panel-shell`: A signed-in user sees the theme and locale inside the account menu. The shell has no top bar. Navigation below 1024 pixels opens from the left edge of the content frame. The theme and locale on the sign-in screens do not change.
- `notification-inbox`: The bell leaves the place between the theme and the account menu and settles in the directory toolbar. The list, tab, badge and marking rules do not change.

## Impact

- The `apps/panel` shell: `AppLayout`, `AppTopbar`, `AppDirectory`, `DirectorySearch`, `DirectoryFooter`, `UserMenu`, `NotificationBell`, `en.ts`, `tr.ts`.
- The sign-in and join layouts (`AuthLayout`, `JoinLayout`) keep printing the theme and locale buttons themselves.
- There is no new API, dependency or persistent data. The profile page, sign-out and notification endpoints stay the same.
