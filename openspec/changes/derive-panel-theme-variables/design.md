# Design

## Context

See proposal.md for motivation. Current state that shapes the approach:

- `theme.store` writes `data-theme`, `color-scheme`, `--primary-color` and `--primary-color-text` to `:root` from a hand-written `PRIMARY_BY_MODE`. `App.vue` passes `darkTheme` or `undefined` to `NConfigProvider` and sets no overrides.
- Naive sets `--n-*` variables on each component's own element. Which ones depends on the component: `NLayout` sets `--n-color` and `--n-text-color` but not `--n-border-color`. `NLayoutSider` and `NCard` set `--n-border-color`. Nothing the panel sits in sets `--n-text-color-3`. Teleported content (popovers, modals, drawers) gets only the vars of its own Naive wrapper.
- Naive's surfaces are all `#fff` in light mode but differ in dark mode: body `rgb(16,16,20)`, card and sider `rgb(24,24,28)`, modal and drawer `rgb(44,44,50)`, popover and dropdown `rgb(72,72,78)`. A single variable cannot stand in for `--n-color` everywhere without changing dark mode.
- `NElement` names theme variables with lodash `kebabCase`: `textColor1` becomes `--text-color-1`, `buttonColor2Hover` becomes `--button-color-2-hover`. `lodash-es` is not a direct panel dependency.
- `test/lib/presence-dot-styles.spec.ts` asserts that `PresenceDot` has a `[data-theme="dark"]` rule per tone. Those rules go away in this change.
- `apps/panel/DESIGN.md` and `.impeccable/design-full.md` / `design.json` forbid `themeOverrides` and recommend reading `--n-*` variables "already exposed on the relevant Naive component".

## Goals / Non-Goals

**Goals:**
- One source for every theme value a panel style reads: Naive's `common` object for the active mode, exposed on `:root`.
- Guard the result with tests so `--n-*` reads and copied Naive colors do not come back.

**Non-Goals:**
- `themeOverrides` wiring and derived primary shades (deferred; see proposal Non-goals).
- Publishing the `:root` variables as a plugin SDK contract.

## Decisions

### Token flow

```mermaid
flowchart LR
  mode[theme.store mode] --> tokens["tokens = { ...lightTheme.common | darkTheme.common, ...overrides }"]
  mode --> provider["App.vue NConfigProvider :theme"]
  tokens --> root[":root --primary-color, --text-color-1, --card-color, --base-color, ..."]
  root --> css[panel CSS]
```

- `theme.store` exports a pure `themeTokens(mode)` that returns `{ ...(mode === "dark" ? darkTheme : lightTheme).common, ...THEME_TOKEN_OVERRIDES }`, where `THEME_TOKEN_OVERRIDES` is an empty frozen object typed as `Partial<ThemeCommonVars>`. The store exposes `tokens` as a computed of `mode`.
- The existing immediate `watch(mode)` sets `data-theme` and `color-scheme` on the root element and rewrites a single `<style id="theme-tokens">` in `<head>` with one `:root` rule holding a `--<kebab>` declaration per token, skipping the `name` key. Because the store is created in `App.vue` setup, the variables are on `:root` before the first render, and teleported content reads them.
- Alternative rejected: `root.style.setProperty` per token. It puts about 100 declarations in the `<html>` style attribute, which buries the element in DevTools. Token values are Naive constants. If an override ever takes a user-supplied value, validate it before it reaches the stylesheet text.
- `App.vue` keeps passing only `theme`. Both derive from the same `mode`, so they cannot disagree.
- Alternative rejected: `useThemeVars()` per component. It works only below `NConfigProvider`, runs after mount, and spreads theme reads across components.

### Variable naming

A small local `toCssVariableName(key)` inserts `-` at lower-to-upper, letter-to-digit and digit-to-letter boundaries and lowercases. That matches lodash `kebabCase` for every key in `common` (camelCase plus trailing digits). A unit test pins `textColor1`, `buttonColor2Hover`, `primaryColorSuppl` and `boxShadow2`.
Alternative rejected: adding `lodash-es` as a direct dependency for one function.

### Surface colors

A style that needs a surface color reads one fixed token, chosen for where it normally sits:

| Style | Token |
|---|---|
| Directory sheet, search field, tree monogram, account menu trigger | `--card-color` |
| Presence dot ring | `--card-color` |
| Room header avatar stack rings | `--body-color` |
| Account menu panel and theme switch, suggestion lists | `--popover-color` |
| Avatar crop stage | `--modal-color` |

Alternative rejected: a panel-owned `--surface-color` alias that every popover, modal, drawer, card and table sets for its descendants. It would match each surface exactly in dark mode, but it adds a rule to every host and one to remember for every new one, for a difference visible only as a 1.5px ring and the narrow-screen drawer tone.

### `--n-*` mapping

Every read maps by what the Naive ancestor actually resolves today:

| Read | Replacement |
|---|---|
| `--n-color` | the fixed token of the surface (see above) |
| `--n-text-color` (layout, sider, card, popover all resolve `textColor2`) | `--text-color-2` |
| `--n-text-color-3` | `--text-color-3` |
| `--n-border-color` (card and sider resolve `dividerColor`; layout resolves nothing) | `--divider-color` |
| `--n-border-radius` | `--border-radius` |
| `--n-action-color` | `--action-color` |

Two reads do not follow the ancestor. On `NAvatar`, `--n-color` is the avatar's own fill, so the overflow avatar ring reads `--body-color`. Inside a modal, `NCard` keeps `--n-color` at the card color while painting the modal color, so the avatar crop stage moves to `--modal-color`.

A scoped rule does not reach the root of a teleported modal card, so the `.shell-spotlight` background, header padding and header and footer border rules in `ShellSpotlightSearch` never matched. They are deleted, and the spotlight keeps the standard modal appearance it already had.

Writing a `--n-*` variable to configure a Naive component (`--n-body-padding` in `AppLayout`, the overlay button colors in `AttachmentFileChip`) is not a read and stays allowed.

### Fixed colors

- Directory unread badge: `background: var(--primary-color-pressed); color: var(--base-color)`, one rule for both modes. The `[data-theme="dark"]` override is removed.
- Mention inbox badge: `background: var(--error-color); color: var(--base-color)`.
- `PresenceDot`: available `--success-color`, away `--warning-color`, busy `--error-color`, offline `--text-color-3`. All four `[data-theme="dark"]` rules go away. `--text-color-3` is translucent in dark mode and the dot sits on an avatar, so the offline dot paints it as a gradient layer over `--card-color` to stay opaque.
- Mention and command suggestion lists: border `--border-color`, background `--popover-color`, text `--text-color-1`, shadow `--box-shadow-2`. The `isDark` store read and the `--dark` modifier classes are removed.
- `useThemeVars()` consumers: `EntryShell` uses `--text-color-base`, `--body-color`, `--divider-color`. `CallTile` uses `--card-color`. `CallBar` uses `--box-shadow-2`. `IncomingCallDialog` uses `--box-shadow-3`.

### Component styles

`directory.css` and `user-menu.css` are deleted and their rules move into the components. `<style>` below means a block without `scoped`.

| Rules | Move to |
|---|---|
| `.directory-unread` | `DirectoryUnreadCount`, scoped |
| `.directory-action*`, `.directory-spinner` and its keyframes | `DirectoryAction`, `<style>` (`--open` is set by other components) |
| `.directory-row*`, `.directory-glyph`, `.directory-label`, `.directory-state-glyph`, `.directory-drag-handle`, `.directory-sr-only` | `DirectoryRoomRow`, `<style>` (`DirectoryTree` renders them too) |
| `--dir-*` properties, including the coarse pointer values | `AppDirectory`, `<style>` |
| `--menu-*` properties, `.user-menu-row`, `.user-menu-glyph`, `.user-menu-row-label`, `.user-menu-spinner` and its keyframes | `UserMenuPanel`, `<style>` (its child components use them) |
| Dark selected theme segment | `UserMenuThemeSwitch`, scoped |

Media queries move with the rules they change, and the remaining comments move with their rules. Rendering stays the same.

Alternatives rejected: copying the shared rules into each scoped block (duplication), and extracting a new shared row component (a larger refactor than moving styles).

`code-highlight.css` stays global: the editor, `CodeBlockView` and the message HTML rendered with `v-html` share its classes. `style.css` is the document sheet.

### Local color aliases

The directory and the account menu no longer derive their own color roles. Each use reads a theme variable:

| Alias | Replacement |
|---|---|
| `ink`, `ink-soft`, `--trigger-ink` | `--text-color-2` |
| `ink-muted` and the muted trigger mixes | `--text-color-3` |
| `line` | `--divider-color` |
| `hover`, `menu-track` | `--hover-color` |
| `pressed` | `--pressed-color` |
| `dir-surface` | `--card-color` |
| `active` | `color-mix` of `--primary-color` at 14%, written where used |

One-off mixes of the text color (scrollbars, hover borders, the open trigger, the dark theme segment) keep their percentages over `--text-color-2`. The size properties (`--dir-row-height`, `--dir-action-size`, `--dir-radius`, `--menu-row-height`, `--menu-segment-height`) stay: the theme has no equal values and they scale for coarse pointers in one place.

Alternative rejected for `dir-surface`: `--action-color`. It is translucent in dark mode, and rows would show through the sticky project header.

### Inherited color mixes

Neutral colors derived from the inherited text color read a theme variable chosen by role:

| Role | Uses | Token |
|---|---|---|
| Box outline | message field, pending composer, attachment chip, code block, code language label | `--border-color` |
| Separator inside a box | message field header, context and toolbar, pending toolbar, code block header | `--divider-color` |
| Row hover and neutral fill | mention inbox row, ended call icon, attachment thumbnail, code block header | `--hover-color` |
| Code block surface | code block | `--action-color` |
| Inline chip | code language label, editor mention and plugin embed | `--code-color` |
| Muted text | suggestion list meta, editor placeholder, code language label | `--text-color-3` |

`MessageQuoteBar` reads `--primary-color` without the `currentColor` fallback, which can no longer apply.

The call record icon in `SystemMessageRow` keeps its mix: `NText` gives the element the record's status tone, and the fill is a tint of that tone. A single neutral token would lose it. `background: currentColor` on the live call dot is not a mix and stays.

Alternative rejected: `--placeholder-color` for the editor placeholder. It is what `NInput` uses, but it is much fainter than today's placeholder.

### Guard tests

- `theme-store.test.ts` (vitest): for both modes, `--primary-color`, `--divider-color`, `--text-color-1`, `--card-color` and `--base-color` on `:root` equal `lightTheme.common` / `darkTheme.common`, and they change after `toggle()` with no reload. Naming cases for `toCssVariableName`.
- `test/lib/theme-variables.spec.ts` (node test): scans `src/**/*.{vue,css}` and fails on `var(--n-`, `--primary-color-text`, `useThemeVars`, and any color string value from either `common` object. Values and source lines are normalized before matching: lowercase, 3-digit hex expanded, then whitespace removed. Expanding first matters, so `#000 18%` is still read as `#000000`. `code-highlight.css` is allowed because its GitHub palette does not collide with Naive values. It also fails on a `var()` name that is neither a theme variable nor declared in the scanned files, because such a style is dropped without any lint or test error. `.ts` files are not scanned: canvas drawing needs literal colors.
- `presence-dot-styles.spec.ts`: drop "has a dark rule for each tone". Keep "keeps every rule on the dot". Add a check that each tone's background reads a theme variable.

### Design rules

`DESIGN.md` and `.impeccable/design-full.md` / `design.json` rule text changes:
- Theme Authority Rule: Naive's default themes stay the only palette. The panel mirrors their `common` tokens on `:root` and does not copy values by hand. `themeOverrides` stays out.
- Accent Bridge Rule becomes a Theme Variable Rule: panel CSS reads `:root` theme variables, never `--n-*`, and mixes no neutral lines or fills from `currentColor`.
- The "Do" line that recommends `--n-*` variables changes to point to `:root` variables.
- Statements this change makes wrong are corrected: the sidebar neutral, presence colors, the offline swatch, the alert count, and the call bar and suggestion list shadows.
Mock preview CSS in `design.json` is left alone.

## Risks / Trade-offs

- [Visible changes in rooms and calls: newly drawn dividers and muted labels] → Called out in the proposal. The CSS already intended them.
- [Directory unread badge in light mode is slightly darker than before] → Accepted for contrast. Noted in the proposal.
- [In dark mode a fixed surface token does not match every host: the presence ring on popovers and modals, the directory in the narrow-screen drawer] → Accepted. Light mode is unaffected because all surfaces are white.
- [A nested `NConfigProvider` with its own theme would disagree with `:root`] → The panel has one provider. The guard test does not cover this. Add a note in the store if a nested provider is ever introduced.
- [Moving rules changes their load order, and a rule moved into a scoped block gains specificity] → Only the unread count and the dark theme segment become scoped. No other rule targets the unread count, and the dark segment rule stays more specific than the component pressed rule it must override. Check the directory and account menu by eye.
- [`:root` gains about 100 custom properties] → Negligible cost. They are set once per theme change.
- [Variable naming drifts from Naive's if a future `common` key uses a pattern the local helper splits differently] → The naming test pins today's patterns. A new key that fails it surfaces in CI on the Naive upgrade.

## Manual verification

- Light mode: directory (sider and narrow-screen drawer), account menu, notification popover and new chat dialog look as before. The exception is the unread badge, which is slightly darker.
- Dark mode: directory surfaces match the sider (wide) and are one step darker than the drawer (narrow). The account menu matches its popover. Presence dot rings match the sidebar and are darker than popovers and modals. The unread badge has black text on a green background. The mention badge is light red with black text.
- Room header and call view show a thin divider in both modes. "Edited" and "reply" labels are muted.
- Mention (`@`) and command (`/`) suggestion lists look like Naive popovers in both modes.
- Switching the theme from the account menu updates all of the above without a reload.
