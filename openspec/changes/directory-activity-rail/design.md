# Design

## Context

The left column is one component, `AppDirectory.vue`. It has a masthead (`AppName`, the archive toggle and `MentionInbox`), then `DirectorySearch`, then `DirectoryTree` in a scrolling area, `DirectoryCallBanner`, and `DirectoryFooter`. The footer holds `UserMenu` and `NotificationBell`. `AppLayout.vue` renders the column in an `NLayoutSider` on wide screens and in an `NDrawer` below 1024px. Both use the width from `useDirectorySidebarWidth`, which is stored in localStorage and changed by a pointer-delta resize handle.

`MentionInbox` and `NotificationBell` are each an `NPopover`. Each one owns its TanStack queries: a list query plus an unread query that drives its badge, with a 60 s `refetchInterval` on the unread queries. They refresh when the popover opens. `NotificationBell` picks its tab once per opening, inside a `watch(open)`. The archive state (`showArchived`) lives in `AppDirectory`. Expansion and edit mode live as local refs in `DirectoryTree`.

See proposal.md for the motivation and the delta specs for the required behaviour.

## Goals / Non-Goals

**Goals:**
- Turn the two popovers into side bar views and reuse their list, row and mark-read logic, not rewrite it.
- Keep the unread badges live while their view is hidden.
- Keep the directory tree's state while another view is active.

**Non-Goals:**
- A registry or extension point for views. Three built-in views are hard-coded.
- Collapsing the side bar, keyboard shortcuts for views, and a "mark all read" action.
- Changing the directory tree, the account menu or the search dialog themselves.

## Decisions

### Layout

```
 +--------+------------------------------+
 | rail   | side bar (resizable)         |
 | 44px   |                              |
 |        | masthead: AppName, search    |   <- shared
 | [D]    |------------------------------|
 | [@ 3]  | view header: title  actions  |   <- per view, pinned
 | [B 2]  |------------------------------|
 |        | view body (scrolls)          |   <- per view
 |        |                              |
 |        |------------------------------|
 |        | DirectoryCallBanner          |   <- shared
 |        | footer: UserMenu             |   <- shared
 +--------+------------------------------+
```

The rail sits inside `AppDirectory` as a sibling of the side bar column, so the drawer and the wide sider get the same tree for free. `NLayoutSider` and `NDrawer` widths become `RAIL_WIDTH + sidebarWidth`. The resize handle works on pointer deltas, so the stored width keeps meaning "side bar width" and existing stored values stay valid. The rail width is a CSS variable beside `--dir-row-height`, with a wider value under `pointer: coarse`, the same way the row height works today.

### Component structure

```mermaid
flowchart TD
  AppLayout --> AppDirectory
  AppDirectory --> ActivityRail
  AppDirectory --> Masthead["masthead: AppName + DirectorySearch"]
  AppDirectory --> DirectoryView
  AppDirectory --> MentionsView
  AppDirectory --> NotificationsView
  AppDirectory --> DirectoryCallBanner
  AppDirectory --> DirectoryFooter["DirectoryFooter: UserMenu only"]

  useSidebarView["useSidebarView (localStorage)"] --> AppDirectory
  useSidebarView --> ActivityRail

  useMentionUnread["useMentionUnread: unread query + badge"] --> ActivityRail
  useMentionUnread --> MentionsView
  useNotificationUnread["useNotificationUnread: unread query + badge"] --> ActivityRail
  useNotificationUnread --> NotificationsView

  DirectoryView --> DirectoryTree
  MentionsView -->|"row click: markRead + router.push, emit navigate"| Router
  ActivityRail -->|"select(view)"| useSidebarView
```

- **`useSidebarView`**: holds `"directory" | "mentions" | "notifications"` in `useLocalStorage("abinest.sidebarView")`. On read it falls back to `"directory"` when the stored value is not one of the three. It is module-scoped, like `useShellSearch`, so the drawer instance and the wide instance agree.
- **`ActivityRail.vue`**: a `role="tablist"` with `aria-orientation="vertical"` and three `role="tab"` buttons using a roving `tabindex`. Up and Down move focus and wrap. Enter and Space select, because native buttons already fire click on them. It renders both badges with one shared count style. The DESIGN.md exception for the directory column allows plain buttons here. Tooltips use `title`, as `DirectoryAction` does.
- **Views**: `DirectoryView` (header with title and archive toggle, body with `DirectoryTree`). `MentionsView` is `MentionInbox` without the popover shell. `NotificationsView` is `NotificationBell` without the popover shell. Each view is `role="tabpanel"`, labelled by its tab.

### Which views stay mounted

| View | Rendering | Why |
|---|---|---|
| Directory | `v-show` | Expansion, edit mode and the archive toggle live in component refs. Keeping it mounted preserves them and avoids a directory reload without moving that state into a store. |
| Mentions, Notifications | `v-if` | Mounting is "switching to the view". The list query refetches on mount and the Notifications tab choice runs once per mount. That is the spec's "on each switch" rule without a watcher on the active view. |

Alternative considered: `KeepAlive` for all three. It would keep the list views alive too, and then every switch would need an explicit `onActivated` refetch and tab choice. Mixing `v-show` and `v-if` matches what each view needs with less machinery.

Alternative considered: lifting `expanded`, `editingProjectId` and `showArchived` into a Pinia store. It is cleaner in the abstract, but `DirectoryTree` is 895 lines with tightly coupled local state. That refactor is not needed to meet the spec.

### Badge queries outlive their views

The unread queries move out of the view components into `useMentionUnread` and `useNotificationUnread`. Each returns the infinite query and the `badge` string (`null`, `"N"` or `"10+"`) using the current computation. The query keys stay the same: `queryKeys.notifications.mentions.unread` and `queryKeys.notifications.bell.unread`. `ActivityRail` is always mounted and keeps the observers and their 60 s interval alive. The views call the same composable and TanStack shares the cache. The Notifications Unread tab reads the same query, so the badge and the tab cannot disagree.

The mention list query keeps `refetchInterval: 60_000`. It only runs while `MentionsView` is mounted, which meets "the open mention list catches up within 60 s". The read-tab query stays inside `NotificationsView`.

### Tab choice in NotificationsView

`NotificationBell` used `open`, `choosing` and `choiceSettled` with a `watch(open)`. In the view, the component starts with `choosing = true`. On mount it refetches the unread query and chooses once when that settles, using the same rule. It never chooses again for the life of the mount. Marking the last unread notification read therefore keeps the Unread tab.

### Mention row activation and selection

`onRowActivate` drops `open.value = false` and keeps `emit("navigate")`, which closes the drawer on narrow screens. When the mark fails, `navError` is still set through `useNotificationNavError`, which the destination screen already shows. Selection is a computed comparison: `route.name === "room-message"` and `route.params.roomId` and `route.params.messageId` equal the row's `data`. The row gets a selected class plus `aria-current="true"`.

### What moves out of the masthead and footer

- The masthead drops the archive toggle and `MentionInbox`. It keeps `AppName` and `DirectorySearch` (the full-width search trigger).
- `DirectoryFooter` drops `NotificationBell` and the trailing slot. `UserMenu` fills the footer.
- `NotificationBell.vue` and `MentionInbox.vue` are replaced by the two view components, not kept beside them.

### Locale keys

New keys for the view titles and rail labels (`sidebar.views.directory`, `sidebar.views.mentions`, `sidebar.views.notifications`, `sidebar.rail`) go in both `en.ts` and `tr.ts`. Existing `mentions.*` and `notifications.*` keys keep working. Keys used only by popover triggers (`mentions.open`, `notifications.open`) are removed when nothing else uses them.

## Risks / Trade-offs

- [Hidden directory stays mounted, so its realtime refetch work continues] -> It already does this today, since the tree is always mounted. No new cost.
- [Rail plus side bar is wider at minimum width (200 + 44 px)] -> On narrow screens the drawer uses the same sum. Drawers above 244 px still fit phones at 320 px+ because `NDrawer` caps at the viewport. Check this manually.
- [Remembered view is per device, so a user who switches devices sees Directory first] -> This was accepted during exploration. A server-side preference is out of scope.
- [Two unread observers per type now run even when the badge's view is hidden] -> This is the same number of observers as today, where both popover triggers were always mounted.
- [Users who expect the bell in the footer] -> The rail badge keeps the unread count visible. The changeset and the PR note the move.

## Migration Plan

Panel-only change with no data, API or config migration. Rollback is a revert. A stale `abinest.sidebarView` value from a reverted build is ignored by older code.

## Manual verification

- Wide and narrow (drawer) layouts show the rail beside the side bar. Resize still works and double-click reset still works.
- Rail badges match the old popover badges, including `10+`, in light and dark themes.
- Keyboard: Tab reaches the active rail item, the arrows move focus, Enter switches the view, and focus rings are visible.
- In the Mentions view, opening several mentions one after another keeps the list in place and moves the selected row.
- Switching from Directory to another view and back keeps expanded branches, the archive toggle and edit mode.
