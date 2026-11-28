---
version: 1
slug: "src-views-preferences-preferencesview-vue"
primary_target: "src/views/preferences/PreferencesView.vue"
related_targets: ["src/components/preferences/AppearancePreferencesTab.vue","src/components/preferences/NotificationPreferencesTab.vue"]
---

# Preferences

## Scope and mode

Operate. The signed-in user sets account preferences at `/preferences`. Same layout and save model as System settings.

## Direction contract

THESIS: Preferences reads as the sibling of System settings. It refuses a page-specific layout.

OWN-WORLD: Naive Workbench, built from the System settings section, form, field and footer components. No page-specific styling beyond arranging a sound select beside Listen.

STORY: The user picks a tab, reads one sentence, changes a field and saves in that card. Nothing applies or persists before Save.

FIRST VIEWPORT: Page title and one-line description, line tabs Appearance and Notifications, then an explained section: title column at left, one card at right with Save in its footer. Appearance holds theme and language. Notifications holds sound mode, then message and mention sounds paired, each with Listen playing the selected sound, saved or not.

FORM: seed: none (pinned), "make it same as system settings view"; the user also chose a Save button over instant save.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

None.
