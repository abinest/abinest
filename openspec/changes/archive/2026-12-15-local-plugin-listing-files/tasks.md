# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/local-plugin-listing-files` from the latest `origin/main` and verify `git branch --show-current` prints it

## 2. Folder scan

- [x] 2.1 Add `apps/api/src/plugins/plugin-local-listing.ts` with `scanLocalListing(folder)` returning the registry's `ListingFiles` shape with `version` `local`: regular `icon.png` and `CHANGELOG.md`, and `.png` or `.webp` files of a real `screenshots/` directory, dot-files skipped, sorted by name, first 8. Verify with unit tests in `apps/api/test/plugins` that cover the folder with all files, ten screenshots, `.hidden.png` and `notes.txt`, a symlinked `icon.png`, a symlinked `screenshots/`, a missing folder, and a plugins directory entry that is itself a symbolic link to a checkout

## 3. List items

- [x] 3.1 In `plugins.service.ts`, make `toListItem` call `scanLocalListing` for a `LOCAL` row whose folder exists and pass the result to `resolveListing`, which feeds it to `toListingUrls` instead of the registry's files for `LOCAL`. Text fields keep coming from `plugin.json`. Verify with `plugins.service.spec.ts`: update the "local plugin that shares the id" test (still no registry URLs when the folder has no files) and add a test for a local plugin with an icon and two screenshots, whose URLs end in `?v=local`
- [x] 3.2 Verify `plugins.http.spec.ts` still passes for the list, install, update, enable and disable responses, and add a case where a local plugin's response carries its `iconUrl`

## 4. File routes

- [x] 4.1 Give `PluginListingFiles` the install table and the plugins directory. For a `LOCAL` row, resolve the file with `scanLocalListing`, `lstat` it, reject a non-regular file or one over the limit with `PLUGIN_DOWNLOAD_FAILED`, read it, and serve it with `private, no-cache`. Any other row, or none, keeps the registry path. The folder is built only from an id that has a row. Wire the new dependencies in `plugins.module.ts`. Verify with `plugin-listing.http.spec.ts`: local icon `200` with the registry client untouched and the registry failing, missing local icon `404`, SVG in `icon.png` `502`, oversized local screenshot `502`, `..%2Fsecrets` and an id without a row `404` with no file read, and the registry path still answering `max-age=86400`
- [ ] 4.2 Update `bruno/plugins/listing-icon.bru` and `listing-screenshot.bru` so the `cache-control` assertion accepts `private, no-cache` for a local plugin as well as `private, max-age=86400`. Verify against the running API with `hello-plugin` as a local plugin

## 5. Documentation and release notes

- [x] 5.1 Use the `check-docs-impact` skill, then update `abinest/docs` `plugins/packaging.md` (the "Listing items" section) to say that a plugin run from `PLUGINS_DIR` shows its own `icon.png`, `screenshots/` and `CHANGELOG.md` on the plugins page without a release, and that these files are never cached. Verify the docs build in `abinest/docs` succeeds and the page links resolve
- [x] 5.2 Add a changeset in `.changeset/` for `@abinest/api` describing the change, with "No database migration" as the last line like the neighbouring entries. Verify `pnpm changeset status` lists it

## 6. Verification

- [x] 6.1 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/api` and verify it passes, then `pnpm build` for the API and verify it succeeds

## 7. Pull request

- [x] 7.1 Commit the remaining work, push the branch, and open a pull request against `main`. Write the PR title and description in English
