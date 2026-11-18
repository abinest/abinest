# Design

## Context

The panel is a Vite + Vue 3 SPA. The look comes from the shadcn-vue copies under `src/components/ui`, `reka-ui`, Tailwind v4 (`@tailwindcss/vite`, the oklch tokens in `src/style.css`) and `class="..."` utilities. The `index.html` root has `h-full`. `theme.store` stores the preference in `localStorage` under the key `abinest.theme` and writes `<html class="dark">`. Login and register use `vee-validate` + `toTypedSchema`. The user detail checks name and role by hand. The list loads "load more" with a cursor through `useInfiniteQuery`. Errors go to the `errors.<ErrorCode>` translation through `vue-sonner` in `useErrorToast`. `src/lib/utils.ts` contains only `cn()`. See proposal.md and `specs/panel-shell/spec.md`.

## Goals / Non-Goals

**Goals:**

- The only UI dependency in the panel is `naive-ui`; components come with named imports.
- The shell, form, table and message meet the behaviors in the spec with Naive props.
- The Zod contract stays the validation source of the form; the locale text is what appears on screen.

**Non-Goals:**

- Rebuilding `themeOverrides`, Geist or the shadcn palette.
- Creating the landing app (`apps/web`) with this change.
- Changing the contract, API, Prisma or Bruno.
- Turning the list into a page-numbered remote table.
- Adding `unplugin-auto-import` / `unplugin-vue-components`.

## Decisions

### Named `naive-ui` import

Components come with `import { NButton, darkTheme } from "naive-ui"`. The whole library is not registered with `app.use`. The repo import order and the explicit dependency stay this way.

Alternative: an auto-import plugin. It hides the component source in templates and conflicts with the ESLint import layout.

### Theme and locale in the provider

The `App.vue` tree is wrapped with `NConfigProvider` and, inside it, `NMessageProvider`. The `theme` value is `darkTheme` when `theme.store` is dark and empty when light. There is no override object. `locale` and `date-locale` are Naive's `trTR` / `dateTrTR` pair when the vue-i18n language is `tr`, otherwise `enUS` / `dateEnUS`. `theme.store` keeps reading `localStorage` and `prefers-color-scheme`; it stops writing `documentElement.classList`.

Alternative: keeping the `.dark` class too. Once Tailwind is gone, there is no token left for the class to bind to.

### Height reset, no classes

`src/style.css` becomes only `html, body, #app { height: 100%; margin: 0; }`. Tailwind, Geist and `@layer` go away. The `h-full` classes in `index.html` are deleted. `@tailwindcss/vite` is removed from `vite.config.ts`. No visual `class` remains in templates. Page sizing is given with the `n-layout-content` `content-style` object or an `n-space` / `n-flex` prop. Lucide icons take the `size` prop.

Alternative: leaving Tailwind for layout. The user wanted utility and custom classes gone too.

### Shell: sider and drawer

`@vueuse/core` `useMediaQuery("(min-width: 1024px)")` reads the wide threshold. When wide, `n-layout` `has-sider` and `n-menu` inside `n-layout-sider`. When narrow, there is no sider; the topbar button opens the same menu options in an `n-drawer`, which closes on navigation or an outside click. The menu options are the dashboard and, if the session is `ADMIN`, users, as today. The account menu is an `n-dropdown`, the language an `n-button-group`, the theme an `n-button` quaternary.

Alternative: shrinking with `n-layout-sider` `collapsed`. The spec wants an overlay and closing navigation; collapse leaves an icon strip.

### The form rule calls Zod, i18n supplies the text

`src/composables/useZodForm.ts` produces the `n-form` `rules` from a Zod schema. A field rule runs `safeParse` on the relevant schema part. On failure, the `Error` message is `t("validation.<field>")`. `issue.message` is not written to the screen. Login uses `loginSchema`, register uses `registerSchema`. In user edit, an empty name is made `null` before sending; the field rule accepts an empty name and rejects more than 120 characters with `validation.name`. Submit sends the parsed body after the `n-form` validate passes. `vee-validate` and `@vee-validate/zod` are removed.

The new keys in `en.ts` and `tr.ts` are `validation.email`, `validation.password`, `validation.name`. The existing `errors.*` keys stay.

Alternative: Naive's ready-made `required` rules. The text stays English and a second rule set forms next to the contract.

### The list table stays cursor-based

`n-data-table` shows the accumulated pages. There is no pagination prop. When `hasMore`, a "load more" `n-button` below asks for the next cursor. The role filter and the role in the detail become `n-select`. `ComboboxSelect` and `src/components/ui` are deleted.

Alternative: `n-data-table` remote pagination. The API uses a cursor envelope; a page number would change the contract.

### Message uses the existing error code translation

`useErrorToast` calls `useMessage().error` instead of `toast.error`. The text stays as today: title `common.error` and description `errors.<code>`. `useMessage` is called only in a setup under `NMessageProvider`; views already use it this way.

### Documentation

The panel UI line, the decision item and the decision log in `ARCHITECTURE.md` become Naive UI + default theme. The landing line, while the app does not exist yet, is written as the same Naive language as the panel. The `README.md` panel line and the `.cursor/rules/panel.mdc` UI section speak of Naive component props instead of shadcn/Tailwind. `components.json` and `src/lib/utils.ts` are deleted.

The packages removed with `pnpm`: `tailwindcss`, `@tailwindcss/vite`, `tw-animate-css`, `shadcn-vue`, `reka-ui`, `vue-sonner`, `class-variance-authority`, `clsx`, `tailwind-merge`, `vee-validate`, `@vee-validate/zod`. `naive-ui` is added. `@lucide/vue` and `@vueuse/core` stay.

## Risks / Trade-offs

- [The Naive default look departs from shadcn neutral/Geist] → An accepted decision. No override is added.
- [Zod `issue.message` leaks English] → The rule helper returns only `t("validation.*")`.
- [`useMessage` breaks silently if called outside the provider] → The provider sits outside the router in `App.vue`; the composable stays in the view setup.
- [A leftover `class` or Tailwind import breaks the spec] → At the end of implementation, the panel sources are scanned for `tailwind`, `shadcn`, `reka-ui`, `vee-validate` and visual `class=`.
- [The `naive-ui` package is large] → Named imports. The whole library is not attached with `app.use`.

## Migration Plan

As a single change, the panel, the rule and the architecture document are updated together. There is no data or API migration. Rollback is reverting the change. The work is not done until `pnpm --filter @abinest/panel typecheck` and `pnpm --filter @abinest/panel lint` pass.
