---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
"@abinest/cli": minor
---

Plugins have a name, a description and a category, and the plugins page shows them.

- `plugin.json` accepts optional `name` (up to 80 characters), `description` (up to 200) and `category`.
- `GET /api/v1/plugins`, and the install, update, enable and disable responses, add `listing` with those three fields. They come from the newest stable registry release or from the installed `plugin.json`.
- The plugins page shows the name, description and category with a letter avatar, filters by category, and searches names and descriptions as well as ids.
- **Breaking:** `abinest pack` requires `name`, `description`, a category from the list below, `icon.png` (PNG, up to 256 KiB), one to eight PNG or WebP screenshots of up to 2 MiB each under `screenshots/`, and an `engines.core` range that excludes hosts older than `0.2.0`. `abinest build` and `abinest watch` require none of these.
- Categories: `communication`, `meetings`, `project-management`, `time-tracking`, `productivity`, `knowledge`, `developer-tools`, `devops`, `hr`, `finance`, `customer-support`, `culture`, `other`.
- A `0.1.0` host treats a release that declares the new fields as incompatible.
- No database migration.
