# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/panel-plugin-current-user` from the latest `origin/main` and verify `git status` shows the new branch with a clean tree

## 2. Panel SDK types

- [x] 2.1 In `packages/plugin-sdk-panel/src/types.ts`, add `PanelAvatarSize` (`"thumb" | "sm"`) and `PanelUser` (`{ id, email, name: string | null, avatarUpdatedAt: string | null, role: "USER" | "ADMIN" }`), and add `me(): PanelUser | null` and `avatarUrl(user: { id: string; avatarUpdatedAt: string | null }, size: PanelAvatarSize): string | null` to `PanelPluginRuntimeCtx` only. Note on `role` that it is for display and that routes authorize with `auth.user`. Verify the SDK typecheck passes
- [x] 2.2 Export `PanelUser` and `PanelAvatarSize` from `packages/plugin-sdk-panel/src/index.ts` and verify they resolve from the package entry in a type test
- [x] 2.3 Add `packages/plugin-sdk-panel/test/current-user.type.test.ts` covering: `me()` must be null-checked before reading `id`, the setup context has no `me` or `avatarUrl`, `PanelComposerActivation` has `me`, `avatarUrl` accepts a server-shaped user `{ id, email, name, avatarUpdatedAt, bot }` and rejects an unknown size. Verify `pnpm exec turbo run test --filter=@abinest/plugin-sdk-panel` passes

## 3. Panel loader

- [ ] 3.1 Add `currentUser(): PanelUser | null` and `avatarUrl(user, size)` to `PanelPluginLoaderDeps` in `apps/panel/src/lib/panel-plugin-loader.ts` and put both into every committed runtime context. Verify the panel typecheck passes
- [ ] 3.2 Extend the "plugin runtime context" tests in `apps/panel/test/lib/panel-plugin-loader.spec.ts`: every plugin's `me()` reflects the current source after it changes (user switch and `null`), a computed over `me()` recomputes when the source changes, and `avatarUrl` reaches the injected builder. Verify the panel test task passes

## 4. Host wiring

- [ ] 4.1 Add a mapper from `PublicUser | null` to `PanelUser | null` in `apps/panel/src/lib/` that returns a new object per call, normalizes `name` to `string | null` and `avatarUpdatedAt` (string or `Date`) to an ISO string or `null`, and copies no other field. Unit-test it for a regular user, an admin, a `Date` avatar timestamp, a missing name, self-only fields left out and `null`; verify the tests pass
- [ ] 4.2 Add a plugin `avatarUrl` that returns `null` for a `null` `avatarUpdatedAt` and otherwise delegates to `usersApi.avatarUrl`. Unit-test both branches and that a changed `avatarUpdatedAt` changes the URL; verify the tests pass
- [ ] 4.3 Wire `currentUser` (reading `useAuthStore().user` on every call) and `avatarUrl` into `loadPanelPluginsOnce` in `apps/panel/src/plugins/panel-plugins/host.ts`. Verify the panel typecheck and build pass

## 5. Docs and changeset

- [ ] 5.1 In `abinest/docs`, add a `plugins/panel/current-user.md` page covering `me()`, its fields, the `null` case after a `401`, reactivity, that changing a returned object has no effect, `avatarUrl` for the signed-in and server-resolved users, and that `role` only decides what to show. Link it from the docs sidebar, and add `me` and `avatarUrl` to the context table in `plugins/panel/composer-actions.md`. Verify the docs site builds
- [ ] 5.2 Add a changeset in `.changeset/` for `@abinest/plugin-sdk-panel` (minor) and `@abinest/panel` describing the new `me()` and `avatarUrl` and verify `pnpm changeset status` lists them

## 6. Verification

- [ ] 6.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/plugin-sdk-panel --filter=@abinest/panel` and verify every task passes

## 7. Pull request

- [ ] 7.1 Commit the remaining work, push the branch, and open a pull request against `main`
