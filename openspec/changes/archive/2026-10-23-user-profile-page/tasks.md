# Tasks

## 1. Contracts and schema

- [x] 1.1 Add `AVATAR_NOT_FOUND` to `@abinest/contracts` error codes (default 404) and extend `publicUserSchema` with nullable `avatarUpdatedAt`. Verify with `pnpm --filter @abinest/contracts typecheck`.
- [x] 1.2 Add shared Zod schemas for profile name update (`name` string 1–120 or null), change-password (`currentPassword`, `newPassword` 8–128, `refreshToken`), and avatar size (`thumb` | `sm`). Export from contracts index. Verify with `pnpm --filter @abinest/contracts build`.
- [x] 1.3 Add nullable `User.avatarUpdatedAt` DateTime in `schema.prisma` (no File FK). Create migration only via `pnpm --filter @abinest/api db:create-migration -- --name user_avatar_updated_at`, then `pnpm --filter @abinest/api db:generate`. Verify `prisma validate` and that the generated SQL matches the delta spec (no hand-edited SQL).

## 2. Auth API — name and password

- [x] 2.1 Implement signed-in profile name update (PATCH `/auth/me`) returning public user including `avatarUpdatedAt`; reject missing `name` with `VALIDATION_FAILED`. Cover success, clear-to-null, and 401 in `auth.service.spec.ts` (or dedicated profile spec). Verify with `pnpm --filter @abinest/api test -- auth`.
- [x] 2.2 Implement `POST /auth/change-password`: verify current password, hash new, revoke other refresh families, keep provided family, `204`. Wrong password → `AUTH_INVALID_CREDENTIALS`; bad refresh → `AUTH_INVALID_REFRESH_TOKEN`. Verify with unit tests covering those cases.

## 3. Auth API — avatar

- [x] 3.1 Implement avatar upload (`POST /auth/me/avatar`): validate image mime + max 5242880; `ImageProcessService.process` with `thumb`+`sm`; put both storage keys; set `avatarUpdatedAt`; no `File` row; cleanup on partial failure. Gate routes when storage disabled. Verify upload/replace/type/process-failure tests.
- [x] 3.2 Implement `GET /auth/me/avatar?size=` and `DELETE /auth/me/avatar` (self-only; `AVATAR_NOT_FOUND`; `204` on delete clears stamp and objects). Verify read/delete/missing tests. Do not add other-user avatar routes.
- [x] 3.3 Ensure `GET /auth/me` and mutation responses include `avatarUpdatedAt`. Verify with existing or new me tests.

## 4. Bruno and wiring

- [x] 4.1 Wire DTOs, controller routes, and module imports (`ImageProcessModule` / storage as needed). Verify Nest boots with routes registered when storage enabled.
- [x] 4.2 Add Bruno requests under `bruno/auth/` (or `bruno/profile/`) for me update, change-password, avatar upload/get/delete. Verify files exist and use `{{baseUrl}}` + bearer vars.

## 5. Panel profile page

- [x] 5.1 Add `/profile` route + `ProfileView` with read-only email, name form, avatar upload/remove with session-cookie image URL preview (`NAvatar` `:src`), password form. Verify Zod client validation matches contracts (blank name → null; short new password blocked).
- [x] 5.2 Extend `UserMenu` with profile navigation; add en/tr i18n for page strings and `AVATAR_NOT_FOUND`. Verify account menu opens profile and rooms still use initials-only `PersonAvatar`.
- [x] 5.3 Apply panel-feedback: busy submit controls, in-flow write errors, success toasts for name/avatar/password. Verify manually or with component behavior against feedback rules.

## 6. Verification

- [x] 6.1 Run `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/api test`, and `pnpm --filter @abinest/panel typecheck`; fix failures until all pass.
