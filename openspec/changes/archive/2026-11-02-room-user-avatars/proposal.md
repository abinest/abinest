# Proposal

## Why

Users already upload a profile avatar, but room message faces still show initials. `user-profile` forbade reading another user's avatar bytes, so the panel cannot put a real photo on `PersonAvatar`. Rooms now need that photo without a JS byte fetch.

## What Changes

- Any signed-in caller can `GET /users/:userId/avatar?size=thumb|sm`. The browser loads it as `<img src>` with the `sid` cookie. JSON never includes avatar URLs or storage keys.
- Message authors (list, get-by-id, create, realtime `message.created`) include `avatarUpdatedAt`. The panel builds `/users/{id}/avatar?size=thumb&v={stamp}` from that stamp.
- `PersonAvatar` in the message stream and thread cards shows the photo when a stamp exists, and initials when it is missing or the image errors. Consecutive-message empty columns stay layout spacers.
- `GET/POST/DELETE /auth/me/avatar` stay self-only for upload, own preview, and delete.
- **Assumption:** directory private-room rows and the private-room header stay name text. Mention inbox, group member lists, and admin user screens are out of this change.
- Prisma schema is unchanged: `User.avatarUpdatedAt` already exists. No migration or backfill.
- `design.md` MUST include a sequence diagram of cookie-authenticated `<img>` reads versus JSON author payloads.

## Capabilities

### New Capabilities

- (yok)

### Modified Capabilities

- `user-profile`: Self-only avatar-byte restriction is lifted. Any signed-in caller may read another user's stored `thumb`/`sm` bytes by user id. Profile page and own-avatar mutate routes stay as they are. Room initials-only rule is removed from this capability.
- `room-messages`: Author objects include `avatarUpdatedAt`. Room `PersonAvatar` faces use the cookie-authenticated avatar URL, with initials as fallback.

## Impact

- `apps/api`: public avatar GET (not on the admin `UsersController`), reuse of existing avatar storage keys and `AuthService.getAvatar`, Bruno. No schema change.
- `@abinest/contracts`: `messageAuthorSchema` gains `avatarUpdatedAt`.
- `apps/panel`: `PersonAvatar` `src` + fallback, outbox author stamp from the session user. No axios/blob avatar fetch.
- Storage disabled: the new GET is unavailable the same way `/auth/me/avatar` is; rooms keep initials.
