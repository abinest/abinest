# Proposal

## Why

Panel plugins cannot tell who is signed in. A plugin component that needs to mark the member's own items, show their name or avatar, or show admin-only controls has to call its own backend just to learn the user, and has no host-provided way to build an avatar URL for that user or for users its server resolved through `users.get`.

## What Changes

- The plugin runtime context (what components read through `usePluginContext()` and what composer actions receive in `onActivate`) gains `me()`, which returns the signed-in user as `{ id, email, name, avatarUpdatedAt, role }`, or `null` when the session has ended and the page has not yet moved to the login screen.
- `me()` reads the panel's session on every call, so it reflects profile changes and a different user signing in on the same tab, and it is reactive when read inside a Vue computed, watcher or template. Each call returns a new read-only object, so a plugin cannot change the host's session.
- The runtime context gains `avatarUrl(user, size)`, which returns the same-origin avatar URL for any `{ id, avatarUpdatedAt }` (the signed-in user or a server `PluginUser`), or `null` when the user has no avatar.
- `@abinest/plugin-sdk-panel` exports the `PanelUser` and `PanelAvatarSize` types.
- `role` only decides what a plugin shows. Plugin routes still authorize on the server through `auth.user`.
- Not in scope: reloading the page on logout, redirecting to the login screen as soon as a request returns `401`, and resetting a plugin's own module state when the user changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugin-panel-ui`: the plugin runtime context exposes the signed-in user and an avatar URL builder, and the SDK package exports their types.

## Impact

- `packages/plugin-sdk-panel`: new `PanelUser` and `PanelAvatarSize` types, `me` and `avatarUrl` on `PanelPluginRuntimeCtx`, type tests. Additive for plugin authors; the setup context does not change.
- `apps/panel`: the plugin loader takes a current-user source and an avatar URL builder; `host.ts` wires them to the auth store and the existing `/users/:userId/avatar` URL.
- No API, contract, database or manifest change.
- Docs (`abinest/docs`): the panel plugin pages must describe `me()` and `avatarUrl`, including the `null` case and that `role` is not an authorization check.
