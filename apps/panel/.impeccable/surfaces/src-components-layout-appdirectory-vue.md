---
version: 1
slug: "src-components-layout-appdirectory-vue"
primary_target: "src/components/layout/AppDirectory.vue"
related_targets: ["src/components/layout/DirectoryTree.vue","src/components/layout/DirectorySearch.vue","src/components/layout/DirectoryFooter.vue","src/components/layout/DirectoryCreate.vue","src/layouts/AppLayout.vue"]
---

## Scope

Authenticated shell directory column: wordmark, Spotlight trigger, archive and mention toolbar, project outline, direct and group lists, and account footer. Visitor mode: Operate.

## Audience

Project teammates who open rooms many times a day. Task: find the right project, workspace, and room, see which room is open, then create or reorder without leaving the column. Constraints: Naive Workbench, no Slack/Discord channel-list costume, keep expand/collapse, room navigation, edit/reorder, archive, DM, and group behavior.

## Direction contract

THESIS: The directory is a project outline, not a chat channel list. Air, type weight, and nested inset make project → workspace → room readable at a glance; stacked identical buttons and Slack-like selected-channel identity are refused.

OWN-WORLD: Naive Workbench only. System `v-sans`, 3px radii, green accent solely for active fill, focus, kind-icon emphasis, and unread badge. Flat sider. Kind icons are quiet meta glyphs. No inverted dark chrome, no unread-white, no selected-pill costume, no accent bars thicker than 1px.

STORY: A teammate scans the column, lands on the open room, and can add or reorder without the chrome competing with the outline.

FIRST VIEWPORT: Masthead with wordmark, full-width search, then a quiet archive + mention strip. Scrollable outline: project name as the strongest label with disclosure; workspace nested with more indent and quieter weight; rooms as spaced leaves with muted kind glyphs and a trailing unread badge. Active room: 10–12% primary-tint fill and slightly stronger type, ink text, primary on the kind icon. Direct and Groups sit below a hairline with sentence-case headings. Footer account + notifications on a hairline.

FORM: Project outline (narrow request; no concept-seed). seed: none (unavailable)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Memorable moment

Opening a room tints the leaf in place; the outline stays an outline.

## Unresolved

None. Density is airy hierarchy; Slack/Discord clone is out of bounds; behavior is unchanged.
