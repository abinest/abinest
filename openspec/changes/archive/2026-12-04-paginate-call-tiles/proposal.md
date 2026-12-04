# Proposal

## Why

The call view gives every `JOINED` and `RINGING` participant a tile and scrolls when they do not
fit. With 20 people a desktop shows 9 of them and a phone 3, a group call opens with one ringing
tile per member, a speaker can be off screen, and every camera is downloaded whether it is seen
or not.

## What Changes

- The call view pages its tiles: at most 4 columns by 4 rows, fewer when the stage is smaller,
  with previous and next controls and a "1 / 3" label below.
- Tiles are ordered current user, then camera on, then the rest. A speaker on a later page swaps
  with a quiet participant on the first page.
- When not everyone fits one page, ringing participants lose their tiles and are summarised as a
  count.
- Under a shared screen the tiles are one paged row.
- A camera whose tile is not on screen is not downloaded.
- Included from the same branch, already written: 16:9 tiles with the label over the lower edge,
  camera video on the small tiles under a shared screen, and the room view's honeycomb pattern
  behind the call view.

The approved visual draft is `apps/panel/.impeccable/mocks/call-pagination.html` (not tracked by
git).

No database, API or contract changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `call-view`: tiles are paged, ordered by camera and speech, and ringing participants can be
  summarised.
- `group-calls`: the group tile grid is paged instead of wrapping without bound.
- `call-screen-share`: the tiles under a shared screen are a single paged row.
- `call-camera`: only cameras that are on screen are received.

## Impact

- `apps/panel`: `CallView.vue`, `CallTile.vue`, `CallScreenStage.vue`, `lib/call-media.ts`,
  `stores/call.store.ts`, two new modules under `lib/`, `en` and `tr` locales, component tests.
- Self-hosting: download bandwidth per viewer is bounded by the cameras on screen. The calls page
  in `abinest/docs` says otherwise today.
- Release notes: a new changeset, and a correction to the unreleased `call-camera` changeset.
