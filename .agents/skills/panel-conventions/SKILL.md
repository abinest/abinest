---
name: panel-conventions
description: Conventions for the Vue 3 panel in apps/panel: components, client and server state, contracts, routing, Naive UI, i18n and how writes show feedback. Use when writing, changing or reviewing code under apps/panel. Does not cover visual design decisions, which follow apps/panel/DESIGN.md.
---

# Panel conventions (Vue 3 SPA)

Stack: Vite, Vue 3 `<script setup lang="ts">`, TypeScript, Naive UI (default light and dark theme), Pinia, TanStack Query, Vue Router, vue-i18n.

## Components

- Type props and emits with the generic form; give defaults with `withDefaults`. Lay screens out with Naive component props and scoped CSS.
- Inline styles are strictly forbidden. Do not use `style`, `:style`, or style-bearing component props such as `content-style`; use semantic classes in the SFC's `<style scoped>` block instead.
- Do not add utility classes. Name component-local classes after their role.
- Extract reusable logic into composables in `src/composables/` named `useXxx.ts`.

```vue
<script setup lang="ts">
const props = withDefaults(defineProps<{ label: string; loading?: boolean }>(), {
  loading: false,
});
const emit = defineEmits<{ submit: [id: string] }>();
</script>
```

## State: client and server

- Pinia holds client and UI state (auth session, theme), one store per domain in `src/stores/`, in the setup-store style. Do not put server data in Pinia.
- TanStack Query holds all server state (fetching, caching, mutations). Never fetch in `onMounted` and stash the result in a `ref`.
- Centralize query keys and keep API calls in a typed client layer (`src/api/`); components call composables such as `useUsersQuery()`, not `fetch` or `axios` directly.

## Contracts and types

- Reuse `@abinest/contracts` Zod schemas for request and response shapes, form validation and query types; never hand-declare interfaces that duplicate the API. Derive types with `z.infer`.
- Map API errors by the shared `ErrorCode` enum to i18n messages; never render raw server strings.

## Routing and auth

- Routes are auth-gated by default: a global navigation guard protects them and public routes (login, register) are marked explicitly. Unauthenticated users go to the auth layout.
- Show and hide navigation and actions by role, but never rely on the client for authorization; the API is the source of truth.

## UI and i18n

- Use Naive UI components by named import (`NButton`, `NForm`, `NDataTable`, ...). Keep the default light and dark theme, driven from `theme.store` through `NConfigProvider`.
- Form rules call `@abinest/contracts` Zod schemas and show `validation.*` locale text. Do not render Zod's built-in issue text.
- No hardcoded user-facing strings: everything goes through vue-i18n (`t('...')`).
- A user-initiated API write keeps the control that started it busy until the write settles. On failure, show `errors.<code>` in the page flow with `NText`. Do not use `useMessage` or a notification for write failures, and do not render raw server strings. On success, call `useMessage().success` with an i18n key that names the action. Do not add a feedback composable, and do not render the success text inside the form or list.
- Marking an in-app notification read does not call `useMessage().success`. The eye control stays busy until that write settles, and the failure stays in the popover flow as `NText`.
- Sending a chat, private or group message, a thread root or a thread reply does not busy the control, does not show a write error in the composer, and does not call `useMessage().success`. Those writes show loading, success and failure beside the message time. Failure stays on that row as `errors.<code>` with a retry control.
- Page reads keep their in-page pending and error text. Field validation stays on the field. Theme and locale changes do not show a success message.

## Addresses and secrets

- The panel has no runtime or build-time address settings. It calls `/api/v1`, `/socket.io` and `/livekit` on the origin that served it, so never add a configurable base URL. The API serves the build; in development Vite proxies those paths to the API.
- Never put secrets in the panel.
