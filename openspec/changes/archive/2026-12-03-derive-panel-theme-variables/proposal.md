# Proposal

## Why

Panel styles get theme colors from three places that drift from Naive UI: hand-copied Naive values (`PRIMARY_BY_MODE`, presence colors, suggestion list palettes), component-private `--n-*` variables whose meaning depends on the nearest Naive ancestor, and fixed colors. The result is wrong colors in dark mode (`#fff` fallbacks, `#004a34` badge text, a light-only mention badge) and styles that silently do nothing: `NLayout` does not set `--n-border-color` or `--n-text-color-3`, so the room header and call view dividers are never drawn and "muted" labels are not muted. Tracks issue #54.

## What Changes

- `theme.store` builds one `tokens` object per mode by spreading `lightTheme.common` or `darkTheme.common` from `naive-ui` with an empty override object, and writes every token to `:root` as a kebab-case CSS variable (`primaryColor` -> `--primary-color`, `textColor1` -> `--text-color-1`), matching `NElement` naming. Values are imported, never copied.
- Remove `PRIMARY_BY_MODE` and `--primary-color-text`. Text on primary and error surfaces uses `--base-color`.
- Each style that needs a surface color reads one fixed token for the surface it normally sits on: `--card-color` for the directory, the account menu trigger and the presence dot ring, `--body-color` for the room header avatar rings, `--popover-color` and `--modal-color` inside popovers and modals.
- Replace all 42 `var(--n-*)` references and every hardcoded color fallback in panel styles with `:root` variables.
- Replace hand-copied Naive colors that the issue's acceptance criteria cover: presence dot colors (`--success-color`, `--warning-color`, `--error-color`, `--text-color-disabled`), the mention and command suggestion list palettes and their `--dark` modifiers, and the mention inbox badge.
- Move the four `useThemeVars()` consumers (`EntryShell`, `CallTile`, `CallBar`, `IncomingCallDialog`) to `:root` variables so every panel style has one source.
- Move the rules of `directory.css` and `user-menu.css` into the components that render their classes and delete both files. No visual change. This goes beyond issue #54 and touches the same styles. `code-highlight.css` and `style.css` stay.
- Replace the neutral borders, fills and muted text mixed from `currentColor` with theme variables, and drop the `currentColor` fallback in `MessageQuoteBar`. The status tint of the call record icon stays. This goes beyond issue #54.
- Update the Theme Authority and Accent Bridge rules in `apps/panel/DESIGN.md` and its `.impeccable` sidecar, which today recommend `--n-*` variables.

### Visible changes

- Room header and call view dividers, written to use a border, now render in `--divider-color`. The room header meta separator and the message "edited" and "reply" labels render in `--text-color-3`.
- Other styles that never resolved now apply: the divider above the roster drawer list, the directory call banner divider in the narrow-screen drawer, and the muted archive icon in the spotlight results.
- The room header "+N" overflow avatar gets a body-colored ring like the other stacked faces, in both modes. Before, the ring took the avatar's own fill color.
- In dark mode the directory in the narrow-screen drawer takes the card color, one step darker than the drawer, and the presence dot ring is the card color on every surface, so on popovers and modals it is darker than the surface around it. Accepted to keep one fixed token per style.
- In dark mode the avatar crop stage matches its modal instead of the darker card color.
- The directory and account menu use theme text, line, hover and pressed colors instead of their own mixes. The sidebar loses its faint tint and takes the card color, row text is slightly darker, and in dark mode a pressed or open control is dimmer than a hovered one, as in Naive. This deviates from the issue's "looks the same in light mode" criterion.
- The offline presence dot uses the theme's muted text color: a slightly darker grey than before in light mode and a lighter one in dark mode. The other three presence colors are unchanged.
- The mention and command suggestion lists use the theme popover shadow instead of their own.
- The directory unread badge uses `--primary-color-pressed` with `--base-color` text in both modes. In light mode this is `#0c7a43` instead of about `rgb(20, 131, 72)`, slightly darker than before, with higher contrast (about 5.3:1). This is a deliberate deviation from the issue's "looks the same in light mode" criterion, which cannot be met without mixing in `#000`.
- In dark mode, panel surfaces, borders and text use theme values instead of light fallbacks. The suggestion lists use the popover surface (`rgb(72, 72, 78)` in dark) instead of a copied body color.
- The message field, code blocks, attachment chips, suggestion meta and editor mentions use theme borders, fills and muted text instead of mixes of the text color. In light mode, mention chips and separators are fainter. In dark mode, box outlines are brighter.

### Non-goals

- Passing `tokens` to `NConfigProvider` as `themeOverrides.common`. With an empty override object it changes nothing, and the panel design rules forbid `themeOverrides`. It is deferred to the change that adds a configurable brand color, together with deriving `primaryColorHover`, `primaryColorPressed` and `primaryColorSuppl`.
- The GitHub syntax palette in `code-highlight.css`, the always-dark image overlay in `AttachmentFileChip`, the canvas fill in `avatar-crop.ts`, and neutral `rgb(0 0 0 / x)` shadows that do not copy a Naive value.
- Preview CSS in `.impeccable/design.json` component mocks.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `panel-shell`: add a requirement that panel styles take theme colors only from document-level theme variables derived from the active component theme, never from component-private `--n-*` variables or fixed colors, and that those variables update with the theme without a reload.

## Impact

- `apps/panel/src/stores/theme.store.ts` and `apps/panel/test/components/theme-store.test.ts`.
- `apps/panel/src/App.vue` is unchanged: `NConfigProvider` keeps receiving only `theme`.
- Styles in about 30 panel components and the `directory.css` and `user-menu.css` sheets.
- `apps/panel/DESIGN.md`, `apps/panel/.impeccable/design-full.md`, `apps/panel/.impeccable/design.json` rule text.
- No API, database, plugin SDK, environment or Docker change. Plugins do not read these variables today. The `:root` variables are not published as a plugin SDK contract by this change.
