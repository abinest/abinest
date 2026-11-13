# Tasks

## 1. Contracts

- [x] 1.1 Add `avatarUpdatedAt` (nullable string/date) to `roomParticipantSchema` and make `role` nullable in `@abinest/contracts`; update every fixture that builds room `participants` so parse still succeeds; verify contract/room tests accept a group `OWNER` with an avatar stamp, an announcement row with `role` null, and reject a missing `avatarUpdatedAt`.

## 2. Room GET roster

- [x] 2.1 Map `toRoomParticipant` with `avatarUpdatedAt` from the user row; load `GROUP`/`PRIVATE` participants ordered by user name (nulls last), email, then `userId`; verify group/private GET tests include stamps and that order.
- [x] 2.2 For `ANNOUNCEMENT`, load the roster from project `Membership` on `workspace.projectId` with the same public user fields and `role` null, still skipping `RoomParticipant` cursor rows; keep `CHAT` `participants` as `[]`; verify announcement GET includes current members for a project `MEMBER`, omits a former member who still has a cursor row, and chat GET stays empty.
- [x] 2.3 Confirm directory mapping still omits participants on workspace rooms and `GET /projects/:slug/members` still requires project admin; verify existing directory and members-role tests still pass.
- [x] 2.4 Update `bruno/rooms/get.bru` so a successful body example includes roster fields (`userId`, `email`, `name`, `avatarUpdatedAt`, `role`); verify the request still documents `GET /rooms/:id`.

## 3. Panel roster drawer

- [x] 3.1 Run Impeccable context once this session against `apps/panel/src/components/rooms/RoomHeader.vue`, read `apps/panel/PRODUCT.md` and `apps/panel/DESIGN.md`, and load Operate-mode craft-floor guidance before UI edits.
- [x] 3.2 Make the group stacked faces and member count, and a new announcement member count, one accessible header control that emits open; pass through `avatarUpdatedAt` instead of null; omit the control on `CHAT` and `PRIVATE`; verify the header shows the announcement count from `participants.length` and does not render the control for chat/private.
- [x] 3.3 Add a right `NDrawer` on `RoomView` (not `AppLayout`) that lists `room.participants` with `PresenceIndicator` + `PersonAvatar`, name-or-email, and a localized owner tag only when `role` is `OWNER`; no add/remove/leave/search/DM; verify opening from the header, dismissing without a route change, and that `CHAT`/`PRIVATE` never mount it.
- [x] 3.4 Add TR/EN strings for the roster control name, drawer title, owner tag, and empty-count copy if needed; update `DESIGN.md` Room Header notes for the drawer; verify locale keys exist in both files with no hard-coded user-facing strings.
- [x] 3.5 Verify the roster in the browser at desktop and `<1024px`, light and dark: group and thread drawers, archived thread still lists members, presence dots on rows, stacked faces show avatars, directory left drawer still independent, Naive defaults with no `themeOverrides`.

## 4. Verification

- [ ] 4.1 Confirm the diff has no Prisma schema, migration, or backfill files.
- [ ] 4.2 Run `pnpm lint`, `pnpm typecheck`, and `pnpm test`; fix failures this change introduced.
- [ ] 4.3 Run `pnpm build` and `openspec validate show-room-participants --strict` and verify both succeed.
