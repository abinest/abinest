# Proposal

## Why

In the dark theme, iOS 26 Safari shows gray bands above and below the panel. The `:global([data-theme="dark"]) .presence-dot--*` selectors in `PresenceDot.vue` compile without the dot class, so `[data-theme=dark]{background:#6b6f76}` paints `<html>` gray. The panel also gives the page itself no theme background: the dark color comes only from the layout, which does not reach the areas around it.

## What Changes

- Fix the four dark presence dot selectors so they style only the dot. This also makes the intended dark dot colors apply; today dark mode shows the light ones.
- Give the document body the active component theme's background by mounting Naive UI's global style. It also applies the theme's text color and typography to the body, so text outside Naive UI components can look different.
- Declare the active theme as the document color scheme, so browser-drawn controls and scrollbars match it.
- The iOS viewport scale limit stays as it is. It is not the cause of the bands.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `panel-shell`: adds a requirement that the page behind the layouts follows the active theme.

## Impact

- `apps/panel`: `src/components/presence/PresenceDot.vue`, `src/App.vue`, `src/stores/theme.store.ts`, and a regression test.
- `@abinest/panel` needs a patch changeset.
- No API, database, contract, plugin SDK, or self-hosting change, so `abinest/docs` needs no update.
