# Design

## Context

See proposal.md — Why. Today: `GET /auth/me` only; admin can PATCH other users' name/role; `User` has no avatar field; `ImageProcessService` and `StorageService` exist; file ACL is uploader-only (not used for avatars). Panel auth is Bearer in axios; account menu is sign-out only. Schema truth for `avatarUpdatedAt` lives in the `user-profile` delta spec.

## Goals / Non-Goals

**Goals:**

- Self-serve `PATCH` name, avatar upload/read/delete via auth-scoped routes, password change with other-session revoke.
- Profile page with two sections (identity + security), authenticated avatar preview.
- Keep files primitive untouched; call image-process only as a library from the avatar use case.

**Non-Goals:**

- Other users' avatar HTTP API or room `PersonAvatar` photos.
- Email change / verification flow.
- Crop UI, avatar CDN, or presigned URLs.
- Extending admin user screens with avatar.

## Decisions

### 1. Profile-owned storage keys, not `File`

- **Choice:** Store `users/{userId}/avatar-thumb.webp` and `users/{userId}/avatar-sm.webp` via `StorageService`. Track presence with `User.avatarUpdatedAt`.
- **Why:** Files ACL cannot serve another user later without breaking the primitive; avatar is a product concern. No `File` row avoids orphan metadata and purpose creep.
- **Alternative:** `User.avatarFileId` → rejected; forces ACL change on `files`.

### 2. Self-only avatar routes under auth

- **Choice:** `POST/GET/DELETE /auth/me/avatar` with query `size=thumb|sm` on GET. No `/users/:id/avatar` in this change.
- **Why:** Matches "profil sayfası only"; leaves a clean follow-up for shared reads.
- **Alternative:** Add `/users/:id/avatar` now unused — deferred.

### 3. Process on upload (`thumb` + `sm` only)

- **Choice:** Avatar upload always requests profiles `thumb` and `sm` from `ImageProcessService`, then `putObject` both keys. Replace overwrites both keys and bumps `avatarUpdatedAt`.
- **Why:** Catalog already defines cover 64 and 256; profile UI and future chat only need those sizes.
- **Alternative:** Store original only — rejected; wastes bandwidth and re-processes on every read.

### 4. Password change keeps current refresh family

- **Choice:** Body includes `currentPassword`, `newPassword`, and `refreshToken`. Verify password; hash new; revoke all other active families for that user; keep the provided family's tokens.
- **Why:** Other devices drop; this browser's refresh continues. Access JWT unchanged until expiry.
- **Alternative:** Revoke all families — forces immediate re-login on this device too; worse UX for a deliberate password change.

### 5. Panel avatar preview via session cookie + image URL

- **Choice:** `NAvatar` `:src` points at `GET /auth/me/avatar?size=sm&v={avatarUpdatedAt}`. The browser sends the HttpOnly `sid` cookie. Response uses `Cache-Control: private, max-age=31536000, immutable` plus an `ETag`; the `v` query invalidates after replace.
- **Why:** Cookie session makes native `<img>` auth work; no blob/object-URL lifecycle.
- **Alternative:** Axios blob fetch — rejected as unnecessary after cookie sessions.

### 6. API surface placement

- **Choice:** Extend `auth` module (controller/service) for me/name/avatar/password; keep Bruno under `bruno/auth/` (or `bruno/profile/` if clearer — prefer `bruno/auth/` next to me). Contracts in `@abinest/contracts` auth/profile schemas. New error code `AVATAR_NOT_FOUND`.
- **Why:** Identity operations already live on auth; avoids a thin parallel module for three routes.

## Flows

```mermaid
sequenceDiagram
  participant Panel
  participant AuthAPI
  participant ImageProcess
  participant Storage
  participant DB

  Panel->>AuthAPI: POST /auth/me/avatar (multipart)
  AuthAPI->>ImageProcess: process(buffer, [thumb, sm])
  ImageProcess-->>AuthAPI: webp variants
  AuthAPI->>Storage: putObject thumb + sm keys
  AuthAPI->>DB: User.avatarUpdatedAt = now()
  AuthAPI-->>Panel: public user JSON

  Panel->>AuthAPI: GET /auth/me/avatar?size=sm&v=... (sid cookie)
  AuthAPI->>DB: load user
  AuthAPI->>Storage: getObject sm key
  AuthAPI-->>Panel: image/webp (private immutable + ETag)
  Note over Panel: NAvatar src = URL (no blob fetch)
```


```mermaid
sequenceDiagram
  participant Panel
  participant AuthAPI
  participant Tokens
  participant DB

  Panel->>AuthAPI: POST /auth/change-password
  Note over Panel,AuthAPI: currentPassword, newPassword, refreshToken
  AuthAPI->>DB: load user, argon2.verify current
  AuthAPI->>DB: passwordHash = argon2(new)
  AuthAPI->>Tokens: revoke other families; keep refreshToken family
  AuthAPI-->>Panel: 204
```

## Risks / Trade-offs

- **[Risk] Storage disabled in some envs** → Avatar routes unavailable (same opt-in pattern as files); profile name/password still work; UI must show translated unavailable/error when upload fails.
- **[Risk] Partial putObject failure** → Upload must delete successfully written sibling key on failure before returning; do not bump `avatarUpdatedAt` unless both keys land.
- **[Risk] Stale image after replace** → Include `avatarUpdatedAt` in the image URL so the browser does not reuse an immutable cached response.
- **[Trade-off] Self-only avatar** → Rooms stay initials until a later change adds shared read + `PersonAvatar` wiring.

## Migration Plan

1. Add `avatarUpdatedAt` via create-only migration script; hard-reset local/dev DBs (no backfill).
2. Deploy API routes; panel behind the same release.
3. Rollback: drop routes and ignore column; orphaned storage keys under `users/*/avatar-*` can be GC'd later if needed.

## Open Questions

_(none — deferred shared avatar read is explicitly out of scope)_
