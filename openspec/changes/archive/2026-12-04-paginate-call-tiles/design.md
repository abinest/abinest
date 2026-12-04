# Design

## Context

See proposal.md for motivation and specs for the required behavior.

- `CallView.vue` builds `tiles` from the participant list, sorted self first, and renders them in a
  grid (`.call-view-tiles`) or, under a shared screen, a strip (`.call-view-strip`). The grid sizes
  tiles in CSS from a `data-count` rows table; it cannot know how many fit a page.
- `CallTile.vue` is 16:9 and takes `compact` for the strip. `PersonAvatar` takes a numeric `size`.
- `lib/call-media.ts` is the only module that imports `livekit-client`. `signals.cameras` holds a
  stream per participant whose camera is published and not muted. `signals.speaking` comes from
  active speaker reports.
- The room is created without adaptive stream, and video is bound through `srcObject`, not
  `track.attach()`.
- Panel rules forbid inline styles and style-bearing props.

## Goals / Non-Goals

**Goals:**
- Keep ordering and page capacity as pure functions that unit tests can drive.
- Size tiles without inline styles.
- Keep "camera is on" independent of whether its video is being received.

**Non-Goals:**
- Choosing a lower simulcast layer for small tiles.
- Reducing what a sender uploads (dynacast).
- Pinning, a participant list drawer, or swipe gestures.
- Keeping the order across a reload or after leaving the call view.

## Decisions

### D1. Two pure modules

`lib/call-tile-layout.ts` takes the measured stage size, the number of joined and ringing
participants and whether a screen is shared, and returns `{ cols, rows, pageSize, summarise }`.

- Grid: `cols = clamp(floor((W + gap) / (160 + gap)), 1, 4)`, `rows` the same with 90.
- Strip: one row of `floor((W + gap) / (tileWidth + gap))`, tile width 192px, or 160px on a stage
  of 560px or less. No 4 column limit.
- If everyone shown fits one page of the grid, `cols` and `rows` become the pair within those
  limits that gives the largest 16:9 tile.

`lib/call-tile-order.ts` is a reducer over `{ ids, spokeAt }`. Each step drops people who left,
appends new ones, and, if the set of cameras or ringing ids changed, stably sorts by self, camera,
joined, ringing. It then promotes each speaker beyond `pageSize` as the specs describe. `spokeAt`
is a step counter, not a clock.

Alternative rejected: deriving the order from current signals alone. A promoted speaker would drop
back as soon as they stopped, and tiles would jump with every report.

### D2. The pager row has a fixed height

The pager and ringing count take height from the grid, which changes how many tiles fit, which can
hide the row again. So the view measures the box that contains both, and the layout function
subtracts a fixed row height (one line, two on a stage of 560px or less) only when the row is
needed. The result depends only on inputs the row cannot change.

### D3. JavaScript picks the grid, CSS sizes it

The view measures with `useElementSize` and writes only `data-cols` and `data-rows`. CSS rules for
1 to 4 set `--cols` and `--rows`, and tile width stays a `min()` of container query units. An inner
wrapper as wide as `cols` tiles keeps a wide stage from fitting a fifth tile in a row, while a
short last row stays centred.

The avatar size is a number prop computed by the view from the same inputs,
`min(80, round(tileHeight * 0.46))`.

Alternative rejected: binding the tile width through `:style` or `v-bind()` in CSS. Both write
inline styles.

### D4. Pause hidden cameras with `setEnabled`

The session gets `setVisibleCameras(ids)`. For each remote camera publication it calls
`setEnabled(ids.has(identity))`, and does the same on `TrackSubscribed`, because LiveKit ignores
the call before a track is subscribed. The server then stops sending that video; the publication
stays subscribed and unmuted, so `signals.cameras` does not change.

The store keeps the last reported set and applies it when a session is attached: the view reports
once on entering the live state, which can be before the media connects.

Alternatives rejected:
- `setSubscribed(false)`: fires `TrackUnsubscribed`, which removes the camera from the signals, so
  paging away would reorder the tiles that caused the paging.
- Adaptive stream: needs `track.attach()` for every video element, replacing the stream handoff
  that keeps LiveKit inside `call-media.ts`.

```mermaid
flowchart LR
  size[Stage size] --> layout[call-tile-layout]
  people[Participants] --> layout
  people --> order[call-tile-order]
  signals[cameras and speaking] --> order
  layout -- pageSize --> order
  order --> page[Shown page]
  layout -- cols, rows --> page
  page --> tiles[CallTile]
  page -- shown user ids --> store[call.store]
  store -- setVisibleCameras --> media[call-media]
  media -- setEnabled --> livekit[(LiveKit)]
```

### D5. Pager and ringing count

Two quaternary circle `NButton`s around an `NText` "1 / 3". `NPagination`'s simple mode is not
used: it renders a page input. The ringing count is up to three 22px `PersonAvatar`s and a
pluralised message. The page number is view state: it clamps when pages shrink and returns to the
first page when the layout switches between grid and strip.

## Risks / Trade-offs

- [A resumed camera can show its last frame or black for a moment] → Accepted.
- [A speaker moves off the page being looked at] → Accepted with the approved draft.
- [Several quiet-page speakers can move tiles in quick succession] → Each moves once and stays.
- [The fixed row height in D2 can drift from the CSS] → One constant, with the CSS row set to it.
- [A phone strip holds two tiles, so a large call has many pages] → Accepted with the approved draft.

## Manual verification

- 20 participants on desktop and phone: page sizes, controls, no scrolling.
- Paging away from a camera and back: the video resumes, and the receive bitrate drops while away.
- A speaker on the second page appears on the first and stays.
- Share a screen with more people than the strip holds.
- Light and dark, English and Turkish.
