# Design

## Context

See proposal.md for the problem. The relevant current state:

- Vue's scoped style compiler replaces the whole selector with the argument of `:global()`, dropping anything after it. The four dark rules in `PresenceDot.vue` therefore all compile to `[data-theme="dark"]`, and the last one wins. The theme store sets `data-theme` on `<html>`.
- Every other `:global()` use in the panel wraps its whole selector.
- `App.vue` has `NConfigProvider` but no `NGlobalStyle`, and `style.css` sets only sizes and margins. The layouts are absolutely positioned and paint their own background.

Evidence from an iPhone running Safari 26 over Web Inspector: the computed `<html>` background was `rgb(107, 111, 118)` (`#6b6f76`) and the body had none. Deleting the leaked rule, setting the body background to `#101014` and setting `color-scheme: dark` removed the gray bands. The three were applied together, so the test does not show how much each one contributes.

## Goals / Non-Goals

**Goals:**
- Match the bands to the active theme, using the theme's own colors.
- Catch the selector leak with an automated test.

**Non-Goals:**
- Drawing the layout into the safe areas (`viewport-fit=cover` and inset padding).
- A themed background before the app script runs.
- A `theme-color` meta tag.
- Changing the iOS viewport scale limit.

## Decisions

### Wrap the whole selector in `:global()`
Each rule becomes `:global([data-theme="dark"] .presence-dot--<tone>)`. The class names are specific to this component, so losing the scope attribute is acceptable. Two alternatives were rejected: `:global([data-theme="dark"]) .x` is the broken form, and a second unscoped `<style>` block adds structure for the same output.

### Mount `NGlobalStyle` for the body background
It goes inside `NConfigProvider`, reads the merged theme, and updates the body when the theme changes. Hard-coded colors in `style.css` were rejected because they duplicate the component theme's values, and the shell spec requires the default themes.

`<html>` gets no background of its own, so the browser uses the body's for the whole canvas.

### Set `color-scheme` from the theme store
The store already writes `data-theme` and the primary color to `<html>`; it also writes `style.colorScheme`. A `color-scheme` meta tag was rejected because it cannot follow a theme chosen in the panel.

### Test the compiled selectors
The bug is invisible in the source and only appears in compiled CSS. The test compiles the `PresenceDot.vue` style block with `vue/compiler-sfc` and asserts that every rule still targets a presence dot class. A DOM style assertion was rejected because component tests do not apply compiled scoped styles.

## Risks / Trade-offs

- [`NGlobalStyle` also sets the body's text color, font family, font size and line height] → Accepted. These are the theme's own values. Plain text outside Naive UI components, including plugin UI and popups appended to the body, can change size or font; see Manual verification.
- [Dark presence dots change color once their rules apply] → Intended: these are the colors the component already declares.
- [Safari did not always repaint the bands when styles changed from the console] → Confirm on a deployed build with a fresh page load. A theme switch may need a navigation before Safari updates the bands.

## Manual verification

On an iPhone with Safari 26, against a build that contains the change:

- Dark theme: the areas above and below the page match the panel background on the login screen, a room and the call view.
- Light theme: the same areas are white.
- Switch the theme in the account menu and check the areas again, after a navigation if needed.
- Dark theme: presence dots use the lighter dark-theme colors.
- On desktop, check plain text on the login, room and settings screens, the mention popup and a plugin panel for unwanted typography changes.
