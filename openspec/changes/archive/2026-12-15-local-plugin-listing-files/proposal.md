# Proposal

## Why

A plugin author cannot see the listing of a plugin they are developing. The icon, the screenshots and the changelog are shown only for plugins that the registry lists, and the host reads them only from the registry repository on GitHub. A plugin run from `PLUGINS_DIR` has `source` `LOCAL`, so its list item carries no file URLs, even though `icon.png`, `screenshots/` and `CHANGELOG.md` sit in its own folder. The author has to publish a release and wait for the registry to index it before they can check how the listing looks.

## What Changes

- A plugin with `source` `LOCAL` gets `iconUrl`, `screenshotUrls` and `changelogUrl` when its folder under `PLUGINS_DIR` holds `icon.png`, `screenshots/` or `CHANGELOG.md`.
- The existing `GET /api/v1/plugins/:pluginId/listing/icon`, `/listing/screenshots/:position` and `/listing/changelog` routes serve those files from the plugin folder for a `LOCAL` plugin. The registry is not consulted for it, so the files also work while the registry is unreachable.
- The files follow the same layout and checks as the ones the registry collects and `abinest pack` validates: `icon.png` as PNG up to 256 KiB, up to 8 `.png` or `.webp` screenshots of up to 2 MiB taken in name order, `CHANGELOG.md` up to 256 KiB, regular files only.
- A local file is served with `Cache-Control: private, no-cache` and a URL that does not change with the plugin version, so an edited icon shows after a reload instead of after a day.
- A plugin installed from the registry, or not installed, is unchanged. The panel is unchanged, because it only renders the URLs the API returns.
- No database migration and no change to `@abinest/contracts`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugin-listing`: a `LOCAL` plugin takes its icon, screenshots and changelog from its own folder instead of having none, the file routes read from that folder for it, and its files are cached differently.
- `plugin-marketplace`: the detail page scenario for a local plugin no longer says that it never shows images.

## Impact

- `apps/api/src/plugins`: `plugin-listing-files.ts` (second source, the plugin folder), `plugin-registry.catalog.ts` (URL builder takes the local version marker), `plugins.service.ts` (`resolveListing` and `toListItem` read the folder for `LOCAL`), `plugins.module.ts` (the file service needs the install table and the plugins directory).
- Tests in `apps/api/test/plugins` for the list item and the file routes, and the Bruno requests `bruno/plugins/listing-icon.bru` and `listing-screenshot.bru`, whose cache header assertion is `private, max-age=86400`.
- Documentation: the plugin packaging page in `abinest/docs` should say that a local plugin shows its own files. A changeset for `@abinest/api`.
