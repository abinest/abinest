# Design

## Context

- `add-plugin-listing-fields` adds `listing` with name, description and category to the list item, and the limits and image type check to contracts.
- `PluginRegistryClient` is the only code that knows the registry token. Its `download` follows redirects by hand so the token stays on `api.github.com`.
- The registry index schema passes unknown keys through, so adding `listing` breaks no existing host.
- Panel images are loaded by URL with the session cookie, and `ServeFile` sets the headers for every route that streams bytes.
- The `ext/:pluginId/*path` gateway owns plugin-defined routes, so `plugins/:pluginId/...` paths belong to the host. `PluginUiController` already serves `plugins/ui` and `plugins/room-types`.

## Goals / Non-Goals

**Goals:** the files of the newest stable release in the panel, and a detail page that can be used before installation.

**Non-Goals:** producing the files (#82). Listing files for local plugins or from an installed archive. Screenshots or changelogs of older releases. Server-side caching of file bytes.

## Decisions

### Flow

```mermaid
sequenceDiagram
    participant P as Panel
    participant A as API
    participant G as GitHub (registry repo)
    P->>A: GET /plugins
    A->>G: index.json (cached)
    A-->>P: items with listing URLs
    P->>A: GET /plugins/:id/listing/icon
    A->>A: path from the cached index, validated
    A->>G: contents/listing/<id>/icon.png
    A->>A: size and type check
    A-->>P: bytes, nosniff, private cache
```

### File URLs on the list item, no detail endpoint

The detail page takes everything but the file bytes from the list query it shares with the plugins page. A `GET /plugins/:pluginId` returning one item was rejected: it duplicates the list, and registered before `PluginUiController` it would shadow `plugins/ui` and `plugins/room-types`, both of which are valid plugin ids.

The request never carries a path. The API looks the file up in the index by plugin id and kind, so a caller cannot read other files of the registry repository.

### Reading from the registry repository

The client reads `GET /repos/{registryRepo}/contents/{path}` with `Accept: application/vnd.github.raw+json`, through the same redirect and size-limited loop as asset downloads, which takes the `Accept` value as a parameter.

### Browser cache only

URLs carry `?v=<listing.version>` and responses are `private, max-age=86400`. A server cache would need a size bound, since a few plugins with 2 MiB screenshots add up, and there are few admins.

### Index parsing

`listing` is parsed by its own schema with a fallback to absent, and paths are filtered in `buildCatalog`, where the plugin id is known. A bad entry from the registry therefore costs only that plugin's files.

### Panel

The mutations, busy and error state of `PluginsView.vue` move to a composable used by both views, with the reload flag held at module scope so it survives navigation. The changelog gets its own `markdown-it` instance with `html: false`, the image rule disabled and output through `DOMPurify`. The message renderer is not reused because it disables headings and handles mention tokens.

## Risks / Trade-offs

- A full registry rebuild can change files without changing `version`. → Browsers show the old file for at most a day.
- Anonymous GitHub access is limited to 60 requests an hour, and each uncached image is one request. → A failed image falls back to the letter avatar, and `plugins.registryToken` raises the limit.
- #82 is not built, so the format is only exercised by fixtures. → #82 implements against this change's spec. A manual check uses a test registry repository with hand-written listing files.

## Migration Plan

No database or configuration change. Without `listing` in the index the pages show every plugin with a letter avatar, so the host can ship before the registry does.
