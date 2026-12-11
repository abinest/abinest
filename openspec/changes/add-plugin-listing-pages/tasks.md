# Tasks

## 1. Branch

- [ ] 1.1 Create git branch `feat/add-plugin-listing-pages` from the latest `origin/main`, once `add-plugin-listing-fields` is merged and archived. Verify: `git branch --show-current` prints that name.

## 2. Registry index

- [ ] 2.1 Parse the optional `listing` in `registry-index.schema.ts` and filter unsafe paths in `plugin-registry.catalog.ts`. Verify: specs cover partial, malformed and escaping entries without losing the plugin's releases.

## 3. API

- [ ] 3.1 Let `PluginRegistryClient` read a file of the registry repository under a size limit. Verify: `plugin-registry.client.spec.ts` covers the token, redirects and the limit.
- [ ] 3.2 Add `iconUrl`, `screenshotUrls` and `changelogUrl` to the listing schema and fill them in every list item, empty for `LOCAL` installs; update the panel test fixtures. Verify: contract and service specs, and lint, typecheck and test pass for contracts, API and panel.
- [ ] 3.3 Add the icon, screenshot and changelog routes with `ServeFile` and the type and size checks, plus Bruno requests for them. Verify: HTTP specs cover roles, `404`, `502`, `503` and the response headers.

## 4. Panel

- [ ] 4.1 Move the plugin actions and the reload flag from `PluginsView.vue` into a composable used by both views. Verify: panel lint, typecheck and tests pass.
- [ ] 4.2 Add the icon with letter fallback and the detail link to `PluginRow.vue`. Verify: a component test covers an icon, a failed image and a missing icon.
- [ ] 4.3 Add the changelog renderer. Verify: specs cover raw HTML, images and link schemes.
- [ ] 4.4 Add the `plugin-detail` route and view with header, actions, screenshots, changelog, version history, publish date and repository link, select the Plugins destination on it, and add the English and Turkish strings. Verify: component tests cover the not-found, local, no-files and failed-changelog states.

## 5. Integration, changeset and docs

- [ ] 5.1 Add a changeset for contracts, API and panel. Verify: the file exists in `.changeset/`.
- [ ] 5.2 Run lint, typecheck, tests and builds. Verify: `pnpm exec turbo run lint typecheck test build` passes.
- [ ] 5.3 Comment on #82 with the `listing` format and limits. Verify: the comment exists.
- [ ] 5.4 In `abinest/docs`, update `plugins/publishing-to-registry.md` and `self-hosting/features/plugins.md`. Verify: the pages are updated on a branch from `next` with a pull request, or an issue in `abinest/docs` lists them.

## 6. Pull request

- [ ] 6.1 Commit the remaining work, push the branch, and open a pull request against `main` that closes #81. Verify: the pull request exists.

## Workflow follow-up

- Manual check with `plugins.registryRepo` pointing at a test repository with hand-written listing files: the list and detail page before and after installing.
- Manual check of the detail page in English and Turkish, light and dark, and at a narrow width.
