---
version: 1
slug: "src-views-calls-callview-vue"
primary_target: "src/views/calls/CallView.vue"
related_targets: ["src/components/call/CallTile.vue","src/components/call/CallQuality.vue","src/components/call/CallControls.vue"]
---

## Scope

The call screen at `/calls/:callId` and its own parts: the participant tile, the connection quality label, and the control bar. The sidebar call banner and the call bar are out of scope. Visitor mode: Operate.

## Audience

Teammates on a 1:1 voice call. Task: see who is on the call and who is talking, mute or hang up at once, and understand how the call ended. Both people carry equal weight. Constraints: Naive Workbench with the default light and dark themes, no themeOverrides, Turkish and English parity, a resizable directory beside the screen, phone width. Group calls, video and screen share come later.

## Direction contract

THESIS: The call screen is built like a chat room: who and how long on top, the people in the middle, the actions at the bottom. A small centred column of bordered cards is refused.

OWN-WORLD: Naive Workbench. Borderless embedded Naive cards with 10px corners, single hairline dividers, system type, tabular timers, primary only for ringing and speaking, warning for muted and degraded, error for hang-up. No shadows.

STORY: The user reads name, time and quality in one line, sees both people at equal size, and finds the controls in the same bottom bar in every state.

FIRST VIEWPORT: A full-height column. Header strip: peer name in room-title weight, status or timer beside it, connection quality at the trailing edge, one bottom hairline. Stage: equal 16:9 tiles in a centred grid of at most four by four, a face or the camera video in each with a name plate over the lower left; more page below the grid, a crowd still ringing becomes a count there, and a shared screen turns the tiles into one paged row. Bottom bar: one top hairline, centred controls, a 52px round mute and a wide red hang-up pill. Ended keeps the three bands: outcome and duration in the stage, Open chat and Close in the bar.

FORM: Header and toolbar, rank 2 of 7 on the ordered list, chosen by the user on the decision page over the dealt lead. seed:4a94f7065e2f7eb8

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Memorable moment

A ring around a face follows whoever is speaking.

## Unresolved

Rendered verification is manual in this project, so the screenshot rounds and finish review are not run by the agent.
