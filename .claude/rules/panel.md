---
paths:
  - "apps/panel/**/*.ts"
  - "apps/panel/**/*.vue"
---

# Panel Conventions (Vue 3 SPA)

Stack: Vite + Vue 3 `<script setup lang="ts">` + TypeScript, Naive UI (default light/dark theme),
Pinia + TanStack Query, Vue Router, vue-i18n.

## Components (SFC)
- Always `<script setup lang="ts">`. Never the Options API (lint enforces `script-setup` only).
- SFC block order: `<script>` → `<template>` → `<style>`. Macro order:
  `defineOptions` → `defineProps` → `defineEmits` → `defineSlots`.
- Type props/emits with the generic form; give defaults via `withDefaults`. Use PascalCase for
  component tags in templates. Lay screens out with Naive component props and scoped CSS.
- Inline styles are strictly forbidden. Do not use `style`, `:style`, or style-bearing component
  props such as `content-style`; use semantic classes in the SFC's `<style scoped>` block instead.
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

## State: client vs server
- **Pinia** for client/UI state (auth session, theme). One store per domain in
  `src/stores/`; use the setup-store style. Do not put server data in Pinia.
- **TanStack Query** for all server state (fetching/caching/mutations). Never fetch in `onMounted`
  and stash the result in a `ref`.
- Centralize query keys and keep API calls in a typed client layer (`src/api/`); components call
  composables like `useUsersQuery()`, not `fetch`/`axios` directly.

## Contracts & types
- Reuse **`@abinest/contracts`** Zod schemas for request/response shapes, form validation and query
  types — never hand-declare interfaces that duplicate the API. Derive types with `z.infer`.
- Map API errors by the shared `ErrorCode` enum to i18n messages; never render raw server strings.

## Routing & auth
- Routes are auth-gated by default; protect them with a global navigation guard and mark public
  routes explicitly (e.g. login/register). Redirect unauthenticated users to the auth layout.
- Show/hide navigation and actions by role (role-aware menu/guards), but never rely on the client
  for authorization — the API is the source of truth.

## UI & i18n
- Use Naive UI components by named import (`NButton`, `NForm`, `NDataTable`, and the rest).
  Keep the default light/dark theme. Drive it from `theme.store` through `NConfigProvider`.
- Form rules call `@abinest/contracts` Zod schemas and show `validation.*` locale text. Do not render
  Zod's built-in issue text.
- No hardcoded user-facing strings — everything goes through `vue-i18n` (`t('...')`).
- A user-initiated API write keeps the control that started it busy until the write settles.
  On failure, show `errors.<code>` in the page flow with `NText`. Do not use `useMessage` or a
  notification for write failures, and do not render raw server strings. On success, call
  `useMessage().success` with an i18n key that names the action. Do not add a feedback
  composable, and do not render the success text inside the form or list.
  Marking an in-app notification read does not call `useMessage().success`. The eye control
  stays busy until that write settles, and the failure stays in the popover flow as `NText`.
  Sending a chat, private, or group message, a thread root, or a thread reply does not busy
  the control, does not show a write error in the composer, and does not call
  `useMessage().success`. Those writes show loading, success, and failure beside the message
  time. Failure stays on that row as `errors.<code>` with a retry control.
- Page reads keep their in-page pending and error text. Field validation stays on the field.
  Theme and locale changes do not show a success message.

## Rules
- No `console.log` and no floating promises (lint enforces this). Use inline type imports and the
  shared import ordering.
- Runtime config comes from `/env.js` → `window.__ENV__` via `src/config/runtime-env.ts`
  (Docker entrypoint injects it). Prefer same-origin `API_BASE_URL=/api/v1` — Vite (dev) and
  nginx (Docker) proxy `/api` to the Nest API. Absolute URLs remain allowed. Never hardcode
  secrets; never put secrets in `window.__ENV__`.
