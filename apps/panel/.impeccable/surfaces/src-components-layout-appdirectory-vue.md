---
version: 1
slug: "src-components-layout-appdirectory-vue"
primary_target: "src/components/layout/AppDirectory.vue"
related_targets: ["src/components/layout/DirectoryTree.vue","src/components/layout/DirectorySearch.vue","src/components/layout/DirectoryFooter.vue","src/components/layout/DirectoryCreate.vue","src/layouts/AppLayout.vue"]
---

## Scope

Authenticated shell directory column: wordmark, Spotlight trigger, archive and mention controls, project outline, direct and group list, and account footer. Visitor mode: Operate.

## Audience

Project teammates who open rooms many times a day. Task: find the right project, workspace, and room, see which room is open, then create or reorder without leaving the column. Constraints: Naive UI theme colors and overlays stay; keep expand/collapse, room navigation, edit/reorder, archive, DM, and group behavior. Confirmed 2026-11-28: whole column, compact density, main complaint "too loose", custom components allowed.

## Direction contract

THESIS: A dense project outline on one alignment axis. Type and a project monogram carry the three levels; stepped indentation, per-row library buttons, and divider stacks are refused. Not a Slack/Discord costume.

OWN-WORLD: Custom directory rows on the Naive light/dark theme and `v-sans`. Sidebar is a faintly tinted second neutral. 30px rows, 13px text, 6px row radius. Green only for open-room tint and glyph, focus, and unread counts.

STORY: A teammate scans, sees unread (also on collapsed branches), opens a room.

FIRST VIEWPORT: Wordmark row with archive and mention icons; 32px search trigger. Each project: 20px monogram and strong name, sticky while its rooms scroll. Workspaces are small muted labels. Monograms, room glyphs, and faces share one 20px column. Compact account footer.

FORM: Project outline (precisely scoped redesign; no concept-seed). seed: none (unavailable)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Behavior

Row actions appear on hover or keyboard focus and stay visible on coarse pointers, where rows grow to 40px. Edit mode swaps the glyph for a drag handle so labels do not shift.

## Unresolved

None.
