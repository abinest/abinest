# Tasks

## 1. Mention identity payload

- [x] 1.1 Extend `messageMentionViewSchema` in `@abinest/contracts` with `email`, `name`, and nullable `avatarUpdatedAt`; keep `userId` and `label`. Update contract fixtures that build mention views. Verify a valid USER mention with a stamp parses and a missing `avatarUpdatedAt` fails parse.
- [x] 1.2 Map those fields in `toMessageMentions` from the already-included mention `user` (`messageAuthorSelect`). Verify message list/get/create tests return email, name, and `avatarUpdatedAt` on a USER mention, including null when the user has no avatar.
- [x] 1.3 Update Bruno message examples (`bruno/messages/*.bru`) so a successful body that includes mentions documents `userId`, `label`, `email`, `name`, and `avatarUpdatedAt`. Verify the requests still describe the existing message operations.

## 2. Shared person-profile UI

- [x] 2.1 Run Impeccable context once this session against the new `apps/panel/src/components/person/PersonCard.vue`, read `apps/panel/PRODUCT.md` and `apps/panel/DESIGN.md`, and load Operate-mode craft-floor guidance before UI edits.
- [x] 2.2 Add `personProfile.store.ts` holding `dialogPerson` (`id`, `email`, `name`, `avatarUpdatedAt` or null). Add `PersonCard` with `compact` (face, display name, compact `PresenceIndicator`) and `full` (larger face, name, email, `PresenceStatusCaption`). Verify compact omits email and both densities watch the user id through the existing indicator.
- [x] 2.3 Add `PersonHotspot` that wraps its default slot as an accessible button named with the display name, shows `NPopover` + compact `PersonCard` only when `(hover: hover)` matches, and on click/Enter/Space writes `dialogPerson` and closes the popover. Activating the preview card MUST do the same. Verify hover on a fine pointer opens the popover and that a coarse-pointer activation never mounts the popover.
- [x] 2.4 Add `PersonProfileDialog` (`NModal`) that reads `dialogPerson`, renders full `PersonCard`, offers Message (`roomsApi.openPrivate`) or Edit profile (`/profile`), hides Message on self and when the current private room's `otherUser.id` matches, shows in-dialog `NText` on failure and `useMessage().success` on success, then navigates and clears the store. Mount it once in `AppLayout`. Verify self opens `/profile`, other user opens the returned room, and dismiss leaves the current route.

## 3. Wire hotspots

- [x] 3.1 Wrap chat/private/group lead `PersonAvatar` and author label in `MessageStream` with `PersonHotspot`. Do not wrap the message row or follow-up placeholders. Verify a lead avatar/name opens preview/dialog and that row hover still reveals edit/reply.
- [x] 3.2 Wrap thread-root and reply avatar and author label in `ThreadCard` the same way (list and isolated). Verify activating an author on the list does not navigate to the thread permalink.
- [x] 3.3 In `MessageBody`, wrap each USER mention `NTag` in `PersonHotspot` using the mention view identity fields. Leave `@everyone` and the mention suggestion list unchanged. Verify a USER tag opens the dialog and a suggestion click still inserts the mention.
- [x] 3.4 Wrap roster row face and label in `PersonHotspot`. Do not wrap group header stacked faces. Verify a roster row opens the dialog without changing the route and that stacked faces still open the drawer.
- [x] 3.5 Wrap the Direct-row face (not the label or row) with `PersonHotspot` and `@click.stop`. Wrap the private-room header face and title. Wrap Spotlight people faces with `@click.stop`. Verify Direct/Spotlight row activation outside the face still opens the private room, and that the face opens the person dialog instead.

## 4. Copy and design notes

- [x] 4.1 Add TR/EN strings for dialog title, Message, Edit profile, and any hotspot accessible names that are not the display name. Update `DESIGN.md` with Person Preview and Person Dialog notes (Naive popover + modal, compact vs full). Verify both locale files export the keys and `DESIGN.md` mentions the two densities.

## 5. Verification

- [x] 5.1 Confirm the diff has no Prisma schema, migration, or backfill files and no new HTTP user-detail route for members.
- [x] 5.2 Run `pnpm lint`, `pnpm typecheck`, and `pnpm test`; fix failures this change introduced. (Unit suites pass; integration specs need Postgres network and failed only on sandbox EPERM.)
- [x] 5.3 Run `pnpm build` and `openspec validate show-readonly-person-profile --strict` and verify both succeed.
- [ ] 5.4 Verify in the browser at desktop and `<1024px`, light and dark: hover preview on chat author, mention tag, roster row, Direct face, private header, and Spotlight face; click opens the dialog; touch/narrow first tap opens the dialog with no preview; Message and Edit profile; Direct/Spotlight row vs face; group stack still opens roster; mention composer still inserts; `@everyone` stays inert; Naive defaults with no `themeOverrides`.
