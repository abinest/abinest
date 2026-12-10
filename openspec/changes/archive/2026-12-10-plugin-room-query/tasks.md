# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/plugin-room-query` from the latest `origin/main` and verify `git status` shows the new branch with a clean tree

## 2. Panel SDK types

- [x] 2.1 In `packages/plugin-sdk-panel/src/types.ts`, add `PanelRoomQuery` (`Readonly<Record<string, string>>`), `PanelRoomOpenOptions` (`{ query?: PanelRoomQuery; replace?: boolean }`) and `PanelPluginNavigation` (`openRoom(roomId: string, options?: PanelRoomOpenOptions): void`), add `query: PanelRoomQuery` to `PanelRoomRendererProps` and `navigation: PanelPluginNavigation` to `PanelPluginRuntimeCtx` only. Document the key grammar, the limits, that the query replaces the whole URL query, and that a value is untrusted input the plugin backend must authorize. Verify the SDK typecheck passes
- [x] 2.2 Export the three types from `packages/plugin-sdk-panel/src/index.ts` and add `packages/plugin-sdk-panel/test/navigation.type.test.ts` covering: a renderer declaring `query` and one declaring only `roomId` both type-check, a non-string query value is rejected, the setup context has no `navigation`, and `PanelComposerActivation` has `navigation`. Verify `pnpm exec turbo run test --filter=@abinest/plugin-sdk-panel` passes

## 3. Room query rules

- [x] 3.1 Add `apps/panel/src/lib/room-query.ts` with the key grammar, the 256-character and 8-key limits, `parseRoomQuery` (vue-router `LocationQuery` in, frozen `PanelRoomQuery` out: drops invalid keys, long values and keys without a value, takes the first string of an array, keeps the first 8 in order) and `assertRoomQuery` (throws on the first violation). Add `apps/panel/test/lib/room-query.spec.ts` for every scenario of "Room query keys and values are filtered" and "openRoom rejects invalid input", and verify the panel test task passes

## 4. Room view

- [x] 4.1 In `RoomView.vue`, compute the parsed query from `route.query` for `PLUGIN` rooms only, keeping the previous object when keys and values are unchanged, and pass it to `PluginRoomBody`. Add `query` to `PluginRoomBody`'s props and to the renderer's `componentProps`, leaving the `roomId` key on `PluginBoundary` as is. Verify the panel typecheck passes
- [x] 4.2 Extend `apps/panel/test/components/plugin-room-body.test.ts`: the renderer receives `query`, a query change updates the same instance without starting it again, a room switch starts it again, and the unavailable placeholder gets no query. Verify the panel test task passes

## 5. Plugin navigation

- [x] 5.1 Add `apps/panel/src/lib/panel-plugin-navigation.ts` exporting `createPluginNavigation(navigate)`, which validates `roomId` (non-empty string) and the query with `assertRoomQuery`, then calls `navigate({ name: "rooms", params: { roomId }, query }, replace)` with an empty query when none is given. Add `apps/panel/test/lib/panel-plugin-navigation.spec.ts` for push by default, `replace: true`, whole-query replacement, and that invalid input throws without calling `navigate`. Verify the tests pass
- [x] 5.2 Add `openRoom` to `PanelPluginLoaderDeps` and put `navigation: { openRoom }` into every committed runtime context in `apps/panel/src/lib/panel-plugin-loader.ts`. Extend `apps/panel/test/lib/panel-plugin-loader.spec.ts` to check each plugin's runtime context calls the injected `openRoom`. Verify the panel test task passes
- [x] 5.3 Wire `openRoom` in `apps/panel/src/plugins/panel-plugins/host.ts` with a `navigate` that calls `router.push` or `router.replace` and voids the promise. Verify the panel typecheck and build pass

## 6. Docs and changeset

- [x] 6.1 In `abinest/docs`, document the room renderer `query` prop (key grammar, value and key limits, filtering, in-place updates) and `navigation.openRoom` (any room, push vs `replace`, whole-query replacement, throws on invalid input) on the panel plugin rooms page, creating `plugins/panel/rooms.md` and its sidebar link if the page does not exist yet. Add `navigation` to the context table in `plugins/panel/composer-actions.md`, show an embed card opening a plugin room in `plugins/panel/embeds.md`, and state that a query value is untrusted input and that a value containing `://` does not survive sign-in. Verify the docs site builds
- [x] 6.2 Add a changeset in `.changeset/` for `@abinest/plugin-sdk-panel` (minor) and `@abinest/panel` describing the `query` prop and `navigation.openRoom`, and verify `pnpm changeset status` lists them

## 7. Verification

- [x] 7.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/plugin-sdk-panel --filter=@abinest/panel` and verify every task passes

## 8. Pull request

- [x] 8.1 Commit the remaining work, push the branch, and open a pull request against `main`
