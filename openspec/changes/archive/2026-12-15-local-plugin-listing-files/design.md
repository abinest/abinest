# Design

## Context

Listing files are served by `PluginListingFiles`, which always asks the registry client for a file path that the index lists. The list items get their URLs from `toListingUrls`, called by `resolveListing` in `plugins.service.ts`, and `resolveListing` drops the registry entry for a `LOCAL` plugin so that a local plugin cannot borrow the files of a registry plugin with the same id. The panel renders whatever URLs come back and needs no change. See proposal.md for why this leaves a plugin author without a preview.

The plugin folder is `join(config.pluginsDir, pluginId)`. It is often a symbolic link to a checkout, and the checkout already has the layout that `abinest pack` validates and the registry collects: `icon.png`, `screenshots/`, `CHANGELOG.md`.

## Goals / Non-Goals

**Goals:**
- Show a local plugin's own listing files with no extra setup.
- One definition of "which files does this folder offer", used by both the list and the file routes, so the two cannot disagree.
- Keep the checks the registry files get: type, size, no scriptable content.

**Non-Goals:**
- Pointing the registry setting at a local checkout or a path. The client stays tied to `api.github.com`.
- Listing files for a plugin that was installed from the registry. Those keep coming from the registry.
- Hot reload in the panel. A reload of the page is enough.
- Validating the listing like `abinest pack` does. A bad file is simply not shown.

## Decisions

**The install row decides the source, never the request.** `PluginListingFiles` reads the `PluginInstall` row for `:pluginId` (Prisma `findUnique`, only `source`). `LOCAL` means the folder is used and the registry is not asked. Anything else, including no row, keeps the current registry path. The folder path is built only from an id that has a row, and a row is created from a discovered folder name, so `..` or a separator cannot reach a path. Alternative: take the source from the registry catalog. Rejected, because a local plugin must work when the registry is down, and the catalog says nothing about local installs.

**One folder scan, shaped like the registry's `ListingFiles`.** A new `plugin-local-listing.ts` exports `scanLocalListing(folder)`, returning `{ version: "local", icon, screenshots, changelog }` with paths relative to the folder (`icon.png`, `screenshots/01.png`, `CHANGELOG.md`). It `lstat`s each candidate and keeps only regular files, lists `screenshots/` only when that is a real directory, skips names that start with a dot or do not end in `.png` or `.webp`, sorts by name and keeps 8. Because the result has the registry's shape, `toListingUrls` builds the URLs unchanged, with `?v=local`, and `PluginListingFiles.read` picks a path from it the same way it does from the catalog. Alternative: a second, separate local code path in the controller. Rejected, because the list and the routes would then each carry their own idea of what the folder offers.

**Local files are checked before they are read.** The registry client aborts a download past `maxBytes`. The local reader instead `lstat`s the file, rejects a non-regular file or one past the limit with `PLUGIN_DOWNLOAD_FAILED`, then reads it. Image type detection and the `text/plain` changelog response are shared with the registry path, so only the byte source differs.

**No-cache instead of a version in the URL.** Registry files are cached for a day and the URL changes with the listing version. A local author edits files without bumping a version, so the local response uses `Cache-Control: private, no-cache` and the URL carries the constant `local`. The list already does file system work for a local plugin, so an mtime in the URL would also work, but it adds a value to compute for no gain in a development feature. Alternative: ETag from mtime and size. Rejected for now, because the files are small and a full reload costs nothing.

**The list reads the folder only for `LOCAL` rows with a folder.** `toListItem` already `lstat`s the folder for the `present` flag. For a `LOCAL` row whose folder exists it also calls `scanLocalListing`, and passes the result to `resolveListing` in place of `entry?.listingFiles`. Text fields keep coming from `plugin.json` as they do today.

```mermaid
flowchart TD
  L[GET /plugins] --> I{install row source}
  I -- LOCAL and folder present --> S[scanLocalListing folder]
  S --> U[toListingUrls files, version local]
  I -- REGISTRY or none --> C[catalog listingFiles]
  C --> U2[toListingUrls files, listing version]
  F[GET /plugins/:id/listing/...] --> R{install row source}
  R -- LOCAL --> S2[scanLocalListing folder]
  S2 --> P[pick icon, screenshot N or changelog]
  P --> K[lstat, size limit, read]
  R -- other --> G[registry index, readFile on GitHub]
  K --> T[detect type, serve with no-cache]
  G --> T2[detect type, serve with max-age 86400]
```

## Risks / Trade-offs

- [The folder is read from the request path on every file route] → Only admins can call the routes, only three fixed names are read, symbolic links are refused, and the id must have an install row.
- [A screenshot is added or removed between the list and a file request, so positions shift] → The panel hides an image that fails to load, and the next list fetch fixes the URLs. Accepted for a development aid.
- [A symlinked plugin folder points at a checkout with a very large `screenshots/`] → Only `readdir` plus up to eight `lstat` calls on names that match, and the size limit applies before any read.
- [Reading the folder on every list request] → One `readdir` and a few `lstat` calls per local plugin; instances have few of them.
- [A local plugin's files stay uncached] → The cost is a re-request per page load of a few small files, which is the point.

## Migration Plan

No database or contract change. Deploys with the API. Rolling back restores the old behaviour, where a local plugin has no files.

## Manual verification

- With `PLUGINS_DIR` pointing at a checkout that has `icon.png` and `screenshots/`, the plugins page shows the icon and the detail page shows the screenshots.
- Replace `icon.png`, reload the page, and the new icon shows.
- Remove `icon.png` and the letter avatar returns.
- Stop the registry (no network or a wrong repository) and the local icon still shows.
