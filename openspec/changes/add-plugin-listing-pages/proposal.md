# Proposal

## Why

A name and a description do not show what a plugin looks like or what a new release changes. The registry repository can be private, so the panel cannot load a plugin's icon, screenshots or changelog from it directly.

This is the second part of issue #81 (epic #80) and builds on `add-plugin-listing-fields`, which has to be implemented and archived first. It also fixes the `listing` format of the registry index that #82 produces. The files appear on a real instance only after #82 has shipped; until then every plugin is shown without them.

## What Changes

- The host reads an optional `listing` of icon, screenshots and changelog for each plugin in the registry index.
- The API serves those files to admins from the registry repository, after checking their type and size.
- The list item's `listing` gains the file URLs.
- The plugins page shows the icon and links each entry to a new admin-only detail page with screenshots, changelog, version history, publish date, repository link and the same actions as the list.

No database change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugin-listing`: Listing files in the registry index, their URLs on the list item, and how the API serves them.
- `plugin-marketplace`: Icons in the list and the plugin detail page.

## Impact

- `packages/contracts`: list item schema.
- `apps/api`: registry index schema, registry client, catalog, plugins controller and service.
- `apps/panel`: router, account menu, plugins page, a new detail view, changelog renderer, English and Turkish locales.
- `bruno/plugins`, a changeset, and pages in `abinest/docs` (#87).
- `abinest/plugin-registry` (#82) has to write the format defined here.
