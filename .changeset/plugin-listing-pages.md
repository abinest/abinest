---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

The plugins page shows plugin icons, and each plugin has a detail page with screenshots, a changelog and its version history.

- The registry index may give each plugin a `listing` with the `version` it belongs to, an `icon`, up to eight `screenshots` and a `changelog`, all as paths under `listing/<pluginId>/` in the registry repository. A malformed `listing` is ignored; the plugin stays installable.
- `GET /api/v1/plugins`, and the install, update, enable and disable responses, add `iconUrl`, `screenshotUrls` and `changelogUrl` to `listing`. They are `null` or empty when the registry has no file.
- New admin-only routes `GET /api/v1/plugins/:pluginId/listing/icon`, `.../listing/screenshots/:position` and `.../listing/changelog` serve the files from the registry repository, so the registry can stay private. The API checks the image type and size first.
- The plugins page shows the icon, with the name's first letter as a fallback, and links each plugin to `/plugins/:pluginId`. The detail page shows the header with the same actions as the list, screenshots, the changelog, every release with its publish date, and a link to the repository.
- The changelog is Markdown. Raw HTML and images are shown as text, and only `http`, `https` and `mailto` links work.
- No database migration.
