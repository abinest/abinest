---
version: 1
slug: "src-components-rooms-messagecomposer-vue-fc14502a"
primary_target: "apps/panel/src/components/rooms/MessageComposer.vue"
related_targets: ["apps/panel/src/components/rooms/RichMessageField.vue","apps/panel/src/components/rooms/ThreadComposer.vue","apps/panel/src/components/rooms/MessageEditBanner.vue","apps/panel/src/components/rooms/MessageQuoteBanner.vue","apps/panel/src/components/rooms/ThreadList.vue"]
---

# Message composer family

## Scope and mode

Operate. Room writing dock used in chat, private, group, and thread rooms: compose, reply, quote, edit, and post.

## Audience and job

Project teammates write in the room they already have open. The job is to start, format, and send without covering the stream. Constraints: Naive Workbench, TR/EN parity, Enter sends in chat, markdown/mentions stay, send stays a labeled action, composer height must not eat the room.

## Direction contract

THESIS: One writing dock holds context, text, and actions. It refuses stacked cards, overlay toolbars, and formatting hidden behind an expand control.

OWN-WORLD: Naive Workbench. 8px message radius, 4/8/12 spacing, NButton quaternary tools, small primary send, theme border that turns primary on focus-within.

STORY: The writer always sees formatting and Send. Edit/quote read as a thin rail on the same dock. The stream stays the hero.

FIRST VIEWPORT: Dock pinned under the stream. Optional 28px context rail; one-line editor that grows to 12rem; 32px footer with format icons left, a compact-only maximize control, and Send/Save right. Maximize switches the dock to thread density. Thread dock adds a title line inside the same card, not a labeled form stack.

FORM: Action-footer writing dock, the compact always-ready arrangement chosen for this family. seed: none (unavailable)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Memorable moment

Focusing the dock turns its border to primary while the footer toolbar stays put and the editor grows downward.

## Unresolved

None. Always-ready formatting, full composer family, density as the hard limit.
