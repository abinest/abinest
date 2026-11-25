# Design

## Context

See proposal.md — Why. Today `GET /auth/me/avatar` streams the caller's `thumb`/`sm` webp from `users/{userId}/avatar-{size}.webp`. JSON never includes avatar URLs. `UsersController` is class-level `ADMIN`, so `GET /users/:id` JSON is not a place for a member image GET. `PersonAvatar` takes `{ name, email }` and always renders initials. `messageAuthorSchema` is `{ id, email, name }` and is reused for message authors, private `otherUser`, and group participant people. `messageAuthorSelect` matches that shape. Panel default `API_BASE_URL` is the same-origin path `/api/v1`; `sid` is `SameSite=Lax` `path=/`. CSRF skips GET.

No database change: `User.avatarUpdatedAt` already exists.

## Goals / Non-Goals

**Goals:**

- Stream another user's stored avatar to any signed-in caller as an `<img>`-loadable GET.
- Carry `avatarUpdatedAt` on message authors so the panel can cache-bust without a URL in JSON.
- Point room `PersonAvatar` at `thumb` with initials fallback.

**Non-Goals:**

- Directory, room header, mention inbox, or admin user faces.
- Real-time `avatar.updated` events.
- Changing upload, delete, or profile preview (`/auth/me/avatar`).
- Public unauthenticated avatar URLs or CDN/shared cache.

## Decisions

### 1. Public GET lives beside admin users, not on `UsersController`

- **Choice:** `GET /users/:userId/avatar` on a controller with no `@Roles("ADMIN")`. Session guard still applies. Admin `GET /users/:id` JSON stays admin-only.
- **Why:** Class-level admin on `UsersController` would 403 every member `<img>`.
- **Alternative:** Put the route on `AuthAvatarController` — rejected; that controller is `/auth/me/avatar`.

### 2. Reuse stored keys and the existing byte reader

- **Choice:** Same keys `users/{userId}/avatar-thumb.webp` and `avatar-sm.webp`. Same headers as self-read (`image/webp`, `Content-Length`, private immutable `Cache-Control`, ETag from `avatarUpdatedAt`). `v` is a client cache-bust query the server ignores. Missing user and missing avatar both map to `404` `AVATAR_NOT_FOUND` on this route so error codes do not distinguish existence.
- **Why:** Bytes already exist; profile JSON still has no URLs.
- **Alternative:** Presigned S3 GET — rejected; cookies would not apply and cache would not stay private.

### 3. Stamp on `messageAuthorSchema`, URL built on the client

- **Choice:** Required nullable `avatarUpdatedAt` on `messageAuthorSchema`. Select it in `messageAuthorSelect` so list, get-by-id, create, and `message.created` stay one mapper. Panel helper builds `{API_BASE_URL}/users/{id}/avatar?size=thumb&v={stamp}`.
- **Why:** Same contract as `/auth/me`. Outbox copies the session user's stamp onto the optimistic author.
- **Alternative:** Embed a URL in JSON — rejected; matches the profile rule against leaking keys/URLs.

### 4. `<img src>` only, `thumb` for room faces

- **Choice:** `PersonAvatar` sets Naive `NAvatar` `:src` when stamp is set, initials in `#fallback` (and when `src` is absent). Size for rooms is `thumb` (64px cover). Grouped follow-up rows keep the empty spacer. No axios, blob URL, or `Authorization` header.
- **Why:** Naive's default slot with children drops `src`; profile already hit that. Room faces are 24–32px.
- **Alternative:** Fetch blob via axios `withCredentials` — rejected.

## Flows

```mermaid
sequenceDiagram
  participant Panel
  participant API
  participant DB
  participant Storage

  Panel->>API: GET messages (sid cookie)
  API->>DB: author select id email name avatarUpdatedAt
  API-->>Panel: JSON author.avatarUpdatedAt or null

  alt stamp present
    Panel->>API: GET /users/:id/avatar?size=thumb&v=stamp (img, sid cookie)
    API->>DB: load target user
    API->>Storage: getObject users/id/avatar-thumb.webp
    API-->>Panel: image/webp private immutable
  else stamp null or img error
    Note over Panel: initials from name or email
  end
```

## Risks / Trade-offs

- [Any signed-in user who knows a user id can read that photo] → Accepted. Id is already on authors the caller can list; enumeration via brute-force id is possible and accepted for this change.
- [Stale face after the author replaces their photo] → Rooms keep the stamp from the last message payload until refetch. No `avatar.updated` event in this change.
- [Absolute cross-origin `API_BASE_URL`] → `<img>` would not send `SameSite=Lax` cookies. Default `/api/v1` is same origin, same as profile preview.
- [`NAvatar` default slot swallows `src`] → Initials go in `#fallback` only.

## Migration Plan

No schema or data migration. Deploy API (author stamp + public GET) before or with the panel. An older panel ignores the extra author field. A newer panel requires the stamp on authors. Rollback panel first, then API.

## Open Questions

None.
