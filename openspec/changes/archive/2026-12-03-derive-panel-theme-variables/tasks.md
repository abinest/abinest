# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/derive-panel-theme-variables` from the latest `origin/main` and verify `git branch --show-current` prints it

## 2. Theme tokens on `:root`

- [x] 2.1 In `apps/panel/src/stores/theme.store.ts`, add `themeTokens(mode)` (spread of `lightTheme.common` or `darkTheme.common` plus an empty frozen override object) and `toCssVariableName(key)`, expose `tokens` from the store, write every token except `name` to `:root` in the existing immediate mode watcher, and remove `PRIMARY_BY_MODE` and `--primary-color-text`. `App.vue` stays as is. Verify with 2.2.
- [x] 2.2 Extend `apps/panel/test/components/theme-store.test.ts`: in both modes `--primary-color`, `--divider-color`, `--text-color-1`, `--card-color` and `--base-color` equal Naive's `common` values, they change after `toggle()`, and `toCssVariableName` maps `textColor1`, `buttonColor2Hover`, `primaryColorSuppl` and `boxShadow2` to `--text-color-1`, `--button-color-2-hover`, `--primary-color-suppl` and `--box-shadow-2`. Verify `pnpm exec turbo run test --filter=@abinest/panel` passes.

## 4. Replace `--n-*` reads

- [x] 4.1 Directory and account menu: `directory/directory.css`, `DirectorySearch.vue`, `DirectoryTree.vue`, `DirectoryFooter.vue`, `DirectoryCallBanner.vue`, `user-menu/user-menu.css`, `UserMenu.vue`, `UserMenuPanel.vue`, `UserMenuThemeSwitch.vue`, `NotificationBell.vue`. Map them as in the design table, and make the unread badge `--primary-color-pressed` on `--base-color` with the dark override removed. Verify `grep -n "var(--n-" ` on these files prints nothing.
- [x] 4.2 Rooms and calls: `RoomHeader.vue`, `RoomView.vue`, `MessageStream.vue`, `ThreadCard.vue`, `RoomPendingState.vue`, `RoomRosterDrawer.vue`, `CallView.vue`. Use `--divider-color`, `--text-color-2`, `--text-color-3` and `--body-color` for the avatar stack rings. Verify `grep -n "var(--n-"` on these files prints nothing.
- [x] 4.3 Dialogs: `ShellSpotlightSearch.vue` (`--action-color`, `--text-color-3`, and delete the scoped `.shell-spotlight` rules that never matched), `AvatarCropDialog.vue`, `PersonProfileDialog.vue`. Verify `grep -rn "var(--n-" apps/panel/src` prints nothing.

## 5. Replace copied Naive colors and `useThemeVars`

- [x] 5.1 `PresenceDot.vue`: tones read `--success-color`, `--warning-color`, `--error-color` and `--text-color-3` layered over `--card-color` for offline. The ring reads `--card-color`, and the four dark rules are removed. Update `apps/panel/test/lib/presence-dot-styles.spec.ts`: drop the per-tone dark rule check, keep the selector check, and assert each tone's background reads a theme variable. Verify the spec passes.
- [x] 5.2 `MentionSuggestionList.vue` and `CommandSuggestionList.vue`: use `--border-color`, `--popover-color`, `--text-color-1` and `--box-shadow-2`, and remove the `isDark` read and `--dark` modifier classes. `MentionInbox.vue` badge: `--error-color` on `--base-color`. Verify the panel component tests still pass.
- [x] 5.3 Move `EntryShell.vue`, `CallTile.vue`, `CallBar.vue` and `IncomingCallDialog.vue` from `useThemeVars()` to `:root` variables (`--text-color-base`, `--body-color`, `--divider-color`, `--card-color`, `--box-shadow-2`, `--box-shadow-3`). Verify `grep -rn useThemeVars apps/panel/src` prints nothing and the call and entry component tests pass.

## 6. Move component stylesheets into components

- [x] 6.1 Move every rule of `apps/panel/src/components/layout/directory/directory.css` into the components as in the design.md "Component styles" table, then delete the file and its two imports. Verify `grep -rn "directory.css" apps/panel/src` prints nothing and `pnpm exec turbo run lint typecheck test build --filter=@abinest/panel` passes.
- [x] 6.2 Move every rule of `apps/panel/src/components/layout/user-menu/user-menu.css` the same way, drop its stale "teleported" comment, then delete the file and its import. Verify `grep -rn "user-menu.css" apps/panel/src` prints nothing and the same Turbo command passes.
- [x] 6.3 Replace the `--dir-*`, `--menu-*` and `--trigger-ink` color aliases with theme variables as in design.md "Local color aliases", keeping the size properties. Verify no alias is left, every `var()` name resolves and panel lint, typecheck, test and build pass.
- [x] 6.4 Replace the `currentColor` mixes with theme variables as in design.md "Inherited color mixes", keeping the `SystemMessageRow` call icon, and drop the `currentColor` fallback in `MessageQuoteBar.vue`. Verify `grep -rnE "color-mix\(.*currentColor|, currentColor\)" apps/panel/src` prints only `SystemMessageRow.vue` and panel lint, typecheck, test and build pass.

## 7. Guard test and design rules

- [x] 7.1 Add `apps/panel/test/lib/theme-variables.spec.ts` (node test) that scans `src/**/*.{vue,css}` for `var(--n-`, `--primary-color-text`, `useThemeVars` and any color value of `lightTheme.common` or `darkTheme.common`, normalized as in design.md, and for `var()` names that are neither a theme variable nor declared in those files. Verify it passes now and fails when a `var(--n-color)` line or an undeclared `var()` name is added temporarily.
- [x] 7.2 Update the Theme Authority rule, the Accent Bridge rule and the `--n-*` "Do" line in `apps/panel/DESIGN.md`, `apps/panel/.impeccable/design-full.md` and the rule entries in `apps/panel/.impeccable/design.json` as described in design.md, and drop the tinted sidebar sentence from `apps/panel/.impeccable/surfaces/src-components-layout-appdirectory-vue.md`. Correct the other statements there that this change makes wrong, as listed in design.md. Verify no rule text in those files recommends `--n-*` variables.

## 8. Verification and changeset

- [x] 8.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/panel` and verify all pass
- [x] 8.2 Add a `.changeset/` entry with `"@abinest/panel": patch` describing the user-visible effects: dark-mode surfaces, borders and badges follow the theme, room header and call dividers appear, muted labels, and a slightly darker unread badge in light mode. Verify `pnpm changeset status` lists it.

## 9. Pull request

- [x] 9.1 Commit the remaining work, push the branch, and open a pull request against `main`
