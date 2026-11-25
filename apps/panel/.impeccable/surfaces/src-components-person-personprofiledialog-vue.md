---
version: 1
slug: "src-components-person-personprofiledialog-vue"
primary_target: "src/components/person/PersonProfileDialog.vue"
related_targets: ["src/components/person/PersonCard.vue","src/components/person/PersonHotspot.vue"]
---

## Direction contract

THESIS: Person overlays refuse a separate “Profile” chrome title; the person’s name is the identity header, presence the caption, and one full-width action the only next step — a room-header cousin inside a Naive modal, not a generic settings card.

OWN-WORLD: Naive Workbench light/dark roles only (`NModal` card, `NButton`, system `v-sans`). Density matches room identity: 56–72px face beside room-title-weight name, 12px meta, 1px hairline under identity, primary green action. No themeOverrides, no display face, no ornamental stamp.

STORY: Hover confirms who is behind a hotspot; click opens a calm identity strip so the teammate can Message (or Edit profile for self) without leaving the room context.

FIRST VIEWPORT: Centered ~360px modal over the room shell. Face beside a copy column (name, email when distinct, presence caption); no modal title competing. Hairline then one full-width primary CTA. Close pinned on the strip. Compact preview: face + name + presence caption, activating into this dialog.

FORM: Identity strip (dealt lead). seed:7ad9958f20d45078

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
