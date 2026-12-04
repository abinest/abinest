# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/paginate-call-tiles` from the latest `origin/main`, carrying the uncommitted call view work with it; verify with `git branch --show-current` and that `git status` still lists the changed call view files

## 1. Order and layout

- [x] 1.1 Add `apps/panel/src/lib/call-tile-layout.ts` (D1, D2): columns, rows, page size and ringing summary for grid and strip. Test 4 by 4, a 2 by 4 phone stage, a short stage, a count that fits one page, the strip widths, and a count that needs the pager row only after the row takes its height; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 1.2 Add `apps/panel/src/lib/call-tile-order.ts` (D1): self, camera, joined, ringing order, camera changes, and speaker promotion. Test the call-view ordering and promotion scenarios, including a first page where nobody qualifies and a speaker stopping; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 2. Receiving cameras

- [x] 2.1 Add `setVisibleCameras` to `lib/call-media.ts` and `stores/call.store.ts` (D4). Test that a hidden publication is disabled, a later subscription follows the set, a set reported before the session attaches is applied, and `signals.cameras` is unchanged; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 3. Call view

- [x] 3.1 Page the grid in `CallView.vue` with the pager controls, replacing the `data-count` rows table (D3, D5), with `en` and `tr` names for previous and next, and the avatar size prop on `CallTile.vue`. Test twenty participants, page controls, clamping when the last page empties, order and promotion in the view, and no controls when everyone fits; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 3.2 Add the ringing summary with a pluralised `en` and `tr` message. Test a group of fifty, a group of four, and the count disappearing; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 3.3 Make the strip under a shared screen one paged row, returning to the first page on a layout switch. Test the two new call-screen-share scenarios; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 3.4 Report the shown page's user ids to the store, and an empty set when the view is left. Test paging, leaving the view and returning; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 4. Notes and docs

- [x] 4.1 Update the Call Screen entry in `apps/panel/.impeccable/design-full.md` and the stage description in `apps/panel/.impeccable/surfaces/src-views-calls-callview-vue.md`; verify both describe paging, the strip and the ringing count
- [x] 4.2 Add `.changeset/paginate-call-tiles.md` (`@abinest/panel` minor), and correct the line in `.changeset/call-camera.md` that says the small tiles keep the avatars; verify with `pnpm exec changeset status`
- [ ] 4.3 In `abinest/docs`, update `self-hosting/features/calls.md`: paged tiles, and a viewer downloads only the cameras on screen. When the page is not available in the session, list the edits in the PR description; verify the page or the PR description names them

## 5. Verification

- [x] 5.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/panel` and confirm it passes

## 6. Pull request

- [ ] 6.1 Commit the remaining work, push the branch, and open a pull request against `main`
