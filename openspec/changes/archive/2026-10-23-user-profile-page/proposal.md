# Proposal

## Why

The user has no surface to manage their own `name`, avatar and password. An admin can change someone else's name; there is no self-serve profile and security. Files / image-process are ready; the avatar should be solved with profile-owned storage instead of tying these to the File ACL. Avatar display in the room is outside this change.

## What Changes

- A signed-in user can update their own `name` field; email and role stay read-only.
- Profile-owned avatar: upload, `thumb` + `sm` webp variants through `ImageProcessService`, storage keys `users/{userId}/avatar-*.webp`. No `File` row. Self-only avatar read/delete. The room / `PersonAvatar` does not show a real photo (initials stay).
- A nullable `avatarUpdatedAt` is added to the Prisma `User` model (null = no avatar; set = cache bust). The delta spec lists every schema field. There is no backfill.
- Password change: verify the current password + a new password; on success the other refresh token families are revoked and the current session stays.
- Panel: a `/profile` page (Profile: name + avatar; Security: password). Entry from the account menu. No email change.

## Capabilities

### New Capabilities

- `user-profile`: Self-serve name update, profile-owned avatar (upload/process/store/read/delete), password change, the panel profile page and the account menu entry.

### Modified Capabilities

- `panel-shell`: The account menu must be able to go to the profile route; the profile / password forms must be validated with the shared Zod schemas (the same rule as login/register/admin edit).

## Impact

- DB: `User.avatarUpdatedAt` (DateTime?, nullable); create-only migration; hard-reset (no backfill).
- `@abinest/contracts`: profile update / change-password / avatar size schemas; `avatarUpdatedAt` on `publicUser`; new error codes if needed.
- `apps/api`: auth/profile endpoints; storage + image-process integration; Bruno; unit tests. No avatar write/read while `STORAGE_ENABLED` is off.
- `apps/panel`: the `/profile` view, route, UserMenu link, i18n; avatar preview via a session-cookie image URL (`NAvatar` `:src`), not a blob fetch.
- The `files`, `image-process`, `admin-users` and room messages / `PersonAvatar` behavior requirements do not change (image-process is only called).
- `design.md` shows the upload/read/password flow with Mermaid; the schema truth is in the delta spec.
