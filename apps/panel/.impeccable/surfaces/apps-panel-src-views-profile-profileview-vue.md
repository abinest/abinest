---
version: 1
slug: "apps-panel-src-views-profile-profileview-vue"
primary_target: "src/views/profile/ProfileView.vue"
related_targets: ["src/components/profile/AvatarCropDialog.vue"]
---

# Profile

## Scope and mode

Operate. Authenticated account page for identity and password, opened from the directory user menu.

## Audience and job

A project teammate infrequent visits to change how they appear or to change their password. Both jobs are equal. Account facts (role, member since, unverified email) may be shown. Constraints: Naive Workbench, TR/EN parity, separate saves, read-only email, existing crop dialog, no new account capabilities.

## Direction contract

THESIS: Identity and security sit as two equal workbenches in one viewport. It refuses stacking one job under the other and hiding a job behind a list or tabs.

OWN-WORLD: Naive Workbench. Equal-width NCards, 3px radius, 16px gap, system sans, compact 14px body, primary Save and Change password, NTag facts.

STORY: The visitor sees who they are and both write jobs at once. They finish appearance or password without hunting, and an unverified email is visible as a fact, not a banner.

FIRST VIEWPORT: Page title and description. Two equal columns: left Identity (72px avatar, upload/remove, role and member-since tags, unverified tag when needed, disabled email, name, Save); right Security (current, new, confirm, Change password). Write errors sit under the form that failed. Crop dialog overlays. Below 1024px the benches stack, identity first.

FORM: Twin equal workbenches, candidate 2 on the ordered surface list. seed:67df273c2ec59977

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Memorable moment

Both benches share the first viewport at equal width; neither job waits below the fold.

## Unresolved

None.
