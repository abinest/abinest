---
version: 1
slug: "src-views-settings-systemsettingsview-vue"
primary_target: "src/views/settings/SystemSettingsView.vue"
related_targets: ["src/components/settings/SettingsForm.vue","src/components/settings/SettingsField.vue","src/components/settings/EmailSettingsTab.vue"]
---

# System settings

## Scope and mode

Operate. Admin-only page at `/settings` for instance-wide settings, opened from the directory user menu.

## Audience and job

An instance admin who comes back rarely, finds one setting, changes it and leaves. The complaint with the first version was bare forms: weak grouping and unused width. Constraints: top tabs, one Save per settings group, Mail and Notifications separate, Naive Workbench, TR/EN parity, secrets never shown, no new capabilities. Grouping, wording and field order were open.

## Direction contract

THESIS: Every group says what it is for before it asks for a value. It refuses a bare stack of labelled inputs in a narrow column, and a wall of equal cards with no explanation.

OWN-WORLD: Naive Workbench. Theme surface, default NCard with 3px radius and hairline border, system type, 1.125rem section titles, depth-3 explanation text, Naive primary only on the selected tab, switches and Save.

STORY: The visitor picks one of five tabs, scans the section titles, reads one sentence, changes a field and saves in that card.

FIRST VIEWPORT: Page title and one-line description, then tabs General, Email, Notifications, Plugins, About. Each section is a row: a title column about 280px wide with a short explanation at left, one card at right holding the fields, with its actions in the card footer, trailing edge. Related short fields pair up inside the card. A hairline separates sections. Email shows Mail server first, then Sending. One settings group has exactly one Save, so Email's two sections share one form and one footer, in the Sending card. General holds five groups (name, sessions, voice calls, update check, diagnostics), each with its own Save. Below the narrow breakpoint the title column stacks above its card.

FORM: Explained sections, candidate 2 on the ordered surface list. seed:3ac0ac842b038f7c

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

None.
