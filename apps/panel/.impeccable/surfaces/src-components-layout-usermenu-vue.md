---
version: 1
slug: "src-components-layout-usermenu-vue"
primary_target: "src/components/layout/UserMenu.vue"
related_targets: ["src/components/layout/DirectoryFooter.vue"]
---

## Scope

Account control in the directory footer and the panel it opens. Visitor mode: Operate. Precisely scoped redesign inside the directory column's world.

## Audience

Signed-in teammates who change status, switch theme, open account, work or admin pages, or sign out. Confirmed 2026-11-28: the old menu was too tall and the footer trigger weak; compact panel layout; add a light/dark switch; custom components allowed.

## Direction contract

THESIS: One short account panel that holds identity, status, destinations and theme without a second flyout. A stock dropdown with group headers and divider stacks is refused.

OWN-WORLD: The directory's rows on the Naive popover surface: v-sans, 30px rows, 13px text, 20px icon column, 6px radius, green only for the current page, selected status and focus.

STORY: A teammate opens it, sees who and how they appear, acts in one click; status expands in place.

FIRST VIEWPORT: Footer trigger is a contained 44px control: 28px face with presence dot, name over status, up-down chevron. Panel above it, about 264px: identity and role, status row, account links, work links, labelled admin links, then sign out beside a sun/moon switch.

FORM: Compact panel, chosen by the user from three layouts (no concept-seed). seed: none (unavailable)

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Behavior

Status and theme writes keep their control busy and show failures inline. Theme saves to the account with no success toast. Escape returns focus to the trigger. Coarse pointers get 40px rows. The same panel works inside the mobile drawer.

## Unresolved

None.
