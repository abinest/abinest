# Proposal

## Why

The panel UI is built on shadcn-vue copies and Tailwind utility classes. Every screen needs dozens of classes and fragmented primitives; this layer is spreading while the shell is still small. Components should come with Naive UI's default light/dark theme, and the style and form libraries should leave the panel.

## What Changes

- The panel visual system becomes Naive UI. The shell, auth screens, dashboard and admin user screens are rebuilt with Naive components.
- **BREAKING:** shadcn-vue, Reka UI, Tailwind, vue-sonner and vee-validate are removed from the panel. No utility or custom visual classes remain in templates. The theme is Naive's default light/dark theme.
- The light/dark choice stays with the existing `theme.store` (`localStorage` and the system preference). Dark mode is written to the provider theme instead of the `.dark` class.
- The login, register and user edit forms run the shared Zod contract. Field errors are locale text. API errors are shown as a message with the existing `errors.<ErrorCode>` translation.
- On a narrow screen navigation becomes a drawer, on a wide screen a side menu. The admin user menu, list/detail and the `USER_LAST_ADMIN` translation keep the same behavior.
- `ARCHITECTURE.md`, `README.md` and the panel rule update the panel UI line to Naive. There is no landing app in the repo; the architecture writes the landing that will come later as the same Naive language.

## Capabilities

### New Capabilities

- `panel-shell`: The panel shell, light/dark theme, contract validation of auth and edit forms, and leaving no style layer other than Naive UI.

### Modified Capabilities

- None. `admin-users` defines the admin-only list, detail and translated `USER_LAST_ADMIN` message in the panel; these requirements do not change. `runtime-seed` is API startup.

## Impact

- `apps/panel`: `src/components/ui`, `ComboboxSelect`, `components.json`, the Tailwind-token `style.css`, `cn()` and the `.dark` class are removed. The layout, views, `theme.store` and `useErrorToast` are bound to Naive. The `package.json` dependencies change.
- The `@abinest/contracts` schemas stay as the source of form validation; no new schema is needed.
- The API, Bruno and Prisma do not change.
- The documentation and `.cursor/rules/panel.mdc` write the panel UI decision as Naive.
