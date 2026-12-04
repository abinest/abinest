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

## Overview

**Creative North Star: "The Naive Workbench"**

abinest is an Operate-mode workspace: compact, direct, and optimized for repeated project work rather than visual spectacle. Naive UI 2.x supplies the component language, density, typography, colors, states, and light/dark behavior; product CSS arranges those primitives around project directories, room conversations, forms, and tables.

The shipped interface favors familiar controls, short task paths, and clear state over ornamental branding. Custom visual treatment is reserved for product-specific composition such as the resizable directory and its account menu, voice call surfaces, shell Spotlight search, the new chat dialog, room identity header, rich message editor, message focus states, and responsive shell behavior.

**Key Characteristics:**
- Naive UI components and default light/dark themes are the visual authority.
- Compact system typography supports dense operational screens.
- Product CSS controls layout and composition without replacing library primitives.
- Green accent states connect default Naive controls with room and directory feedback.
- Turkish and English surfaces keep the same structure and visual hierarchy.

## Colors

The palette is Naive UI's default green-led light/dark system, with the active mode selected by `NConfigProvider`; the frontmatter records its core roles without creating a parallel theme. `NGlobalStyle` carries the theme's ground and ink to the page body, and the root `color-scheme` follows the active mode so browser-drawn surfaces match it.

### Primary
- **Naive Light Green:** The light-mode action, focus, link, and product-accent color.
- **Naive Dark Mint:** The dark-mode action, focus, link, and product-accent color.

### Neutral
- **Naive Light Surface:** The light-mode body, layout, and standard card ground.
- **Naive Light Ink:** The strongest light-mode text role.
- **Naive Light Border:** The light-mode control and container boundary.
- **Naive Dark Surface:** The dark-mode body and layout ground.
- **Naive Dark Ink:** The strongest dark-mode text role.
- **Naive Dark Border:** The dark-mode control and container boundary.

### State
- **Presence:** Available, away, busy (also do not disturb), and offline (also appear offline) take the theme's success, warning, error, and muted text colors, with a card-colored ring. `PresenceDot` owns the mapping; the frontmatter `presence-*` values are the light theme's.
- **Alert Count:** The mention trigger's count is a small badge in the theme error color (`alert-count` in light mode) with base-color digits. Room unread counts use the primary instead.

### Named Rules

**The Theme Authority Rule.** Naive UI's default light and dark themes are the only palette. `NConfigProvider` renders them and `theme.store` mirrors their `common` tokens on `:root`; never copy a value by hand. Do not introduce `themeOverrides`, duplicate palette objects, or a competing custom theme.

**The Theme Variable Rule.** Panel CSS takes theme colors, radii, and shadows from the `:root` theme variables (`--primary-color`, `--divider-color`, `--card-color`), never from component-private `--n-*` variables, and does not mix neutral lines or fills from `currentColor`. It must not redefine Naive component styling.

## Typography

**Display Font:** None; the product has no separate display face.
**Body Font:** Naive UI's `v-sans` system stack.
**Label/Mono Font:** Naive UI's system stack for labels and `v-mono` for code content.

**Character:** Neutral, compact, and highly legible. Weight and size changes establish hierarchy without introducing a brand typeface or decorative display treatment.

### Hierarchy
- **Title** (medium, `title`, compact line height): Standard page headings rendered with `NH1` and the shared page-title component.
- **Room Title** (semibold, `room-title`, tight tracking): Conversation identity in the room header strip.
- **Body** (regular, `body`): Default Naive UI copy, controls, forms, tables, and messages.
- **Meta** (regular, `meta`): Timestamps, email addresses, keyboard hints, message state, and supporting labels.
- **Directory Row** (regular, `directory-row`; semibold when open or unread): The directory outline, account panel rows, and the account trigger's name.
- **Caption** (regular, `caption`): The account trigger's status line, the role chip, unread counts, and the Spotlight shortcut hint in the directory.

### Named Rules

**The One System Voice Rule.** Stay on Naive UI's system font stack; use the observed title, metadata, and compact directory roles instead of adding a display family or page-specific type scale.

## Layout

The application fills the viewport through `html`, `body`, `#app`, `NLayout`, and `NLayoutContent`. At wide widths (minimum 1024px), the app shell uses a bordered, resizable directory sider beside the main route. Below that breakpoint the directory becomes a left drawer and a quaternary menu control opens it.

Room routes and the call screen use a fill layout with constrained overflow. A room divides the available height between header, message stream, and composer; a call divides it between header, stage, and control bar. Standard administration screens compose content with `NFlex`, `NGrid`, forms, cards, and data tables. Login, registration, and join share one entry shell: a 32.5rem trailing panel (app logo and name, a 22.5rem form column, the theme toggle at the foot) beside a second-neutral field holding one large logo (`public/logo.svg`, lightened in dark mode). At 900px and below only the panel remains. The directory sider is resizable between 200px and 480px (default 240px). Shell Spotlight search opens as a centered modal capped near 580px wide; its keyboard-hint footer end collapses below 520px. On iOS only, the viewport caps `maximum-scale` at 1 so focusing a field does not zoom the page; other platforms keep the default viewport.

System settings and Preferences share one page shape: a page title, line tabs that keep visited panes mounted, and a 1200px maximum width. Each settings section pairs a title and description column (200px to 280px) with a small Naive card, 32px apart. The columns stack when the section container is 720px or narrower, so a wide directory sider is accounted for.

Spacing is compact and component-led. Repeated product composition uses 4px, 8px, 12px, and 16px intervals, while larger 20px to 48px gaps and padding are reserved for page-level separation and centered entry flows. Use Naive `size`, `justify`, `align`, and responsive component props before adding scoped layout CSS.

### Named Rules

**The Adaptive Directory Rule.** Keep project navigation persistent as a sider on wide screens and move the same directory into a drawer on narrow screens; do not create a second mobile navigation model.

## Elevation & Depth

The system is flat by default. Naive borders, surface tones, hover fills, and library-managed overlay shadows establish most depth. Message focus and editing states use temporary tonal fills rather than permanent card shadows.

### Shadow Vocabulary
- **Naive Overlay Levels:** Use the active Naive theme's built-in low, medium, and high shadows for library popovers, modals, dialogs, and other elevated primitives.
- **Floating Call Surfaces:** The call bar and the incoming call card are not library overlays, so they take the active theme's `boxShadow2` and `boxShadow3` values.
- **Selected Segment** (`box-shadow: 0 1px 3px rgb(0 0 0 / 0.16)`): The light-mode selected side of the account menu's theme switch. In dark mode a 22% ink fill carries the selection.
- **Editor Suggestion Lists:** The mention and command lists float at the caret outside Naive overlays and take the active theme's `boxShadow2`.

### Named Rules

**The Layer By Purpose Rule.** Keep ordinary content flat; let Naive overlays and floating call surfaces own elevation.

## Shapes

Naive controls use gently squared corners (`naive-default` and `naive-small`). Product-specific message surfaces use softer 8px and 10px corners to group conversational content without changing the shape of buttons, inputs, tags, cards, or data tables. The directory uses 6px rows, 5px monograms, and 4px key chips. The account trigger and its status control use 8px, and call cards use 10px. Circular forms come from explicit Naive props for avatars and icon buttons, plus presence dots and call icon wells; pill geometry is reserved for compact toolbars, unread counts, and round tags.

### Named Rules

**The Two Radius Languages Rule.** Preserve Naive's compact control radii. Use larger radii only for product compositions: conversation surfaces, the directory and account menu, and call cards. Do not globally round the component library.

## Components

Naive UI components are the first choice for every standard control and container. Import them by name from `naive-ui`, keep their public props and states authoritative, and add semantic scoped classes only when product layout or composition requires them.

### Buttons
- **Shape:** Default Naive radius and size system; circular icon actions use `circle`.
- **Primary:** `NButton type="primary"` for the main committed action in a flow.
- **Hover / Focus:** Default Naive hover, pressed, keyboard-focus, disabled, and loading behavior.
- **Secondary / Ghost / Tertiary:** Use `secondary`, `quaternary`, `text`, or the default button according to action emphasis; do not recreate these variants in CSS.

### Chips
- **Style:** `NTag` supplies status, count, archived, and keyboard-hint treatments.
- **State:** Use Naive `type`, `size`, `round`, and `bordered` props; product CSS may position tags but must not replace their state palette.

### Cards / Containers
- **Corner Style:** Default Naive card shape for ordinary cards; message-only surfaces may use the documented conversational radii.
- **Background:** Theme-owned Naive card and layout surfaces.
- **Shadow Strategy:** Flat for inline content; Naive elevation for overlays.
- **Border:** Use `bordered` and component defaults instead of custom card borders.
- **Internal Padding:** Use Naive card sizes; add scoped padding only for a distinct product composition such as the join flow.

### Inputs / Fields
- **Style:** `NInput`, `NInputNumber`, `NSelect`, `NDatePicker`, and `NFormItem` own field geometry, labels, validation, and disabled states.
- **Focus:** Default Naive primary border and focus ring.
- **Error / Disabled:** Keep validation on the field and use Naive error and disabled states.

### Navigation
- **Style:** The directory is a dense project outline built from its own rows, not library buttons. It sits on the theme card color. Rows are 30px with 13px text and a 6px radius; on coarse pointers they are 40px. Project monograms, room-kind glyphs, faces, and drag handles share one 20px column with no stepped indentation. Levels read by type: 20px monogram plus semibold project name; 12px muted workspace label; regular room name. The open room takes a 14% primary tint, semibold ink, and a primary glyph. Unread rows turn semibold with a trailing primary count pill. The mention trigger carries a small red count.
- **Behavior:** Project headers stick while their rooms scroll. A collapsed project or workspace shows the unread total of its active rooms. On hover-capable devices, row actions and the expanded chevron appear on row hover or keyboard focus, and an action stays visible while its menu is open; on touch they are always visible. Edit mode swaps the glyph for a drag handle so labels keep their position. Mobile reuses the same column inside `NDrawer`. Menus, popovers, dialogs, and skeletons stay Naive.
- **Source:** Shared tokens and row primitives live in `src/components/layout/directory/`. Use `DirectoryAction` for icon actions in the column.

### Account Menu
- **Style:** The footer trigger is a bordered 44px control on the theme surface with an 8px radius: 28px face with presence dot, name over the current status, and an up-down chevron. Its panel is a custom 264px column on the raw Naive popover surface, using the directory's row language (30px rows, 13px text, 6px radius, 20px icon column, 40px rows on coarse pointers). Order: identity with role chip, bordered status control, account links, work links, labelled admin links, then sign out beside a two-segment light/dark switch. The current page and the selected status carry the only green.
- **Behavior:** Status expands inside the panel; there is no side flyout. Destinations are real links. The footer row stays pinned when a short viewport scrolls the panel. Status and theme writes keep their control and the trigger busy, and show failures inline. The theme switch saves to the account without a success toast. Opening moves focus into the panel, arrow keys move between items, and Escape returns focus to the trigger.
- **Source:** `src/components/layout/UserMenu.vue` and `src/components/layout/user-menu/`.

### Room Header
- **Style:** A compact identity strip above the conversation: room name and kind in one row, optional stacked faces or a 16px kind icon, and a type tag. Extra metadata (email, presence caption) appears only when it adds information. The kind icon and group faces are identity, not controls. The trailing cluster is the actions slot, then — on a chat, group, or thread room — a people control as the rightmost item. That control opens a right-side Naive drawer. Room mute is a quaternary circle icon in the actions slot; a Naive popconfirm states what mute or unmute changes before the write. The drawer lists each person with avatar, name, email when it differs from the name, and presence. On a group it also manages the room: a name field and an add-people control above the list, and a quaternary circle remove or leave icon per row, each behind a Naive popconfirm. The drawer is an overlay, not a third column.
- **Shape:** No card shell and no product shadow. A single bottom border separates identity from the stream; this is a signature room composition, not a replacement card primitive.

### Shell Spotlight Search
- **Style:** A bordered Naive modal card with a large search field in the header, scrollable result rows grouped by section, and a compact keyboard-hint footer.
- **Behavior:** Active rows use a primary-tint fill via `--primary-color`; message rows may show an 8px icon tile. Compose from `NModal`, `NInput`, `NButton`, `NTag`, `NEmpty`, and related Naive primitives rather than a custom overlay shell.

### New Chat Dialog
- **Style:** One small Naive modal card, up to 480px wide, for both direct chats and groups: selected people as round closable tags with 22px faces, a large search field, a fixed-height list (`min(344px, 42vh)`) so the centred dialog does not jump, and a footer. Each row is a 32px face with presence, a semibold name over a 12px email, and a trailing checkbox, with an 8px radius. The active row takes a 12% primary tint.
- **Behavior:** Without a search term the list suggests people from existing direct and group rooms; search starts at two characters. Activating a row opens that chat. The checkbox or Shift+Enter starts a selection, after which rows toggle instead of opening. One selected person offers Open chat; two or more add an optional name field and Create group. Cmd/Ctrl+Enter submits. Arrow keys move through rows while focus stays in search. Keyboard hints hide on coarse pointers. Loading shows skeleton rows, errors offer a retry, and the dialog cannot close while a write is pending.
- **Source:** `src/components/layout/NewChatDialog.vue`, opened from the Direct section's add action.

### Rich Message Field
- **Style:** An action-footer writing dock: one 8px-radius card holds an optional 28px edit/quote context rail, an optional thread title line, the editor, and a ~28px footer. Quaternary tiny circle format icons sit left; a small primary Send or Save sits right. Compose from `NButton`, `NInput`, `NPopover`, `NFlex`, `NProgress`, and `NText` around ProseMirror content rather than overlay toolbars or stacked cards.
- **Behavior:** Formatting and Send stay visible. Compact density starts at one line (1.5rem) and grows to 12rem; a maximize control on compact docks switches to thread density (4.5rem–16rem, Enter inserts a line). Thread composers stay at 4.5rem–16rem with the title inside the same card. Focus-within turns the theme border to `--primary-color`. Dragging files over the dock covers it with a primary-tint drop overlay (upload icon and short copy) and keeps the same primary border; dropping attaches. Edit and quote are a thin rail on the dock, not a separate surface. Pending attachments sit in a rail inside the dock, above the field, using the same chips as the stream (40px image thumb or type tile, truncated name, type and size) plus a remove control; that rail is not a second formatting row, and the compact field and send control stay on one row. While Send is uploading those files, the active rail chip shows a determinate `NProgress` line, already-claimed files in the same send stay at 100, and Send stays loading until the uploads finish.

### Message Attachments
- **Style:** Every attached file is a chip: 40px image thumb or type-icon tile, truncated name, type and size on a meta line. No separate image gallery. Compose from `NImage` (hidden preview host), `NImageGroup`, `NButton`, `NIcon`, `NFlex`, and `NText` rather than status tags.
- **Behavior:** Hover or focus-within on a chip overlays a dark scrim with light actions: download plus inspect on images, download only on other files. Inspect opens Naive's image preview. Confirmed files download from the message content URL. Chips use the same primary-tint hover as message rows.

### Settings Sections
- **Style:** A section title and muted description beside a small Naive card of `NFormItem` fields. Cards carry no Save: a sticky `SettingsSaveBar` appears while something is unsaved, lists each change as old then new behind a chevron, and holds Discard changes and a primary Save. A soft-segmented card footer is used only for a section's own secondary action. A divider separates consecutive sections.
- **Behavior:** One Save stores every changed group and reports success once. It is disabled while a change is invalid, and a form is disabled while it saves. Failures show as text in the save bar. Leaving a changed tab or the page asks to discard first.
- **Source:** `src/components/settings/` (`SettingsForm`, `SettingsSection`, `SettingsField`, `SettingsSaveBar`, `UnsavedSettingsGuard`).

### Voice Calls
- **Style:** Compositions of Naive cards with 10px corners. They share one identity unit: face, strong name, and a 12px status line with tabular digits. The primary marks a ringing or live call; the theme error type marks hang-up, decline, and missed calls. Mute turns warning while on.
- **Behavior:** A live call appears once. On its own call screen the screen carries it, and the banner and call bar step aside; the bar still shows a waiting caller there. Everywhere else, on wide screens the banner above the account menu holds it, with a 10% primary tint and two equal-width controls; a floating card at top centre (up to 30rem) appears only for a waiting caller or an end notice. On narrow screens that card holds the call and sits in the page flow so it never covers the room header. In the banner and the card, the face and name are one text button that opens the call screen. An incoming call is a non-blocking vertical card (up to 18.5rem) at the top trailing corner, above modals and drawers, with an 80px face and two 56px round controls with labels. In the banner and the cards, a ring pulses around the face while ringing and a live call shows a steady dot. Reduced motion stops the pulse and entrance. Starting or accepting a call opens its screen.
- **Call Screen:** Built like a chat room in three bands, split by single hairlines with no shadows, over the room view's faint honeycomb pattern; the header and bottom bar keep the plain body colour. The header strip shares the room header's measure: the other person's name in the room-title role, then elapsed time, "Calling…", or a warning "Reconnecting…", with this tab's connection quality at the trailing edge (14px signal icon and 12px label; poor warns, lost is error). The stage holds 16:9 tiles as a centred grid of at most four by four, fewer where a tile would drop under 160px wide, ordered current user, camera on, then the rest; a speaker from a later page swaps onto the first and stays. More tiles page, with quaternary previous and next circles around a tabular "1 / 3" in a 28px row below (two lines, 58px, on a narrow stage); the stage never scrolls to reach a tile. When joined and ringing people do not fit one page, the ringing ones give up their tiles for up to three 22px faces and a count at the row's leading edge. A tile is a borderless embedded `NCard` with 10px corners: a face of up to 80px, scaled with the tile, in the middle, or camera video filling the tile without cropping, and an opaque name plate at the lower left with the name, a round "You" tag, a warning mic-off icon for mute, and "Ringing". A pulsing ring marks ringing (still under reduced motion). A steady 3px primary line marks the speaker: around the face, or inside the tile's edge on video. Under a shared screen the same tiles shrink to 12rem wide (10rem on a narrow stage) with a 32px face or the video, as one row that pages with the same controls. The bottom bar keeps one 84px minimum height in every state: a 52px round mute and an 84px error hang-up pill during a call; Open chat and a primary Close, both large, once it ends; a plain note when another tab or device holds it. The ended stage centres the face, outcome, and duration.
- **Accessibility:** One hidden live region on the call screen announces calling, connected, reconnecting, and the outcome. The timer and the speaking outline are never announced.
- **Call Record:** A past call in the stream is a 20rem card aligned to the message text column, with a 36px direction icon, a title, and duration and time. Completed calls use the success tone and missed incoming calls the error tone.
- **Source:** `src/views/calls/`, `src/components/call/`, and `src/components/rooms/SystemMessageRow.vue`. The large controls are the `dock` variant of `CallControls`.

### Person Preview
- **Style:** A compact Naive `NPopover` card anchored to an identity hotspot (face, author name, USER mention tag, roster label, Direct face, private-header title, Spotlight face). Identity row: 40px avatar beside display name and localized presence caption, with a quaternary circle icon action on the trailing edge when applicable (message square for Message, pencil for Edit profile). No email line and no full-width action button. Soft 8–10px radius; identity hover uses a primary tint.
- **Behavior:** Opens on hover only when `(hover: hover)` matches. Activating the identity row opens the person dialog and closes the popover. The icon runs Message (private-room open) or Edit profile without opening the dialog first; hide Message on self and when already in that peer's private room. Coarse pointers skip the preview.

### Person Dialog
- **Style:** A centered Naive `NModal` card (about 360px) composed as a room-header cousin: no card-header title chrome; the accessible name is the person’s display name. A 56px face sits beside a copy column — room-title-weight name, email (when it differs from the name), then localized presence caption — with a strip-pinned close control. One full-width primary action sits under a hairline. Message for another user, or Edit profile for self. Compose from `NModal`, `NButton`, `NText`, and the shared person card.
- **Behavior:** Opens from hotspot activation (click / Enter / Space). Message reuses the private-room open write; Edit profile navigates to `/profile`. Hide Message on self and when already in that peer's private room. Hide the action dock when no primary action applies. No person route.

### Named Rules

**The Component First Rule.** Before writing CSS for a control, verify that a named Naive UI component and its props cannot express the requirement. The directory column and its account menu are the exceptions: their rows, icon actions, search trigger, unread counts, account trigger, and account panel are custom, on Naive theme colors.

## Do's and Don'ts

### Do:
- **Do** import Naive UI components by name and keep `NConfigProvider` on the default light theme or `darkTheme`.
- **Do** use Naive props for hierarchy, state, density, loading, validation, borders, shape, and layout before adding CSS.
- **Do** keep custom CSS scoped, semantic, and limited to product-specific layout or composition.
- **Do** carry theme colors into custom CSS through the `:root` theme variables, such as `--primary-color` for accents.
- **Do** preserve equivalent structure and hierarchy for Turkish and English localized content.

### Don't:
- **Don't** add `themeOverrides`, custom theme objects, or custom tokens that duplicate Naive UI defaults.
- **Don't** recreate buttons, inputs, cards, tags, tables, drawers, modals, popovers, or layout primitives with raw HTML and CSS outside the directory column and its account menu.
- **Don't** use inline styles or style-bearing component props for layout; use semantic scoped classes.
- **Don't** target Naive UI implementation classes with brittle deep selectors when a public prop or wrapper composition can express the result.
- **Don't** promote one-off page styling or repair-oriented overrides into reusable design-system rules.
