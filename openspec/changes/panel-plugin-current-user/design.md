# Design

## Context

- The panel loader builds each plugin's runtime context once, after `setup` settles, and commits it to the slot registry (`apps/panel/src/lib/panel-plugin-loader.ts`). Its app dependencies (`i18n`, `createApi`, `createRealtime`) are injected from `apps/panel/src/plugins/panel-plugins/host.ts`, so the loader stays testable without app singletons.
- Composer activations are built by spreading the committed runtime context (`MessageComposer.vue`), so anything added to that context reaches `onActivate` unchanged.
- The session user lives in the Pinia auth store as `PublicUser`. That type also carries self-only fields (`passwordExpiresAt`, `availability`, `emailVerificationPending`), and its dates may be `Date` or string.
- Plugin entries load once per page. Signing out navigates to the login route without a reload, and a `401` only clears the store; the route guard moves to the login screen on the next navigation. Plugin components can therefore stay mounted while the store has no user.
- `/api/v1/users/:userId/avatar?size=&v=` serves any user's avatar to a signed-in member, and the panel already builds that URL in `usersApi.avatarUrl`.
- `@abinest/plugin-sdk-panel` depends only on its `vue` and `naive-ui` peers, not on `@abinest/contracts`.

## Goals / Non-Goals

**Goals:**
- One accessor that is correct after a user switch on the same tab and after the session ends, without plugins subscribing to anything.
- One avatar helper that works for the signed-in user and for server-resolved users alike.

**Non-Goals:**
- Passing the user to `setup`.
- Changing logout, `401` handling or the plugin load lifecycle.

## Decisions

```mermaid
flowchart LR
  store["auth store: user (PublicUser | null)"]
  host["host.ts: currentUser() / avatarUrl()"]
  loader["panel-plugin-loader: runtime ctx { ..., me, avatarUrl }"]
  registry["slot registry (committed ctx)"]
  comp["slot / embed / room components via usePluginContext()"]
  composer["MessageComposer: activation = { ...ctx, roomId, insert, signal }"]
  avatar["/api/v1/users/:id/avatar?size&v"]

  store -->|read on every call| host
  host -->|injected deps| loader
  loader --> registry
  registry --> comp
  registry --> composer
  comp -->|avatarUrl(user, size)| avatar
```

### `me` is a getter, not a `Ref`

`me()` reads `authStore.user` on every call and maps it. Because the read happens inside the call, Vue tracks it from any computed, watcher or render that calls `me()`, so the result is reactive without exposing a ref. A function also cannot be written to, and returning a fresh object per call keeps plugins from mutating the store.

Alternative: `Readonly<Ref<PanelUser | null>>`, like `locale`. It works, but a computed ref over the store returns the same cached object to every plugin, so one plugin's mutation would be visible to the others until the next recompute. The getter avoids that without freezing.

### A narrow host-defined `PanelUser`

The host maps `PublicUser` to `{ id, email, name, avatarUpdatedAt, role }`, normalizes `name` to `string | null` and `avatarUpdatedAt` to an ISO string or `null`. The fields match the server's `PluginUser` (with `role` instead of `bot`), so `me()?.id` compares directly with ids a plugin's server returns, and the name `role` matches `auth.user.role` in plugin route handlers.

The SDK declares `PanelUser` and `PanelAvatarSize` itself instead of importing them from `@abinest/contracts`, following how it already declares `PanelRoomKind`. The panel's mapper is typed against the SDK type, so a drift between `PublicUser` and `PanelUser` fails the panel typecheck.

Alternative: pass `PublicUser` through. That leaks self-only fields and couples the SDK to the contracts package.

### `null` means the session has ended

The loader receives `currentUser: () => PanelUser | null` and does not decide what `null` means beyond passing it on. No redirect is added: the existing guard keeps handling navigation, and the plugin's own `api` calls fail with `401` during the same window.

### Avatar URL through the per-user endpoint

`avatarUrl` delegates to the existing `usersApi.avatarUrl(id, size, avatarUpdatedAt)` and returns `null` when `avatarUpdatedAt` is `null`. It uses `/users/:id/avatar` even for the signed-in user, not `/auth/me/avatar`, so one function serves both cases and the same user gets the same URL wherever it is rendered.

### Loader dependencies

`PanelPluginLoaderDeps` gains `currentUser()` and `avatarUrl(user, size)`. The loader copies both into every committed runtime context unchanged, so each plugin calls the same host functions. `host.ts` resolves the auth store once inside `loadPanelPluginsOnce`, which is called from components with an active Pinia.

## Risks / Trade-offs

- [A plugin treats `role === "ADMIN"` as authorization] → The SDK type comment and the docs say that `role` only decides what to show and that plugin routes authorize with `auth.user`.
- [`role` is stale after an admin changes it mid-session] → The store updates only on the next `fetchMe` or sign-in. This is acceptable for a display-only field and is documented.
- [Plugin module state survives a user switch on the same tab] → This already happens and is out of scope. Plugins that cache per user can key the cache on `me()?.id` or watch it.

## Migration Plan

Additive. Existing plugins keep working without changes. A plugin built against the new SDK that calls `me()` on an older panel gets `undefined is not a function`. Plugins pin the SDK version they build against, so no runtime guard is added.

## Manual verification

- Sign in as a regular user, open a room with a plugin header action that renders `me()?.name` and `avatarUrl(me(), "thumb")`: the name and avatar show.
- Change the name or avatar in the profile: the plugin component updates without a reload.
- Sign out and sign in as an admin in the same tab: the component shows the admin and `role` `ADMIN`.
- Expire the session (delete the session cookie), trigger any request: the component renders its signed-out state and the header stays usable.
