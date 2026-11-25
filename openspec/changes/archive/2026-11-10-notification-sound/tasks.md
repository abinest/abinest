# Tasks

## 1. Schema

- [x] 1.1 Add Prisma `UserPreference` (`user_preferences`: cuid `id`, `userId`, `key` 1–120, `Json` `value`, timestamps, `@@unique([userId, key])`, `@@index([userId])`, cascade from `User`) and nullable `RoomParticipant.mutedAt`. Do not add preference columns on `User` or a boolean mute field. Verify `schema.prisma` matches `specs/user-preferences/spec.md` and `specs/workspace-rooms/spec.md`.
- [x] 1.2 Produce the database change only through `pnpm --filter @abinest/api db:create-migration -- --name add_user_preferences_and_room_mute` and regenerate the client. Do not hand-edit SQL and do not backfill. Verify the new migration folder exists, SQL is generated-only, and `pnpm --filter @abinest/api db:generate` exposes `userPreference` and `mutedAt`.

## 2. Contracts

- [x] 2.1 Add the sound catalog (`bounce`, `buton`, `cash`, `connect`, `glass`, `pop`, default `pop`, `/sounds/<id>.mp3`), preference keys, resolved bag (`notificationSound`, `notificationSoundId`, `mentionSoundId`), and `updatePreferencesSchema` (non-empty partial, `.strict()`). Add `preferences` only on the self public-user schema. Verify Zod accepts defaults and a two-id patch, and rejects `{}`, unknown fields, unknown mode, unknown sound id, and `preferences` on admin/member/search/mention shapes.
- [x] 2.2 Add required `mentioned` to `room.unread.updated`, `muteRoomSchema` `{ muted: boolean }`, `mutedAt` on directory workspace/private/group items and `roomSchema`, and `room.mute.updated` (`roomId`, `mutedAt`) on `realtimeEventSchema`. Verify a missing `mentioned` fails parse and a mute event with null `mutedAt` succeeds.
- [x] 2.3 Export the new schemas from existing barrels and verify `pnpm --filter @abinest/contracts typecheck` passes.

## 3. Preferences API

- [x] 3.1 Add `UserPreferencesService` using Prisma Client `findMany` / `upsert` only. Resolve missing keys to `ALL` + catalog default; fall back orphan sound ids on read; upsert only known keys. Verify unit tests for empty rows, stored mode, orphan id, partial upsert, and that name/status updates are not written here.
- [x] 3.2 Map explicit public fields plus the bag from that service on login, register, `GET /auth/me`, name, avatar, availability, and `PATCH /auth/me/preferences`. Do not rest-spread Prisma rows. Verify me/login include the bag, preferences PATCH returns it, empty/invalid bodies are `422 VALIDATION_FAILED`, unauthenticated is `401`, and name PATCH leaves preference rows unchanged.
- [x] 3.3 Add Bruno `bruno/auth/update-me-preferences.bru` plus invalid and unauthorized cases, and extend `me.bru` / login examples with `preferences`. Verify the collection documents success, `422`, and `401`.

## 4. Room mute

- [x] 4.1 Thread caller `mutedAt` through directory workspace/private/group mappers and `toRoom`. Verify mapper tests for null and set timestamps on chat, private, and group items, and that workspace GET still has `hiddenAt` null.
- [x] 4.2 Add `PATCH /rooms/:id/mute` that updates only the caller's `mutedAt` via Prisma Client, accepts every visible kind, does not change `hiddenAt` or read cursors, and does not clear `mutedAt` on message create (including private `hiddenAt` clear). Verify mute/unmute, other participant unchanged, announcement mute succeeds, hide on announcement still `409 ROOM_KIND_INVALID`, unknown room `404`, unauthenticated `401`.
- [x] 4.3 Add Bruno mute examples. Verify the collection documents mute, unmute, and workspace-kind success.

## 5. Realtime

- [x] 5.1 Pass in-transaction `mentionRows` into `emitAfterCommit`. Set `mentioned` true for a recipient targeted by a `USER` row or when an `EVERYONE` row exists. Verify unread events for a direct mention, `@everyone`, and a plain message, and that the author still receives no unread event.
- [x] 5.2 After a successful mute write, `emitToUser` `room.mute.updated` to the caller only. Verify tests that the caller sockets receive it, other users do not, and a rejected mute emits nothing.

## 6. Panel

- [x] 6.1 Keep the existing catalog files `apps/panel/public/sounds/{bounce,buton,cash,connect,glass,pop}.mp3`. Do not add placeholder tones. Verify those six paths exist and are MPEG audio.
- [x] 6.2 Add `authApi.updatePreferences`, parse `preferences` on `PublicUser`, and keep the bag on `auth.setUser` / hydrate with no extra poll. Verify client parse of me with defaults and a patched `SILENT` bag.
- [x] 6.3 Add `useNotificationSound`: preload the two stored ids, unlock on first authenticated-shell pointerdown, 400 ms batch then 3 s cooldown, mention-priority, mute piercing, foreground/first-load silence, `BroadcastChannel("abinest.notification-sound")`. Do not play from bell/mention polls or join notifications. Verify unit tests for burst-once, mention-wins, cooldown, muted-non-mention, mention-pierces-mute, MENTIONS/SILENT, and two-tab cooldown.
- [x] 6.4 Run the Impeccable workflow once this session against `ProfileView.vue`, read `apps/panel/PRODUCT.md` and `apps/panel/DESIGN.md`, then add the notifications card (`NRadioGroup` mode, two catalog pickers, preview). Wire PATCH with busy, in-flow `errors.*`, and success acknowledgement. Verify locale keys exist in `en.ts` and `tr.ts` and the card is absent from auth routes.
- [x] 6.5 Add the header mute control in `RoomHeader` actions from `RoomView` for every kind; PATCH mute; apply `room.mute.updated` to directory and room-detail caches. Verify a successful mute updates `mutedAt` in those caches and hide behavior is unchanged.
- [x] 6.6 Add TR/EN copy for mode, sounds, mute, preview, and errors. Verify locale parity checks pass.

## 7. Quality gates

- [x] 7.1 Confirm no `$queryRaw` / `$executeRaw` was added. Verify the diff uses only Prisma Client query APIs for preference and mute reads/writes.
- [x] 7.2 Run `pnpm lint`, `pnpm typecheck`, and `pnpm test`; fix introduced failures and verify preference, mute, unread `mentioned`, and existing room-event tests still pass.
- [x] 7.3 Run `pnpm build` and verify contracts, Prisma generation, Nest compilation, and the panel bundle succeed without applying the migration.
