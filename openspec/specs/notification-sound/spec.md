# notification-sound Specification

## Purpose

Defines how the session owner chooses the general and mention dings, how a mention breaks through a muted room, and how a single sound plays for unread items in the same window.

## Requirements

### Requirement: The panel ships a static MP3 sound catalog
The panel MUST serve a closed catalog of notification sounds as same-origin MP3 files at `/sounds/<id>.mp3`. The catalog MUST be exactly the ids `bounce`, `buton`, `cash`, `connect`, `glass`, and `pop`, each mapping to `apps/panel/public/sounds/<id>.mp3`. Each catalog entry MUST have a stable id, that path, and an i18n label. The catalog default id MUST be `pop`. End users MUST NOT upload sound files. Sound bytes MUST NOT be stored in the database or object storage. The panel MUST preload only the caller's resolved `notificationSoundId` and `mentionSoundId` after the authenticated session hydrates, and MUST fetch another catalog file only when the profile preview control is activated or the stored ids change. The panel MUST NOT download the whole catalog at boot.

#### Scenario: Selected sounds preload after hydrate
- **WHEN** a signed-in user hydrates with `notificationSoundId` `bounce` and `mentionSoundId` `glass`
- **THEN** the panel requests `/sounds/bounce.mp3` and `/sounds/glass.mp3` and does not request `/sounds/pop.mp3` until preview or a later selection needs it

#### Scenario: Preview loads one file
- **WHEN** the user activates preview for `pop` while their stored ids are `bounce` and `glass`
- **THEN** the panel requests `/sounds/pop.mp3` and plays that file once

### Requirement: The profile page chooses mode and two sounds
The authenticated `/profile` page MUST show a notifications card with three mode choices (`ALL`, `MENTIONS`, `SILENT`) whose labels are in the active locale, plus two sound pickers from the catalog: one for general unread and one for mentions. Each picker MUST offer a preview control. When the mode is `SILENT`, the sound pickers MUST stay visible and MUST keep their stored ids, and preview MUST still play. Changing a mode or sound id MUST call `PATCH /auth/me/preferences` for that field, MUST keep the control busy until the write settles, MUST show the active-locale error in the card on failure, and MUST show a short-lived success acknowledgement on success. Auth and join screens MUST NOT show the card. All user-facing strings MUST go through i18n. The card MUST use named Naive UI components and MUST NOT add `themeOverrides`.

#### Scenario: User sets mentions-only
- **WHEN** a signed-in user selects the mentions-only mode on the profile card
- **THEN** `PATCH /auth/me/preferences` sends `notificationSound` `MENTIONS` and a later `/auth/me` returns that mode

#### Scenario: User assigns different sounds
- **WHEN** a signed-in user selects `bounce` as the general sound and `glass` as the mention sound
- **THEN** the stored ids differ and later hydrates return those ids

#### Scenario: Silent keeps stored ids
- **WHEN** a signed-in user sets `SILENT` while general is `bounce`
- **THEN** `notifications.soundId` remains `bounce` and the general picker still shows `bounce`

### Requirement: The room header mutes sound for that room
A signed-in user who can see an `ANNOUNCEMENT`, `CHAT`, `PRIVATE`, or `GROUP` room MUST see a mute control in that room's header. Activating it when `mutedAt` is null MUST call `PATCH /rooms/:id/mute` with `muted` true. Activating it when `mutedAt` is set MUST send `muted` false. The control MUST stay busy until the write settles, MUST show the active-locale error in the header flow on failure, and MUST show a short-lived success acknowledgement on success. A muted room MUST remain in the directory with its unread badge. The directory tree MUST NOT add a mute icon in this change. Labels MUST be in the active locale.

#### Scenario: Mute a chat room
- **WHEN** a signed-in user activates mute on a visible chat room whose `mutedAt` is null
- **THEN** a later directory and room GET for that caller include a non-null `mutedAt` and the room remains listed with its unread count

#### Scenario: Unmute
- **WHEN** a signed-in user activates unmute on a muted private room
- **THEN** that caller's `mutedAt` is null and other participants' mute state is unchanged

### Requirement: The panel plays at most one ding per coalesced window
While the authenticated shell stays open, the panel MUST treat a personal `room.unread.updated` event as a sound candidate when the unread count increased, the active visible room is not that room, and the event is not the first directory hydrate. The panel MUST collect candidates for 400 milliseconds after the first candidate in a window, then play at most one sound, then ignore further candidates for 3000 milliseconds. If any candidate in that window is a mention, the panel MUST play the mention sound. Otherwise, when the resolved mode is `ALL`, it MUST play the general sound. The panel MUST NOT play a sound when the resolved mode is `SILENT`. The panel MUST NOT play the general sound when the resolved mode is `MENTIONS`. A muted room MUST suppress a non-mention candidate and MUST NOT suppress a mention candidate. `DO_NOT_DISTURB` MUST NOT suppress a sound. A `project.member_joined` inbox row MUST NOT play a sound. The notification bell and mention inbox polls MUST NOT play a sound. Message patches that add a mention MUST NOT play a sound unless they also emit `room.unread.updated`. Existing unread at first load MUST NOT play. Multiple tabs MUST share the coalesce window so two tabs do not play two sounds for one event. The first pointer down in the authenticated shell MUST unlock audio playback. All user-facing strings MUST go through i18n.

#### Scenario: Burst of unreads plays once
- **WHEN** three non-mention unread events arrive within 400 milliseconds while mode is `ALL` and those rooms are not muted or foreground
- **THEN** the panel plays the general sound once and does not play again for those three

#### Scenario: Mention wins the window
- **WHEN** a non-mention unread and a mention unread arrive in the same 400 millisecond window
- **THEN** the panel plays the mention sound once and does not play the general sound

#### Scenario: Cooldown swallows a follow-up
- **WHEN** a general sound has just played and another non-mention unread arrives 1 second later
- **THEN** the panel plays no sound for that follow-up

#### Scenario: Muted room stays quiet unless mentioned
- **WHEN** mode is `ALL`, the room is muted, and an unread event has `mentioned` false
- **THEN** the panel plays no sound

#### Scenario: Mention pierces mute
- **WHEN** mode is `ALL` or `MENTIONS`, the room is muted, and an unread event has `mentioned` true
- **THEN** the panel plays the mention sound subject to the coalesce window

#### Scenario: Mentions-only ignores plain unread
- **WHEN** mode is `MENTIONS` and an unmuted background room unread has `mentioned` false
- **THEN** the panel plays no sound

#### Scenario: Silent plays nothing
- **WHEN** mode is `SILENT` and a mention unread arrives
- **THEN** the panel plays no sound

#### Scenario: Foreground room is silent
- **WHEN** the unread event's room is the active route and the document is visible
- **THEN** the panel plays no sound for that event

#### Scenario: First load is silent
- **WHEN** the shell hydrates with existing unread counts
- **THEN** the panel plays no sound until a later unread event increases a count
