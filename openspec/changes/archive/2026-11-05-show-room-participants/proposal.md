# Proposal

## Why

A group or thread room does not show who can see it. The group header stacks three faces and a count but is not a roster; a thread header has no people control. Members already have the room payload (groups) or project membership (threads); they should not guess from message authors.

## What Changes

- A successful `GET /rooms/:id` for a `GROUP` room MUST keep returning every `RoomParticipant`, now with `avatarUpdatedAt` and the existing `OWNER` / `MEMBER` role.
- A successful `GET /rooms/:id` for an `ANNOUNCEMENT` (thread) room MUST return the project's current members as that room's roster. Source is `Membership`, not read-cursor `RoomParticipant` rows. Those entries have no room role (`role` null). A former member MUST NOT appear after their membership is deleted.
- **BREAKING** (contracts, same monorepo): `roomParticipantSchema` gains `avatarUpdatedAt` and allows `role` null. Directory workspace rooms still MUST NOT expose a participant list. `GET /projects/:slug/members` stays admin-only.
- Opening a `GROUP` or `ANNOUNCEMENT` room MUST let the member open a right-side Naive drawer from the header (stacked faces and member count on groups; member count on threads). The drawer lists every roster person with avatar, label, and compact public status. Group rows MAY show an owner tag. No add, remove, leave, search, or DM from this list.
- `CHAT` and `PRIVATE` rooms MUST NOT gain this drawer. `CHAT` `GET /rooms/:id` MUST keep an empty `participants` array. No Prisma change. No new realtime event; the room GET snapshot is enough.

`design.md` is required and MUST diagram header → drawer → room GET → membership vs `RoomParticipant`.

## Capabilities

### New Capabilities

- None. Roster display extends the existing room read and room screen.

### Modified Capabilities

- `workspace-rooms`: room GET roster for `GROUP` (participants + avatars) and `ANNOUNCEMENT` (current project members); directory still omits workspace participants.
- `panel-directory-shell`: group and thread headers open a read-only right drawer of that roster with presence.

## Impact

- `@abinest/contracts`: `roomParticipantSchema` (`avatarUpdatedAt`, nullable `role`).
- `apps/api`: `RoomsService` / mapper for announcement membership roster; tests; Bruno `GET /rooms/:id` examples.
- `apps/panel`: `RoomHeader` control, room-view right `NDrawer` list, i18n, presence watch via existing indicators. Naive defaults; no `themeOverrides`. Impeccable on UI tasks.
- No database migration. No `POST`/`DELETE` `/rooms/:id/participants` panel wiring.
