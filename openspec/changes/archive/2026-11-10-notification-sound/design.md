# Design: notification-sound

## Context

See proposal.md for motivation. Persistence, keys, mute, `mentioned`, and play rules live in the delta specs (`user-preferences`, `notification-sound`, `user-profile`, `workspace-rooms`, `realtime-room-events`).

Today `GET /auth/me` maps a Prisma `User` minus `passwordHash`. Preferences do not exist. `RoomParticipant` already holds `lastReadSequence` and `hiddenAt` for every visible room kind; hide still rejects workspace rooms. `emitAfterCommit` fans `room.unread.updated` per recipient without a mention flag. The panel polls the bell/mention inbox every 60s and plays no audio. `AppLayout` already opens the `/rooms` socket. Profile is identity + password cards. `RoomHeader` has an actions slot; `RoomView` does not pass mute.

Prisma Client expresses preference upsert and mute updates. No raw SQL.

## Goals / Non-Goals

**Goals:**

- Resolve a typed preferences bag on every self `PublicUser` without a second client fetch after hydrate.
- Drive ding from live `room.unread.updated`, not from inbox polls.
- Share mute on the existing participant row and fan it to the caller's other tabs.

**Non-Goals:**

- Moving theme, locale, or availability into `user_preferences`.
- OS notifications, volume, per-room sound files, or user-uploaded audio.
- Generating mention-only unread events on message edit (no `room.unread.updated` today).

## Decisions

### Implementation overview

```mermaid
sequenceDiagram
  participant Panel
  participant Auth as Auth API
  participant Pref as Preferences service
  participant Db as PostgreSQL

  Panel->>Auth: GET /auth/me
  Auth->>Db: User
  Auth->>Pref: resolve(userId)
  Pref->>Db: findMany UserPreference
  Pref-->>Auth: bag with defaults
  Auth-->>Panel: PublicUser plus preferences
  Panel->>Panel: preload two MP3 ids

  Panel->>Auth: PATCH /auth/me/preferences partial
  Auth->>Pref: upsert known keys
  Pref->>Db: upsert UserPreference
  Pref-->>Auth: resolved bag
  Auth-->>Panel: PublicUser
  Panel->>Panel: setUser and preload new ids
```

```mermaid
sequenceDiagram
  participant Header as RoomHeader
  participant Rooms as Rooms API
  participant Db as PostgreSQL
  participant Rt as Realtime
  participant Tabs as Caller sockets

  Header->>Rooms: PATCH /rooms/id/mute muted
  Rooms->>Db: update RoomParticipant.mutedAt
  Rooms->>Rt: emitToUser room.mute.updated
  Rt-->>Tabs: roomId mutedAt
  Rooms-->>Header: Room with mutedAt
```

```mermaid
flowchart TD
  subgraph api [API after message commit]
    Rows["mentionRows from the same transaction"]
    Unread["countUnreadByRoom"]
    Emit["emitToUser room.unread.updated mentioned"]
    Rows --> Emit
    Unread --> Emit
  end
  subgraph panel [Panel]
    Ev["onRealtimeEvent"]
    Fg{"foreground visible room?"}
    Mode{"SILENT / MENTIONS / ALL"}
    Mute{"mutedAt and not mentioned?"}
    Batch["400ms collect mention wins"]
    Cool["play then 3s cooldown"]
    Chan["BroadcastChannel share cooldown"]
    Ev --> Fg
    Fg -->|no| Mode
    Mode --> Mute
    Mute -->|no| Batch
    Batch --> Cool
    Cool --> Chan
  end
```

### Preferences are EAV in the database and a bag on the wire

Store leaf keys with Prisma `upsert` on `userId_key`. Map to `publicUser.preferences` in a `UserPreferencesService` (`src/preferences/`). Auth remains the HTTP boundary: `PATCH /auth/me/preferences` and every `toPublicUser` path loads the bag. Closed keys live in `@abinest/contracts`; unknown PATCH fields fail Zod `strict`. Json values are JSON strings (`"ALL"`, `"pop"`).

Alternative: JSON column on `User`. Rejected because two tabs patching different fields would clobber, and the next setting would still migrate `User`. Alternative: client talks EAV keys. Rejected because the panel is Zod-first and must not send free-form keys.

`toPublicUser` must stop being a naive rest-spread of the Prisma row once the bag is attached; map explicit public fields plus `preferences`. Name, avatar, and status writes call the same mapper so they return the bag without writing preference rows.

### Mute lives on RoomParticipant, not preferences

`mutedAt` is a per-room cursor sibling of `hiddenAt`. Directory workspace, private, and group items and `GET /rooms/:id` expose it. `PATCH /rooms/:id/mute` is a new handler next to `markHidden`; it accepts every visible kind. Private message `hiddenAt` clear stays as-is and does not touch `mutedAt`.

After commit, emit personal `room.mute.updated`. The panel patches directory + room-detail TanStack caches the same way `applyDirectoryEvent` patches unread. Other devices would otherwise ding until the next directory refetch.

### `mentioned` is computed from in-memory mention rows

`createChat` / announcement create already persist `mentionRows` in the message transaction and then call `emitAfterCommit`. Pass those rows in. For each recipient, `mentioned` is true when a `USER` row targets that user or an `EVERYONE` row exists. No extra query. File-only empty bodies have no rows, so `mentioned` is false. Edits still do not emit unread.

### Catalog and playback stay in the panel

Contracts export `{ id, file: "/sounds/<id>.mp3" }[]` for `bounce`, `buton`, `cash`, `connect`, `glass`, and `pop`, default `pop`. Files already sit in `apps/panel/public/sounds/` so Vite and nginx serve stable URLs. One `useNotificationSound` composable: preload two `HTMLAudioElement`s after hydrate, unlock on first pointerdown in `AppLayout`, coalesce via 400ms then 3s constants, `BroadcastChannel("abinest.notification-sound")` so the tab that plays starts the others' cooldown. Mute set is the directory/room `mutedAt`. Preferences come from `auth.user.preferences` only.

Profile: Naive `NCard` + `NRadioGroup` on `/profile` (Impeccable Operate-mode, no `themeOverrides`). Header mute: `NButton` in `RoomHeader` actions from `RoomView`.

Do not generate placeholder tones; use the committed MP3s as the catalog.

### Schema change

One create-only migration (`add_user_preferences_and_room_mute`) adds `UserPreference` and `RoomParticipant.mutedAt`. No data SQL. Local and development apply by hard-reset per the mute spec; other environments use `migrate deploy` (nullable column + empty table).

## Risks / Trade-offs

- [Chrome autoplay blocks the first ding] → Unlock on the first pointerdown in the authenticated shell; treat `play()` rejection as silent.
- [Two tabs double-ding] → BroadcastChannel shares the cooldown; still one sound per window.
- [Orphan sound id after catalog shrink] → Read mapper falls back to `pop`; PATCH still rejects unknown ids.
- [Edit-added mention is silent] → Accepted; no unread event. Inbox still lists it within 60s.
- [Missing MP3 404] → Preload failure leaves that id silent; preview/surface the existing in-flow error only on explicit preview play if fetch fails.

## Migration Plan

1. Create-only Prisma migration; do not apply in the agent task.
2. Deploy API then panel so `mentioned` and `mutedAt` exist before the client requires them.
3. Rollback: drop the panel ding first; API can keep the new fields. Reverting the migration drops mute and preferences.

## Open Questions

None.

## Manual verification

After apply, a human should confirm: profile mode/sound writes persist across reload; preview plays; mute in header keeps the directory row and badge; muted room is silent until @mention; three rapid unreads ding once; foreground room is silent; a second tab does not play a second ding; DND status still dings; join-notification inbox does not ding.
