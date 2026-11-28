# Proposal

## Why

On iOS, focusing an input in the panel zooms the page, and the zoom often stays after the keyboard closes, leaving the layout shifted ([#18](https://github.com/abinest/abinest/issues/18)). iOS WebKit does this when the focused field's font size is below 16px, which Naive UI controls are.

## What Changes

- On iOS only, the panel adds `maximum-scale=1` to the viewport meta tag at application startup.
- iOS covers iPhone, iPad and iPod user agents, plus iPads that identify as Macintosh and report more than one touch point.
- The viewport tag in `apps/panel/index.html` stays as it is, and Android and desktop keep it unchanged at runtime.
- Font sizes do not change. Raising inputs to 16px on iOS was considered and rejected.
- Pinch zoom is required to keep working in Safari. This narrows the issue's "pinch zoom still works on iOS": other iOS browsers and in-app browsers built on `WKWebView` may enforce the scale limit and block pinch zoom. That is an accepted limitation.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `panel-shell`: adds a requirement for how the panel sets the viewport scale limit per platform.

## Impact

- `apps/panel` only: a small startup module, its call from `src/main.ts`, and unit tests under `test/lib`.
- No API, database, contract, dependency or configuration change.
- Plugin panel UI runs in the same document, so its inputs are covered without a plugin SDK change.
- No `abinest/docs` update: nothing that self-hosters or plugin developers configure or call changes.
- `@abinest/panel` is a versioned package, so the change needs a patch changeset.
