---
"@abinest/panel": minor
"@abinest/plugin-sdk-panel": minor
---

Panel plugins can read who is signed in.

- `usePluginContext()` and the argument of a composer action's `onActivate` add `me()`, which returns `{ id, email, name, avatarUpdatedAt, role }`, or `null` once the session has ended. It is reactive inside a computed, watcher or template, and the context passed to `setup` does not have it.
- `avatarUrl(user, size)` returns the avatar URL, at size `thumb` or `sm`, of the signed-in user or any user with an `id` and `avatarUpdatedAt`, or `null` when they have no avatar.
- `@abinest/plugin-sdk-panel` exports the `PanelUser` and `PanelAvatarSize` types.
- `role` only decides what to show. Plugin routes still authorize with `auth.user`.
