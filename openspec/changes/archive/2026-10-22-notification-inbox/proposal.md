# Proposal

## Why

Joining writes an `in_app` notification row for the project admin. The list, single mark-read and mark-all-read endpoints exist; the shell does not show these rows. The admin can see a join only from the database.

## What Changes

- In the top bar of the signed-in shell, between the theme and the user menu, there is a bell. The bell opens a dropdown with Unread and Read tabs. There is no separate notifications page.
- On opening, if there are unread notifications, Unread is active. If there are none, Read is active. Both tabs stay in the header. Each tab shows at most 10 records, newest on top. `More notifications` loads only the next page of the open tab.
- The eye on the right of an Unread row marks that row read. A Read row has no eye. When the last unread one is also marked, the dropdown stays empty on the Unread tab; it does not switch to the Read tab.
- **BREAKING** `filter[unread]=false` returns only rows with `readAt` set. Today this value turns the filter off and returns everything. Without the parameter, the list keeps returning everything, and with `true` only the unread ones.
- The project name and the joining email are added to the `data` field of a `project.member_joined` record. If these two fields are filled, the panel builds the sentence in the active language. If the fields are missing, the stored `title` is shown. The stored English `title` and `body` are still written.
- Marking a notification read prints no short-lived success confirmation. The row leaving the Unread list is the confirmation. An error stays as a translated code in the dropdown flow.

## Capabilities

### New Capabilities

- `notification-inbox`: The session owner sees their own notifications in the bell, in unread and read tabs; marks a single row read with the eye; and the list separates these two sets with `filter[unread]`.

### Modified Capabilities

- `panel-feedback`: Success of marking a notification read prints no short-lived confirmation. The eye's busy state and the error text inside the dropdown stay.

## Impact

- `@abinest/contracts`: In `notificationListFilterSchema`, `unread: false` means only read. There is no new field.
- `apps/api`: the `listForUser` filter, `projectName` and `joinedUserEmail` in the `data` field of the join notification, a unit test of this behavior, `bruno/notifications/list.bru`. There is no new table or migration. `readAt` is the read state.
- `apps/panel`: the bell, two tabs, 10 per page, the eye, `en` / `tr` shell texts. A write error stays inside the dropdown. No success confirmation is printed for this write; `.cursor/rules/panel.mdc` states the same exception.
- `project-membership`, `weekly-time-entry`, `admin-users` and `runtime-seed` do not cover this behavior. `project-join-link` defines writing the row; the inbox was outside that change.
