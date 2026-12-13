# @abinest/cli

## 0.2.0

### Minor Changes

- 2efd3fc: Plugins have a name, a description and a category, and the plugins page shows them.

  - `plugin.json` accepts optional `name` (up to 80 characters), `description` (up to 200) and `category`.
  - `GET /api/v1/plugins`, and the install, update, enable and disable responses, add `listing` with those three fields. They come from the newest stable registry release or from the installed `plugin.json`.
  - The plugins page shows the name, description and category with a letter avatar, filters by category, and searches names and descriptions as well as ids.
  - **Breaking:** `abinest pack` requires `name`, `description`, a category from the list below, `icon.png` (PNG, up to 256 KiB), one to eight PNG or WebP screenshots of up to 2 MiB each under `screenshots/`, and an `engines.core` range that excludes hosts older than `0.2.0`. `abinest build` and `abinest watch` require none of these.
  - Categories: `communication`, `meetings`, `project-management`, `time-tracking`, `productivity`, `knowledge`, `developer-tools`, `devops`, `hr`, `finance`, `customer-support`, `culture`, `other`.
  - A `0.1.0` host treats a release that declares the new fields as incompatible.
  - No database migration.

### Patch Changes

- 4dbff05: `abinest create` now gives a plugin that opts into OpenSpec the template's own `openspec/config.yaml`, with the shared project rules, instead of the empty default that `openspec init` writes. Declining OpenSpec still leaves no `openspec/` folder.
- dbbbc53: Upgrade `tar` to 8, which fixes the known vulnerabilities in the version used to pack, download and unpack plugin archives.
- Updated dependencies [59965a7]
- Updated dependencies [da02162]
- Updated dependencies [8858baa]
- Updated dependencies [e92eab0]
- Updated dependencies [0cb50b8]
- Updated dependencies [a4898a1]
- Updated dependencies [d6925bc]
- Updated dependencies [66938e1]
- Updated dependencies [761ecc8]
- Updated dependencies [a7d659a]
- Updated dependencies [dd8a040]
- Updated dependencies [a4661b8]
- Updated dependencies [c892d9c]
- Updated dependencies [2efd3fc]
- Updated dependencies [65677af]
- Updated dependencies [610425f]
- Updated dependencies [352414c]
- Updated dependencies [fcdb906]
- Updated dependencies [c69f555]
- Updated dependencies [88ce914]
- Updated dependencies [da02162]
- Updated dependencies [7ea45ab]
  - @abinest/contracts@0.2.0
  - @abinest/logger@0.2.0

## 0.1.0

- Initial release.
