# Design

## Context

The signed-in shell is in `AppLayout`. On a wide screen `NLayoutSider` prints `AppDirectory`; below 1024 pixels the same column is inside an `NDrawer`. `AppDirectory` prints the application name, the toolbar with the archive button, the scrolling `DirectoryTree` and `DirectoryFooter`. `DirectoryFooter` holds two icon menus and a round `UserMenu`. `AppTopbar` prints, as an `NLayoutHeader`, the search box (`DirectorySearch`), `LocaleSwitcher`, `ThemeToggle` and `NotificationBell`. On a narrow screen the directory button is in this bar too. `DirectorySearch` holds a local text and sends no request. The avatar address is built with `authApi.avatarUrl`; the profile page uses it at the `sm` size. The initials are in `PersonAvatar`. The motivation is in `proposal.md`. The behavior is in the delta files under `specs/`.

## Goals / Non-Goals

**Goals:**

- Remove the top bar and start the content from the top of the frame.
- Keep the search dialog and the shortcut alive even while the directory drawer is closed.
- Leave the theme and locale controls inside the account menu, with their existing components.
- Leave the notification list's data flow in place and change only the trigger's position.

**Non-Goals:**

- Directory, room, user or message search. The dialog prints no results.
- Moving the mention box into the toolbar.
- A settings page.
- Moving the theme and locale in the sign-in and join layouts.
- Replacing the initials avatars in room messages with photos.
- API, contract or database.

## Decisions

### The shell stays two columns, the top bar is removed

`AppLayout` does not print `AppTopbar`. `AppTopbar.vue` goes out of use. The main column is a `height: 100%` flex column. `NLayoutContent` takes the remaining height. On a wide screen the only child of this column is the content. Below 1024 pixels, a single `NButton` sits above the content: `MenuIcon`, with the accessible name `nav.directory`. This row is not an `NLayoutHeader` and carries no other control. Room selection and navigating from the account menu close the drawer through today's `navigate` event.

```mermaid
flowchart TD
  layout[AppLayout]
  layout --> sider[Directory column]
  layout --> frame[Content frame]
  layout --> search[useShellSearch]
  sider --> toolbar[Toolbar]
  sider --> tree[DirectoryTree]
  sider --> footer[DirectoryFooter]
  toolbar --> archive[Archive]
  toolbar --> searchIcon[Search icon]
  footer --> bell[NotificationBell]
  searchIcon --> search
  search --> dialog[Search dialog]
  keys[Cmd or Ctrl K] --> search
  footer --> menu[UserMenu]
  menu --> account[Account: Profile]
  menu --> work[Work: Projects]
  menu --> admin[Admin: Users]
  menu --> prefs[Preferences: theme and locale]
  menu --> signOut[Sign out]
  frame --> opener[Directory button below 1024]
  opener --> drawer[Left drawer]
  frame --> route[RouterView]
```

Alternative: leaving a thin bar on a narrow screen. Skipped. The spec wants a single control in the content frame.

### Search state lives in the shell

`useShellSearch` holds a single module-level `open` ref. The dialog and the `keydown` listener are in `AppLayout`; the icon is in the `AppDirectory` toolbar and opens the same composable. So `Cmd/Ctrl+K` works even when the `NDrawer` content is unmounted. The listener is in the capture phase and calls `preventDefault` when it handles the shortcut; it releases the browser's address-bar binding when the shell has focus. If the target is `input`, `textarea` or `contenteditable` and the dialog is closed, the event is not handled. The dialog is an `NModal`, has no title, contains a single `NInput`, and gives focus to the field when it opens. Closing: Escape, the mask, clicking the icon again, the shortcut. The text stays a local `ref`. The `DirectorySearch` box becomes this icon and dialog.

Alternative: putting the dialog inside the toolbar. Skipped. The component may not be mounted while the drawer is closed.

### The account menu becomes a single `NDropdown`

`DirectoryFooter` prints `UserMenu` and, on its right, `NotificationBell`. The pages and admin dropdowns are removed. The trigger is a `block` `NButton`, not a circle: an avatar, and the name shown with `NEllipsis`. If `avatarUpdatedAt` is set, the `NAvatar` `:src` becomes `authApi.avatarUrl("thumb", avatarUpdatedAt)`. If empty, `PersonAvatar` prints the initials. On error the initials are shown too. The menu is `placement="top-start"`. The options are in the order Account, Work, Admin, Preferences with `type: "group"`. The Admin group enters the children when `user.role === "ADMIN"`. Sign-out is a separate row after the groups with `type: "divider"`. The email and role stay at the top as today's `type: "render"` rows.

The navigation keys `router.push` to the `profile`, `projects`, `time`, `users` routes and emit `navigate`. The selected route prints a check icon on the relevant row. The route set is the same as today's footer: projects `projects`, `project-create`, `project-detail`, `project-members`; time `time`; users `users`, `user-detail`; profile `profile`.

Preferences is not a group child but a `type: "render"` block at the root of the menu. Naive does not draw a `render` node in group children. The block prints `ThemeToggle` and `LocaleSwitcher`. The inner click does not reach the dropdown selection with `@click.stop`; `@select` ignores these keys. The menu stays open, the route does not change. `AuthLayout` and `JoinLayout` keep printing these two components themselves.

Alternative: putting the theme and locale in the toolbar as icons. Skipped. With the top bar gone, the spec places the preferences in the account menu.

### The bell lands to the right of the account trigger

`NotificationBell` sits in `DirectoryFooter`, to the right of the `UserMenu` trigger. The query, tabs, badge and eye button stay the same. The `NPopover` `placement` becomes `top-end`; the list opens upward, into the column. `AppTopbar` does not print this component.

## Risks / Trade-offs

- [On a narrow screen the badge is not visible until the drawer opens] → The bell is in the directory footer. While the drawer is closed, the unread count is not moved to the content frame.
- [`Cmd/Ctrl+K` can go to the browser address bar] → `preventDefault` in the capture listener. In an editable field and with the dialog closed, the event is left to the browser.
- [The dropdown can close on the rendered theme row] → `@click.stop` on the inner controls; `@select` handles only navigation and sign-out.
- [An `sm` avatar lands too large in a small trigger] → The trigger asks for `thumb`. The profile page keeps using `sm`.

## Migration Plan

A panel build is enough. The server, cookie and database stay the same. Rolling back means returning the panel release to the previous shell. User data is not moved.
