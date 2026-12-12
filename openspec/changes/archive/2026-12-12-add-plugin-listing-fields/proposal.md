# Proposal

## Why

The plugins page identifies a plugin by its id and version only, so an admin cannot tell what a plugin does before installing it. The manifest has no place for that information, and plugin releases cannot add it until the host and `abinest pack` accept the fields.

This is the first part of issue #81 (epic #80). It depends on nothing outside this repository and unblocks the listing releases of the plugins and the template (#83-#86). `add-plugin-listing-pages` follows with the icon, screenshots, changelog and detail page.

## What Changes

- `plugin.json` gains optional `name`, `description` and `category`.
- `GET /api/v1/plugins` and the other responses that return a list item add `listing` with those three fields, read from the newest stable registry release or from the installed manifest.
- The plugins page shows name, description, category and a letter avatar, filters by category, and searches name and description as well as the id.
- **BREAKING** for plugin authors who move to the new `@abinest/cli`: `abinest pack` requires `name`, `description`, a category from the fixed list, `icon.png`, at least one screenshot under `screenshots/`, and an `engines.core` range that excludes hosts older than `0.2.0`.

A `0.1.0` host treats a release with the new manifest fields as incompatible, because its manifest schema is strict.

No database change.

## Capabilities

### New Capabilities

- `plugin-listing`: The listing information a plugin carries, the category list, and how the host resolves it for each plugin.

### Modified Capabilities

- `plugins`: The manifest accepts the listing fields, and the list item gains `listing`.
- `plugin-marketplace`: The page shows listing information, searches it and filters by category.
- `plugin-archive`: `abinest pack` rejects a plugin with missing or invalid listing items.

## Impact

- `packages/contracts`: manifest and list item schemas, category list, listing limits.
- `apps/api`: plugin registry catalog and `PluginsService`.
- `apps/panel`: plugins page, row, filter helpers, English and Turkish locales.
- `packages/cli`: `pack` checks.
- `bruno/plugins`, a changeset, and pages in `abinest/docs` (#87).
