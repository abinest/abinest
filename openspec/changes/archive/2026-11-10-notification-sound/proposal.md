# Proposal

## Why

While the shell is open, new unreads and mentions arrive silently; the badge can lag by up to 60 seconds and the user misses a message in a room they are not looking at. Without an account-bound sound preference, a room mute and an instant unread hook, the ding is not reliable.

## What Changes

- A generic `user_preferences` table: `(userId, key)` unique, `value` Json, cascade. This change writes `notifications.soundMode`, `notifications.soundId`, `notifications.mentionSoundId`. With no row, the default applies. Theme/locale/availability are not moved in. The delta spec lists each column, unique, index, cascade, the create-only migration and the absence of a backfill.
- The self `PublicUser` carries a `preferences` bag in the login/`GET /auth/me`/self write responses (defaults filled). `PATCH /auth/me/preferences` is a partial upsert. The panel hydrate fetches once; there is no polling.
- `RoomParticipant.mutedAt` (`DateTime?`, default null). `hiddenAt` does not change. Mute applies to every kind; a private message does not clear the mute. The directory and the room GET give the caller's `mutedAt`. `PATCH /rooms/:id/mute { muted }` is separate from hide.
- **BREAKING** `room.unread.updated` carries `mentioned: boolean`. Writing a mute publishes a personal `room.mute.updated`.
- The `/profile` Notifications card: mode (`ALL` / `MENTIONS` / `SILENT`), general sound, mention sound, listen. Mute in the room header. Ding: the two selected MP3s are preloaded, 400 ms batch + 3 s cooldown, mention takes priority, a mention pierces mute, a foreground room is silent. Catalog: `bounce`, `buton`, `cash`, `connect`, `glass`, `pop` (default `pop`) in `apps/panel/public/sounds/<id>.mp3`.
- `design.md` is required: it shows with Mermaid the preference read/write, mute, unread→sound and the coalesce flow.

**Non-goals:** the OS Notification API; `DO_NOT_DISTURB` does not cut the sound; theme/locale into the preferences table; sound blobs in DB/S3; user-uploaded sounds; a directory mute icon; sound from the bell poll; a `project.member_joined` sound; a sound for a mention added by edit; a separate file per room; volume; the cooldown as a user setting.

## Capabilities

### New Capabilities

- `user-preferences`: generic preference rows, a closed key set, the self bag, `PATCH /auth/me/preferences`, once at login.
- `notification-sound`: the catalog, preload, the mode + two sounds + mute + foreground rules, batch/cooldown, the profile card, the room header mute, autoplay unlock.

### Modified Capabilities

- `user-profile`: the `/profile` Notifications card; the self `PublicUser` includes `preferences`.
- `workspace-rooms`: `mutedAt`, the mute write, directory/room GET, hide stays separate.
- `realtime-room-events`: unread `mentioned`; `room.mute.updated`.

## Impact

- `@abinest/contracts`: preference bag/keys/patch, sound catalog, `mentioned`, mute input/event, directory/room `mutedAt`.
- `apps/api/prisma`: `UserPreference` + `RoomParticipant.mutedAt`; create-only migration; no backfill.
- `apps/api`: preferences service, mute endpoint, unread `mentioned`, mute event, tests, Bruno.
- `apps/panel`: profile card, header mute, ding composable, `public/sounds/*.mp3`, TR/EN. Naive default theme; no `themeOverrides`.
- No apply without the `design.md` diagram.
