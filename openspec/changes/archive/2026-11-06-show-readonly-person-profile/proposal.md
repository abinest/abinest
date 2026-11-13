# Proposal

## Why

Teammates see names, faces, and mention tags in chat, the Direct list, and the room roster, but those identities are inert. There is no shared way to inspect who someone is without leaving the conversation or opening a DM. Own `/profile` is an editor; admin `/users/:id` is management. Neither is a readonly person view.

## What Changes

- Add one generic readonly person surface with two layers: a hover **preview** (`NPopover` on the hotspot) and a click **dialog** (`NModal`). No person route. `/profile` stays the self editor. `/users/:id` stays admin-only.
- Preview shows avatar, display name, and compact public status. Dialog shows a larger avatar, name, email, public status with localized text, and one action: **Message** for another user (`PUT /rooms/private/:userId`) or **Edit profile** for self (`/profile`). Hide Message when the caller is already in that person's private room.
- Pointer hover/focus on a hotspot opens the preview. Activating the hotspot (click, Enter, Space) opens the dialog. Activating the preview card also opens the dialog and closes the popover. Coarse/touch pointers skip the preview; the first tap opens the dialog.
- Hotspots: chat/private/group lead avatar and author name; thread-root and reply avatar and author name; USER mention tags in a message body; roster row face and label; Direct-row face (the row still opens the room); private-room header face and title; Spotlight people face (the row still opens the DM).
- **BREAKING** (contracts, same monorepo): each USER `mentions[]` item MUST include the mentioned person's public identity (`email`, `name`, `avatarUpdatedAt`) in addition to `userId` and `label`, so a mention tag can open the same card without a new GET. The list query already joins that user.
- No Prisma change, no new user fields, no public `GET /users/:id` for members, no bio/title/username. Those stay a later decision. `design.md` is required and MUST diagram hotspot → preview → dialog → Message/Edit.

Non-goals: composer mention picker; `@everyone`; group header stacked faces (they still open the roster); quote bar; mention inbox rows; admin and project-member tables; a shareable `/people/:id` URL.

## Capabilities

### New Capabilities

- `person-profile`: generic readonly preview popover and profile dialog, gestures, self vs other actions, and the identity payload those surfaces read. No dedicated route.

### Modified Capabilities

- `panel-directory-shell`: named identity controls on chat/thread authors, Direct faces, private header, roster rows, and Spotlight people faces open the shared person-profile surfaces without stealing row navigation.
- `message-mentions`: USER mention views expose public identity fields; rendered USER tags are person-profile hotspots; `@everyone` and the composer list are not.
- `message-outbox`: outgoing author faces and labels use the same person-profile hotspots as confirmed rows.

## Impact

- `@abinest/contracts`: `messageMentionViewSchema` gains `email`, `name`, `avatarUpdatedAt`.
- `apps/api`: mention mapper already loads `messageAuthorSelect`; tests and Bruno message examples follow the new mention shape.
- `apps/panel`: shared hotspot + card + dialog host, Pinia UI state, presence via existing indicators, i18n, `DESIGN.md` notes. Naive defaults; no `themeOverrides`. Impeccable on UI tasks.
- No database migration. No new HTTP route.
