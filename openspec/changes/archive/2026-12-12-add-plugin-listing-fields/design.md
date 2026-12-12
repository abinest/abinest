# Design

## Context

- `pluginManifestSchema` in `packages/contracts` is strict and is shared by the host and the CLI.
- `buildCatalog` parses each release manifest with it. A release that fails to parse keeps no manifest at all, only the raw value in `source`.
- `PluginsService` builds list items in `list`, `install`, `update` and `setEnabled`. `installState` already reads the installed manifest through `host.find`.
- The registry indexer copies release manifests verbatim, so the new fields reach the index without any registry change.
- `PluginRow.vue` already draws a letter avatar, from the plugin id.

## Goals / Non-Goals

**Goals:** the three manifest fields from author to plugins page, and the `abinest pack` checks that keep published plugins complete.

**Non-Goals:** serving the icon, screenshots or changelog, and the detail page (`add-plugin-listing-pages`). The template and plugin repositories (#83-#86). Using the plugin icon for the bot user's avatar.

## Decisions

### Listing is resolved by the host, not the panel

The item gains `listing: { name, description, category }`. The source rules depend on `install.source` and on raw release manifests the panel never receives, so the panel only displays the result. `category` is sent as stored. Mapping an unknown value to Other is presentation and stays in the panel.

`listing` is an object so that `add-plugin-listing-pages` can add file URLs to it.

### Lenient read, separate from the manifest schema

A second schema picks `name`, `description` and `category` from a raw manifest, each with its own fallback to null. It reuses the field rules of the manifest schema, so the limits are defined once. `buildCatalog` applies it to the newest non-prerelease release and stores the result on the catalog entry. `toRegistryEntry` keeps dropping it from `registry`.

The alternative, reading the already parsed `manifest`, would lose the name of any release that adds a manifest field this host does not know.

### Limits and the category list live in contracts

`PLUGIN_CATEGORIES` and `PLUGIN_LISTING_LIMITS` (name 80, description 200, icon 256 KiB, screenshot 2 MiB, 8 screenshots, changelog 256 KiB) are exported from `packages/contracts`, with an image type check over the first bytes of a file. The CLI uses them now and the API uses the same ones in the next change. The registry (#82) has to copy the numbers.

The schema constrains `category` by pattern only. `abinest pack` is the one place that checks the fixed list.

### Pack checks before it builds

A new module in `packages/cli` collects every problem and throws one `PluginBuildError`. `packPlugin` calls it after loading the manifest and before the build, so an author does not wait for a bundle to learn that a file is missing. The core range check sits next to the other range checks in `@abinest/contracts/plugin-engines`, which already depends on `semver`.

## Risks / Trade-offs

- The API version is `0.1.0` until the release bump, so a development host rejects a plugin that declares `^0.2.0`. → Manual checks use a local plugin that declares the fields with a `^0.1.0` range, which the host accepts.
- A plugin that declares `^0.1.0` does not satisfy `0.2.0`, so the published `0.1.0` releases show as incompatible once the host is bumped. → #84 and #85 publish new releases.
- The plugin template runs `pack` in CI. It pins `@abinest/cli` `^0.1.0` and is not affected until #83 raises it, which has to add the listing items in the same change.

## Migration Plan

No database or configuration change. The API and panel ship in one release, so the added `listing` key needs no compatibility handling.
