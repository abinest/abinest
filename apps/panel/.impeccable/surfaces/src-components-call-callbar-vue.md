---
version: 1
slug: "src-components-call-callbar-vue"
primary_target: "src/components/call/CallBar.vue"
related_targets: ["src/components/call/DirectoryCallBanner.vue","src/components/call/CallWaitingNotice.vue","src/components/rooms/SystemMessageRow.vue"]
---

## Scope

Voice call surfaces: the floating call bar with call waiting, the call banner above the account menu, the call record in the message stream, and the incoming call card. Visitor mode: Operate. The room header call button is out of this scope.

## Audience

Teammates on a 1:1 voice call who keep working in the panel. Task: see who they are talking to and for how long, mute or hang up at once, answer or refuse a second caller, and later read what happened in the chat. Constraints: Naive Workbench with the default light and dark themes, no themeOverrides, Turkish and English parity, sidebar down to 200px, phone width.

## Direction contract

THESIS: A live call is one compact object that follows the user; it never appears twice. A full-width alert strip and a one-line grey log entry are refused.

OWN-WORLD: Naive Workbench. Theme card surfaces and overlay shadow, system type, tabular timers, the primary accent only for a live call, theme error only for hang-up and missed calls. 10px radius on call compositions.

STORY: The user sees who and how long, controls the call without looking for it, and reads past calls at a glance by direction and outcome.

FIRST VIEWPORT: Wide: the sidebar banner above the account menu is the call, with identity and two equal controls; the floating capsule at the top centre appears only for a waiting caller or an end notice, over the content. Narrow: the capsule holds the call, inset in the flow so it never covers the room header. Incoming: a vertical card at the top trailing corner, non-blocking: pulsing avatar, name, then what it is, and two large round controls with labels beneath. Stream: a compact record starting at the message text column, one fixed width so icons line up, with a direction icon, a title, and duration with time.

FORM: Local redesign inside the established world, composition chosen by the user from previews. seed: none (pinned) "Yüzen çağrı kapsülü", "Akıllı gizleme", "Arama kartı".

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Memorable moment

A ring pulses around the avatar while a call is ringing, then settles into a steady live dot once connected.

## Unresolved

Rendered verification is manual in this project, so the screenshot rounds and finish review are not run by the agent. No audio waveform: the panel has no audio level, and a moving one would claim sound that may not be there.
