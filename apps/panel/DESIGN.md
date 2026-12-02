---
name: abinest Panel
description: A Naive-first project workspace for communication and team administration.
colors:
  naive-light-primary: "#18a058"
  naive-light-surface: "#ffffff"
  naive-light-text: "rgb(31, 34, 37)"
  naive-light-border: "rgb(224, 224, 230)"
  naive-dark-primary: "#63e2b7"
  naive-dark-surface: "rgb(16, 16, 20)"
  naive-dark-text: "rgba(255, 255, 255, 0.9)"
  naive-dark-border: "rgba(255, 255, 255, 0.24)"
  presence-available: "#18a058"
  presence-away: "#f0a020"
  presence-busy: "#d03050"
  presence-offline: "rgb(118, 124, 130)"
  alert-count: "#d03050"
typography:
  title:
    fontFamily: 'v-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"'
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.25
  room-title:
    fontFamily: 'v-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"'
    fontSize: "1.125rem"
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  body:
    fontFamily: 'v-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
  meta:
    fontFamily: 'v-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"'
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.3
  directory-row:
    fontFamily: 'v-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"'
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.3
  caption:
    fontFamily: 'v-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"'
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.3
rounded:
  naive-default: "3px"
  naive-small: "2px"
  message-surface: "8px"
  message-emphasis: "10px"
  directory-row: "6px"
  directory-monogram: "5px"
  directory-key: "4px"
  directory-count: "999px"
  account-control: "8px"
  call-surface: "10px"
---

# Design System: abinest Panel

<!-- impeccable:design-map -->
Name: abinest Panel
Colors: primary: naive-light-primary #18a058; neutral: naive-light-surface #ffffff; semantic: presence-available #18a058; primary: naive-dark-primary #63e2b7; neutral: naive-light-text rgb(31, 34, 37) (+8 more in the sidecar)
Fonts: v-sans (title, room-title, body, meta, directory-row, caption)
Radius: naive-default 3px, naive-small 2px, message-surface 8px, message-emphasis 10px, directory-row 6px, directory-monogram 5px, directory-key 4px, directory-count 999px, account-control 8px (+1 more in the frontmatter)
North Star: "The Naive Workbench"
Rules:
- The Theme Authority Rule. Naive UI's default light and dark themes are the only palette. `NConfigProvider` renders them and `theme.store` mirrors their `common` tokens on `:root`; never copy a value by hand. Do not introduce `themeOverrides`, duplicate palette objects, or a competing custom theme.
- The Theme Variable Rule. Panel CSS takes theme colors, radii, and shadows from the `:root` theme variables (`--primary-color`, `--divider-color`, `--card-color`), never from component-private `--n-*` variables, and does not mix neutral lines or fills from `currentColor`. It must not redefine Naive component styling.
- The One System Voice Rule. Stay on Naive UI's system font stack; use the observed title, metadata, and compact directory roles instead of adding a display family or page-specific type scale.
- (+4 more)
Elevation:
- Selected Segment: 0 1px 3px rgb(0 0 0 / 0.16)
- (+3 more)
Don't:
- Don't add `themeOverrides`, custom theme objects, or custom tokens that duplicate Naive UI defaults.
- Don't recreate buttons, inputs, cards, tags, tables, drawers, modals, popovers, or layout primitives with raw HTML and CSS outside the directory column and its account menu.
- Don't use inline styles or style-bearing component props for layout; use semantic scoped classes.
- Don't target Naive UI implementation classes with brittle deep selectors when a public prop or wrapper composition can express the result.
- Don't promote one-off page styling or repair-oriented overrides into reusable design-system rules.
Map: src/components/layout/directory/
Map: src/components/layout/UserMenu.vue
Map: src/components/layout/user-menu/
Map: src/components/layout/NewChatDialog.vue
Map: src/components/settings/
Map: src/views/calls/
Map: src/components/call/
Map: src/components/rooms/SystemMessageRow.vue
Full: .impeccable/design-full.md (read a section when you need its detail)
