# Design: show-readonly-person-profile

## Context

See proposal.md for motivation. Identity already travels as `MessageAuthor` (`id`, `email`, `name`, `avatarUpdatedAt`) on authors, Direct `otherUser`, Spotlight people, and roster `RoomParticipant` (`userId` plus the same public fields). Mention views today are only `{ userId, label }`, but `MessagesService` already includes `mentions.user` with `messageAuthorSelect`. Avatar bytes are already readable by any signed-in caller. Presence is already a watch map plus `PresenceIndicator`.

`/profile` is the self editor. `GET /users/:id` is admin-only. There is no provide/inject host; Pinia holds client UI state. Message-row CSS hover already reveals edit/reply, so a person overlay MUST NOT bind to the whole row. Group header stacked faces already open the roster drawer.

## Goals / Non-Goals

**Goals:**

- One hotspot wrapper and one card body, reused on every listed surface.
- Anchor the preview to the hotspot (`NPopover`). Host the dialog once in `AppLayout` (`NModal` + Pinia).
- Fill both surfaces from the hotspot payload after expanding USER mention views. No new GET.

**Non-Goals:**

- A person route, a member-facing `GET /users/:id`, or new User columns.
- Replacing Spotlight/Direct row activation.
- Custom presence or a second watch coordinator.

## Decisions

### 1. Popover on the hotspot, dialog in the shell

```mermaid
flowchart TD
  subgraph payloads [Hotspot payload]
    Author["MessageAuthor"]
    Mention["MessageMentionView + identity"]
    Roster["RoomParticipant"]
    Direct["otherUser / SearchPersonItem"]
  end
  payloads --> Hotspot["PersonHotspot"]
  Hotspot -->|"hover and hover:hover"| Popover["NPopover + PersonCard compact"]
  Hotspot -->|"click Enter Space"| Store["personProfile.store dialogPerson"]
  Popover -->|"activate card"| Store
  Store --> Dialog["AppLayout PersonProfileDialog NModal"]
  Dialog --> Card["PersonCard full"]
  Card --> Presence["PresenceIndicator + caption"]
  Card -->|"other, not this DM"| OpenDm["PUT /rooms/private/:userId"]
  Card -->|self| Profile["navigate /profile"]
  OpenDm --> Room["navigate /rooms/:roomId"]
```

`PersonHotspot` wraps the existing face or label, renders an `NPopover` with `trigger="hover"` only when `matchMedia("(hover: hover)")` matches, and on activation writes `dialogPerson` then closes its popover. `PersonProfileDialog` mounts once next to `AppLayout`'s `RouterView` so room changes do not tear it down until the store clears.

Alternative: one AppLayout popover positioned with `getBoundingClientRect`. Rejected: fights Naive anchoring and scroll-in-stream.

Alternative: right `NDrawer` for the dialog, stacked on the roster drawer. Rejected: the user asked for a dialog; Spotlight/crop already use `NModal`.

### 2. Shared card, two densities

`PersonCard` takes a normalized `{ id, email, name, avatarUpdatedAt }` and a `density` of `compact` | `full`. Compact is preview (face, display name, compact status). Full is dialog (larger face, name, email, `PresenceStatusCaption`, one action). `PresenceIndicator` inside the card registers the watch id for as long as that card is mounted.

Display name is name when non-blank, otherwise email. Avatar URL stays `usersApi.avatarUrl` with cookie auth.

### 3. Mention views carry identity; no public user GET

Extend `messageMentionViewSchema` with `email`, `name`, `avatarUpdatedAt`. `toMessageMentions` already receives `user` from `messageAuthorSelect`; map those fields through. Panel `MessageBody` passes that object into `PersonHotspot` around the existing `NTag`. Keep `userId` and `label` so current tag text and maps stay valid.

Alternative: `GET /users/:id` for members. Rejected for V1: every hotspot except mentions already has the fields, and mentions already join the user.

### 4. Do not steal row navigation

Direct directory rows and Spotlight people rows keep their existing `@click` (open room / `PUT /rooms/private`). The face hotspot uses `@click.stop`. Chat author name, thread authors, roster rows, private-header title, and mention tags have no competing row action, so the whole control is the hotspot. Group stacked faces stay the roster `NButton` and MUST NOT wrap `PersonHotspot`.

`PersonHotspot` is a `<button type="button">` (or Naive `NButton` text) whose accessible name is the display name, so keyboard users skip hover and activate the dialog.

### 5. Message and Edit reuse existing writes

Dialog Message calls the same `roomsApi.openPrivate` mutation Spotlight uses, with in-dialog `NText` on failure and `useMessage().success` on success, then `router.push` to the returned room id and `dialogPerson = null`. Hide Message when `route` is already that peer's `PRIVATE` room (`room.otherUser.id`). Self shows Edit profile → `{ name: "profile" }`.

## Risks / Trade-offs

- [Message-row hover vs preview] → Bind `NPopover` only to the avatar/name control, never `.message-row`.
- [Touch hover emulation] → Disable popover when `(hover: hover)` is false; first tap opens the dialog.
- [Many popovers in a long stream] → Naive keeps popover content unmounted until shown; only one preview should be open.
- [Mention contract break] → Same-monorepo deploy of API + panel; fixtures and Bruno message examples update in the same change.
- [Roster + dialog stacking] → Dialog is centered modal; roster stays open behind it and does not start a DM itself.

## Migration Plan

No database work. Ship contracts, API mention mapper, and panel together. Rollback is revert of that commit; old panels would fail mention parse if they required the new fields, so do not split the release.

## Open Questions

None. Bio and extra profile fields stay deferred as in the proposal.
