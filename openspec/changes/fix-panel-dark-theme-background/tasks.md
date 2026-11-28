# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/fix-panel-dark-theme-background` from the current HEAD. Verify with `git branch --show-current`, and verify that HEAD contains `apps/panel/src/lib/ios-viewport.ts`; if it does not, stop and tell the user the base is out of date.

## 1. Presence dot styles

- [x] 1.1 Add a test under `apps/panel/test/lib` that compiles the `PresenceDot.vue` style block with `vue/compiler-sfc` and asserts every compiled rule targets a presence dot class, including a dark rule for each of the four tones. Verify it fails against the current selectors.
- [x] 1.2 Wrap each of the four dark selectors in `apps/panel/src/components/presence/PresenceDot.vue` entirely in `:global()`. Verify the new test and panel lint, typecheck and tests pass through Turbo.

## 2. Page theme

- [x] 2.1 Mount `NGlobalStyle` inside `NConfigProvider` in `apps/panel/src/App.vue`. Verify panel lint, typecheck and tests pass through Turbo.
- [x] 2.2 Set the document root's `color-scheme` to the active mode in `apps/panel/src/stores/theme.store.ts`, with a test that covers the initial mode and a toggle. Verify panel lint, typecheck and tests pass through Turbo.

## 3. Release

- [x] 3.1 Add a patch changeset for `@abinest/panel` in `.changeset/` that describes the dark theme fixes for users. Verify the file names the package and the bump type.
- [x] 3.2 Build the panel through Turbo and verify the build succeeds and the CSS in `apps/panel/dist/assets` has no rule whose whole selector is `[data-theme=dark]`.

## 4. Pull request

- [x] 4.1 Commit the remaining work, push the branch, and open a pull request against `main`
