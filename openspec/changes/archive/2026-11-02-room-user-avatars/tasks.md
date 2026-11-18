# Tasks

## 1. Contract and message author stamp

- [x] 1.1 `messageAuthorSchema` should gain a required nullable `avatarUpdatedAt` (ISO string or Date, null when none). No URL or storage key field should be added. `pnpm --filter @abinest/contracts typecheck` should pass.
- [x] 1.2 `messageAuthorSelect` and `toMessageAuthor` / `toMessage` should carry the stamp. Message list/get/create and realtime `message.created` should use the same mapper. Add the stamp to the `messages.service.spec` author fixture; verify the list scenarios with and without an avatar. `pnpm --filter @abinest/api test` should pass with the relevant specs.

## 2. Public avatar GET

- [x] 2.1 `AuthModule` should export `AuthService`. `UsersModule` should import it. The `@Roles("ADMIN")` on `UsersController` should not be removed.
- [x] 2.2 Add a non-admin controller for `GET /users/:userId/avatar`: `AvatarSizeQueryDto`, session cookie, the existing `getAvatar` byte/header behavior (`image/webp`, `Content-Length`, private immutable cache, ETag). An unknown user and an unstamped/missing object should be `404` `AVATAR_NOT_FOUND` (`USER_NOT_FOUND` must not leak). When storage is off, it should be unavailable in the same way as the existing `/auth/me/avatar`. Upload/delete should stay at `/auth/me/avatar`.
- [x] 2.3 Service spec: a non-admin reads another user's `thumb`, reads their own id `sm`, an unstamped and an unknown id `AVATAR_NOT_FOUND`, no read when storage is absent. Add a GET example under `bruno/users/`. `pnpm --filter @abinest/api test` should pass.

## 3. Panel room faces

- [x] 3.1 A URL helper `{API_BASE_URL}/users/{userId}/avatar?size=&v=` in the panel (no axios). `PersonAvatar` should use `thumb` `src` if there is a stamp + id, initials in `#fallback` and when there is no `src`; on an img error it should fall back to initials. The `UserMenu` initials fallback must not break. The message/thread `PersonAvatar` calls should pass the author as is.
- [x] 3.2 The outbox author stamp should be copied from the session `avatarUpdatedAt` value (enqueue and failed restore). No axios/blob avatar fetch should be added. The directory private room row and the room title should stay text. `pnpm --filter @abinest/panel typecheck` should pass.

## 4. Verification

- [x] 4.1 `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/panel typecheck` and the relevant lint/test scripts should pass. By hand: a stamped author has a photo on the lead row, an unstamped one has initials, an img 404 gives initials, the thread reply face, the empty column on a consecutive row, the outbox's own photo, the profile `/auth/me/avatar` preview must not break, the USER role still gets 403 on the `GET /users/:id` JSON, `GET /users/:id/avatar` 200.
