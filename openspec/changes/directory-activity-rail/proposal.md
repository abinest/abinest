# Proposal

## Why

Mentions and notifications open in popovers that close as soon as the user acts on a row. To work through several mentions, the user has to reopen the popover after every permalink and cannot keep the list beside the room they are reading. The left column should work like the side bar of an IDE: one column with switchable views, so the user can move between the directory tree, mentions and notifications without losing their place in any of them.

## What Changes

- The left column gains a fixed-width activity rail on its leading edge with three views: Directory, Mentions and Notifications. The side bar next to it shows only the active view. Each rail item shows an icon with an accessible name and a tooltip. Mentions and Notifications show their unread page counts as badges on their rail items.
- The rail switches views only. The side bar never collapses, and activating the active rail item leaves it active.
- The side bar keeps a shared masthead (application name and search trigger), a shared call banner and a shared footer. Between them, each view has a header with its localized title and its own actions, and a scrolling body.
- The archive control moves from the masthead into the Directory view header. Its behaviour does not change.
- **BREAKING (UI)**: The mention popover is removed. Its list becomes the Mentions view. Activating a mention row opens the permalink and keeps the Mentions view open, with the row for the open permalink shown as selected.
- **BREAKING (UI)**: The notification bell is removed from the footer. Its Unread and Read tabs become the Notifications view. The tab is chosen each time the user switches to the view. The footer shows only the account trigger.
- The view the user last chose is remembered on that device and restored on the next visit. The first visit opens Directory.
- Below 1024px the drawer shows the same rail and side bar. Opening a route from any view closes the drawer, as it does today.
- No API, contract or database change. Persisted data is unaffected. The remembered view lives only in browser storage.

## Capabilities

### New Capabilities

None. The rail is part of the left column, which `panel-directory-shell` already owns.

### Modified Capabilities

- `panel-directory-shell`: The shell layout, narrow-viewport drawer, archive control placement and footer requirements change. New requirements cover the activity rail, view switching, the remembered view and the per-view header.
- `notification-inbox`: The bell and mention control requirements change from popovers to side bar views. This covers where they sit, the badges on rail items, the Unread or Read choice on each view switch, refresh on view switch, and mention rows that keep the view open and mark the selected row.

## Impact

- Panel only (`apps/panel`): `AppLayout.vue`, `AppDirectory.vue`, `DirectoryFooter.vue`, `MentionInbox.vue` and `NotificationBell.vue`, and new rail and view components under `components/layout/`. Also locale keys in `locales/en.ts` and `locales/tr.ts`, and panel component tests under `apps/panel/test/components/`.
- Sidebar width resizing keeps its stored value. The rail adds a fixed width beside it.
- No API, contract, plugin SDK or environment change.
- Docs: `abinest/docs` pages that describe the bell or the mention control as popovers need updating. The docs repo is not in this session, so the pull request description lists them.
- A changeset for `@abinest/panel` is required.
