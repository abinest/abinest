# Tasks

## 1. Dependencies and style reset

- [x] 1.1 Add `naive-ui` to `apps/panel` with `pnpm`. Remove the packages `tailwindcss`, `@tailwindcss/vite`, `tw-animate-css`, `shadcn-vue`, `reka-ui`, `vue-sonner`, `class-variance-authority`, `clsx`, `tailwind-merge`, `vee-validate` and `@vee-validate/zod`. Remove the Tailwind plugin from `vite.config.ts`. Verify that `naive-ui` is in `package.json` and the removed package names do not appear.
- [x] 1.2 Reduce `src/style.css` to the rule `html, body, #app { height: 100%; margin: 0; }`. Delete the `h-full` classes in `index.html`. Verify that `tailwind`, `shadcn`, `Geist` and `h-full` do not appear in `style.css` and `index.html`.

## 2. Theme, message and form rule

- [x] 2.1 In `App.vue`, set up `NConfigProvider` and `NMessageProvider` under it. Pass `darkTheme` in dark mode and leave the theme prop empty in light mode. Do not use `themeOverrides`. Bind `trTR` / `dateTrTR` when vue-i18n is `tr`, otherwise `enUS` / `dateEnUS`. `theme.store` should keep reading `abinest.theme` and the system preference, and should not write `classList`. Verify that `classList` and `themeOverrides` are absent from `App.vue` and `theme.store.ts`.
- [x] 2.2 Add `src/composables/useZodForm.ts`: when Zod `safeParse` fails it should return `t("validation.email" | "validation.password" | "validation.name")`, and not return `issue.message`. Add these three keys to `en.ts` and `tr.ts`. Verify that the composable does not contain `issue.message`.
- [x] 2.3 `useErrorToast` should use `useMessage().error`. The title should stay `common.error` and the body `errors.<ErrorCode>`. Verify that there is no `vue-sonner` import in the file.

## 3. Shell

- [x] 3.1 `AppLayout` should split on width with `useMediaQuery("(min-width: 1024px)")`. When wide, `n-layout` + `n-layout-sider`. When narrow, there should be no sider; the topbar button should open the same menu in an `n-drawer`, and navigating or closing should close the drawer. Verify that there is no `class` in the template and the `1024` threshold is present.
- [x] 3.2 The sidebar should be an `n-menu`: the dashboard always, users only for `ADMIN`. In the topbar, the theme should be an `n-button`, the language an `n-button-group`, the account an `n-dropdown` with sign-out. The auth layout should show the application name, theme and language controls. Verify that these files have no `components/ui` import and no `class`.

## 4. Screens

- [x] 4.1 Login should use `n-form` with `loginSchema`, register with `registerSchema`. An invalid email and a password shorter than 8 characters should not send a request, and the field should show the `validation.*` text. The password field should use `show-password-on`. Verify that the two views have no `vee-validate` and no `class`.
- [x] 4.2 The dashboard should show the welcome and account summary with `n-card`, `n-text` and `n-tag`. Verify that `DashboardView.vue` has no `class`.
- [x] 4.3 The user list should use `n-input`, `n-select` and `n-data-table`. Do not add page numbers. When `hasMore`, the "load more" button should keep asking for the next cursor. The detail should use `n-form` to send an empty name as `null`, reject more than 120 characters with `validation.name`, and update the role with `n-select`. Delete the `ComboboxSelect` file. Verify that the list and detail have no `components/ui` import and no `class`.

## 5. Remaining shadcn surface and documentation

- [x] 5.1 Delete `src/components/ui`, `src/components/combobox-select`, `components.json` and `src/lib/utils.ts`. Verify that no import of these paths remains under `apps/panel/src`.
- [x] 5.2 Update the panel UI line in `ARCHITECTURE.md`, `README.md` and `.cursor/rules/panel.mdc` to Naive UI and the default theme. Write the landing line, while the app is not in the repo, as the same Naive language as the panel. Verify that `shadcn` and `Tailwind` do not appear for the panel in the three files.

## 6. Verification

- [x] 6.1 Verify that the commands `pnpm --filter @abinest/panel typecheck` and `pnpm --filter @abinest/panel lint` pass.
- [x] 6.2 Verify that a search for `tailwind`, `shadcn`, `reka-ui`, `vee-validate`, `vue-sonner` in the `apps/panel` sources and `class=` in the Vue templates returns empty.
