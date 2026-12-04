# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/directory-activity-rail` from the latest `origin/main` and verify `git branch --show-current` prints it

## 2. View state and activity rail

- [x] 2.1 Add `useSidebarView` in `apps/panel/src/composables/` (module-scoped, `useLocalStorage("abinest.sidebarView")`, falls back to `directory` for a missing or unknown value). Verify with a unit test in `apps/panel/test/components/` covering the default, a restored value and an unknown stored value.
- [x] 2.2 Extract `useMentionUnread` and `useNotificationUnread` from `MentionInbox.vue` and `NotificationBell.vue`. Each returns the unread infinite query (same query keys, 60 s `refetchInterval`, 404 treated as empty) and the `badge` string. Verify with unit tests for `null`, `"3"`, `"10+"` and a 404 response.
- [x] 2.3 Add `ActivityRail.vue` under `components/layout/directory/`: a vertical `tablist` with Directory, Mentions and Notifications, `aria-selected`, roving `tabindex`, wrapping Up and Down focus, Enter and Space to select, `title` tooltips, and both badges in one count style. Add `sidebar.*` labels to `en.ts` and `tr.ts`. Verify with a component test: clicking selects without a route change, re-clicking the active item keeps it, arrows move focus without selecting and wrap, and badges render from the unread composables.

## 3. Shell restructure and Directory view

- [ ] 3.1 Add `DirectoryView.vue` with a pinned header (localized title, archive toggle at the trailing side, `aria-pressed`) and a scrolling body wrapping `DirectoryTree`. Move `showArchived` from `AppDirectory` into it. Verify with a component test that the archive toggle reveals archived rooms and that the header renders the title.
- [ ] 3.2 Restructure `AppDirectory.vue` as rail plus side bar: the masthead keeps only `AppName` and `DirectorySearch`, the active view sits between the masthead and `DirectoryCallBanner`, `DirectoryView` uses `v-show`, the other views use `v-if`, and each view is a `tabpanel` labelled by its tab. Verify with a component test that the masthead has no archive, mention or notification control, and that switching to Mentions and back keeps an expanded workspace and the pressed archive toggle without a second directory request.
- [ ] 3.3 Remove `NotificationBell` from `DirectoryFooter.vue` so `UserMenu` fills the footer. Verify with a component test that the footer renders the account trigger and no notification control.
- [ ] 3.4 Add the rail width CSS variable (with a `pointer: coarse` value) and set the `NLayoutSider` and `NDrawer` widths in `AppLayout.vue` to the rail width plus the stored side bar width. Verify `useDirectorySidebarWidth` behaviour is unchanged with the existing tests and `pnpm --filter @abinest/panel typecheck`.

## 4. Mentions view

- [ ] 4.1 Replace `MentionInbox.vue` with `MentionsView.vue`: no popover, same mixed list, more control, eye, room label and error handling. Use `useMentionUnread`, refetch on mount, and keep the 60 s list interval. Remove trigger-only locale keys that nothing else uses. Verify with a component test that mounting requests `filter[type]=message.mentioned` without `filter[unread]`, that more appends a page, and that a 404 shows the empty state.
- [ ] 4.2 Change row activation so it no longer closes anything: mark read, push the permalink, emit `navigate`, and keep `navError` on a failed mark. Add the selected state (`aria-current="true"`) for the row matching the `room-message` route. Verify with a component test that two activations in a row push both permalinks while the view stays mounted, that the matching row is selected, and that a row without `messageId` does not navigate.

## 5. Notifications view

- [ ] 5.1 Replace `NotificationBell.vue` with `NotificationsView.vue`: no popover, Unread and Read tabs, eye, localized row text and more control. Use `useNotificationUnread` for the Unread tab and keep the read query local. Verify with a component test that both tabs request `filter[excludeType]=message.mentioned` and that rows do not navigate.
- [ ] 5.2 Move the tab choice to mount: refetch the unread list on mount and choose once when it settles (Unread if non-empty, otherwise Read). Never re-choose during the mount. Verify with component tests for unread present, only mentions unread, both empty, last unread marked read staying on Unread, and remounting choosing again.

## 6. Checks, docs and changeset

- [ ] 6.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/panel` and verify it passes.
- [ ] 6.2 Update `guide/concepts.md` in `abinest/docs` (the notifications paragraph that describes the bell and the separate mention control) to describe the Mentions and Notifications views on the sidebar rail. Open a pull request there and verify the docs build passes in that repo.
- [ ] 6.3 Add `.changeset/directory-activity-rail.md` with a `minor` bump for `@abinest/panel` that describes the rail, the Mentions and Notifications views and the bell leaving the footer. Verify `pnpm changeset status` lists it.

## 7. Pull request

- [ ] 7.1 Commit the remaining work, push the branch, and open a pull request against `main`
