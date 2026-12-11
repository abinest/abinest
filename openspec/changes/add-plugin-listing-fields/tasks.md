# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-plugin-listing-fields` from the latest `origin/main`. Verify: `git branch --show-current` prints that name.

## 2. Contracts

- [x] 2.1 Add `name`, `description` and `category` to `pluginManifestSchema`, and export `PLUGIN_CATEGORIES`, `PLUGIN_LISTING_LIMITS` and the PNG or WebP detection from `packages/contracts/src/plugins`. Verify: specs in `packages/contracts/test/plugins` cover valid and rejected fields, an unknown well-formed category and the image detection.
- [x] 2.2 Add the `0.2.0` core floor check to `engines.ts`. Verify: `engines.spec.ts` covers `^0.2.0`, `>=0.2.0`, `^0.1.0`, `*` and a compound range.
- [x] 2.3 Add the listing schema and the lenient read of `name`, `description` and `category` from a raw manifest. Verify: contract specs cover an unknown manifest field, an invalid single field and a non-object input.

## 3. API

- [ ] 3.1 Store the newest non-prerelease release's listing fields on the catalog entry in `plugin-registry.catalog.ts`. Verify: `plugin-registry.catalog.spec.ts` covers incompatible, unparsable and prerelease releases.
- [ ] 3.2 Add `listing` to `pluginListItemSchema` and return it from every list item in `PluginsService`, following the `LOCAL` and `REGISTRY` source rules without reading the installed manifest twice; update the panel test fixtures and `bruno/plugins/list.bru`. Verify: `plugins.service.spec.ts` and `plugins.http.spec.ts` cover the local, registry, registry unreachable and no-listing cases, and lint, typecheck and test pass for contracts, API and panel.

## 4. Panel

- [ ] 4.1 Add pure helpers for the entry title, avatar letter, category mapping and offered categories, and extend `filterPluginItems` with name, description and category. Verify: `node:test` specs in `apps/panel/test/lib`.
- [ ] 4.2 Add the category labels and the new search placeholder to the English and Turkish locales. Verify: panel typecheck and tests pass, and every category of `PLUGIN_CATEGORIES` has a label in both.
- [ ] 4.3 Show title, id, description, category and letter avatar in `PluginRow.vue`. Verify: a component test covers an entry with and without listing information.
- [ ] 4.4 Add the category filter to `PluginsView.vue`, including the reset when the selected category disappears. Verify: a component test covers the offered choices, an unknown category and the reset.

## 5. CLI

- [ ] 5.1 Add the listing checks and run them in `packPlugin` before the build. Verify: `pack.spec.ts` uses a fixture with a valid listing and covers each rejected item and the combined message.

## 6. Integration, changeset and docs

- [ ] 6.1 Add a changeset for contracts, API, panel and CLI that marks the new `abinest pack` requirements as breaking. Verify: the file exists in `.changeset/`.
- [ ] 6.2 Run lint, typecheck, tests and builds. Verify: `pnpm exec turbo run lint typecheck test build` passes.
- [ ] 6.3 In `abinest/docs`, update `plugins/manifest.md`, `plugins/packaging.md`, `reference/cli.md` and `self-hosting/features/plugins.md`. Verify: the pages are updated on a branch from `next` with a pull request, or an issue in `abinest/docs` lists them.

## 7. Pull request

- [ ] 7.1 Commit the remaining work, push the branch, and open a pull request against `main`. The description says "Part of #81"; the `add-plugin-listing-pages` folder stays out of it. Verify: the pull request exists.

## Workflow follow-up

- Manual check of the panel: a local plugin with listing fields and one without, in English and Turkish, light and dark, and at a narrow width.
- Manual check of `abinest pack` on a plugin with and without its listing items.
