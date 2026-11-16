# Tasks

## 1. Manifest and contracts

- [x] 1.1 Add optional `ui` boolean to `pluginManifestSchema` in `packages/plugin-sdk-server/src/manifest.ts` and add manifest spec cases for valid `ui` true/false and invalid `"yes"`/`1`; verify with `pnpm exec turbo run test --filter=@abinest/plugin-sdk-server`
- [x] 1.2 Add `pluginUiEntrySchema` / `pluginUiListSchema` (`pluginId`, `version`, `script`, nullable `style`) to `packages/contracts/src/plugins/plugin.schema.ts`; verify with `pnpm exec turbo run typecheck build --filter=@abinest/contracts`

## 2. Panel SDK package

- [x] 2.1 Scaffold `packages/plugin-sdk-panel` (ESM, `tsc` build, `files`, `publishConfig`, `repository`, peers `vue ^3.5.0` and `naive-ui ^2.45.0` added with pnpm) mirroring `plugin-sdk-server`; verify `pnpm install` and `pnpm exec turbo run build --filter=@abinest/plugin-sdk-panel` succeed
- [x] 2.2 Implement `PANEL_SLOT_IDS`, `PanelSlotProps` (`room.header.actions`: `roomId`, `roomKind`, `archived`), `PanelPluginCtx`, `PluginApi`, `PluginApiError`, `definePanelPlugin` (validates only `setup`) and `usePluginContext` (injects `Symbol.for("abinest.plugin-context")`, throws outside a plugin boundary); add node tests for `definePanelPlugin` key validation and verify with the package `test` and `typecheck` tasks
- [x] 2.3 Add a type-level test proving a `room.header.actions` component whose props reject `roomId: string` fails typecheck (`@ts-expect-error`); verify with the package `typecheck` task
- [x] 2.4 Update the package-distribution README section and any package list in docs to include `@abinest/plugin-sdk-panel`; verify the README names seven packages

## 3. CLI panel entry build

- [x] 3.1 Add `vite` and `@vitejs/plugin-vue` to `@abinest/cli` with pnpm; verify `pnpm exec turbo run build --filter=@abinest/cli` succeeds
- [x] 3.2 Implement the shared-dependency Vite plugin (`enforce: "pre"`): resolve `vue` and `naive-ui` to virtual modules that read `globalThis.__ABINEST__` with export names enumerated from the plugin's installed packages, and fail the build on `vue/*` or `@vue/*` imports; add unit tests for the generated module code and the rejected import; verify with the CLI `test` task
- [x] 3.3 Implement `buildPanelEntry` (Vite lib mode per design D3, `configFile: false`, `emptyOutDir: false`, remove stale `dist/ui.css` first, fail when `src/ui.ts` is missing) and call it from `buildPlugin` only when the manifest sets `ui` true; add tests with a fixture plugin covering: ui true with scoped style emits `ui.js` and `ui.css`, `ui.js` contains no Vue runtime, missing `src/ui.ts` fails, ui omitted writes no `ui.js`; verify with the CLI `test` task
- [x] 3.4 Extend `watchPlugin` to run the Vite watcher next to the esbuild context when `ui` is true and dispose both on shutdown; log `built dist/ui.js` / `rebuilt dist/ui.js`; add a test that a `.vue` change rewrites `dist/ui.js`; verify with the CLI `test` task
- [x] 3.5 Update the CLI package description and usage docs to mention the panel entry; verify `pnpm exec turbo run lint typecheck --filter=@abinest/cli`

## 4. API endpoints

- [x] 4.1 Add `PluginUiController` (no class-level role) with `GET plugins/ui` returning running plugins whose manifest sets `ui` and whose `dist/ui.js` exists, ordered by `pluginId`, with `?v=<version>` URLs and nullable `style`; register it in the plugins module; verify with HTTP specs for USER listing, stopped plugin omitted, `ui` omitted, missing `ui.js` omitted, and anonymous `401`
- [x] 4.2 Add `GET plugins/:pluginId/ui.js` and `GET plugins/:pluginId/ui.css` reading only the fixed `dist` files of a running `ui` plugin with JavaScript/CSS content types and `Cache-Control: no-cache`, else `404 PLUGIN_NOT_FOUND`; verify with HTTP specs for served script, stopped plugin `404`, missing CSS `404`, anonymous `401`, and that `index.js`/`plugin.json` are unreachable
- [ ] 4.3 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/api` and verify it passes

## 5. Panel host runtime

- [x] 5.1 Add `@abinest/plugin-sdk-panel` (`workspace:*`) to the panel and a `pluginsUiApi.list()` call parsed with `pluginUiListSchema`; verify with panel `typecheck`
- [x] 5.2 Implement the slot registry and the plugin context factory (buffered `slots.register` with known-slot validation, seal after setup, scoped `api` on the shared axios instance with path validation and `PluginApiError` mapping via `normalizeError`); add node specs under `src/lib` for path validation, all-or-none commit, unknown slot discard, late registration throw and `pluginId` ordering; verify with panel `test`
- [x] 5.3 Implement `loadPanelPlugins()` (once per page load: list, set `window.__ABINEST__` with `vue`, lazily imported `naive-ui` and versions, attach stylesheet then `import()` script, validate export, run `setup` with a 10 s timeout, console-log and skip failures) and call it from `AppLayout`; declare the `window.__ABINEST__` type; verify with panel `typecheck` and a node spec for the timeout and invalid-export skip logic
- [x] 5.4 Implement `PluginSlot` and `PluginBoundary` (provides context by `Symbol.for` key, `onErrorCaptured` hides the failing component and returns `false`) using the Impeccable workflow for panel UI; verify with panel `lint` and `typecheck`
- [x] 5.5 Render `<PluginSlot name="room.header.actions" :props="{ roomId, roomKind, archived }">` before the mute button inside the `RoomView.vue` header actions `NFlex`, using the Impeccable workflow; verify with panel `lint`, `typecheck` and `build`

## 6. Hello end-to-end proof

- [x] 6.1 Add `zod` to hello and parse `/calls` query (`roomId` string 1–64 optional, throw otherwise) to filter by `roomId`; extend `src/index.spec.ts` for the filter and invalid values; verify with hello `test`
- [x] 6.2 Set `"ui": true` in hello's `plugin.json`; add `@abinest/plugin-sdk-panel`, `vue`, `naive-ui`, `@lucide/vue`, `vue-tsc`, `eslint-plugin-vue` and `vue-eslint-parser` with pnpm; add `tsconfig.ui.json`, exclude UI files from the server tsconfig, extend `typecheck` with `vue-tsc` and ESLint with the Vue config; verify hello `lint` and `typecheck` pass
- [x] 6.3 Implement `src/ui.ts` registering `HelloRoomButton.vue` (labelled icon button, click popover, fetch via `usePluginContext().api.get("/calls", { roomId })` on open and room change, list with args and time, empty and error states); verify `pnpm --filter @abinest/plugin-hello build` emits `dist/index.js`, `dist/ui.js` and `dist/ui.css`

## 7. Docs, changeset and integration

- [x] 7.1 Add an `ARCHITECTURE.md` decision-log entry for runtime panel plugin entries (API-served assets, `window.__ABINEST__` shared deps, Vite SFC build, first-party trust model); verify the entry exists
- [x] 7.2 Add a changeset covering `@abinest/plugin-sdk-panel`, `@abinest/cli`, `@abinest/plugin-sdk-server` and `@abinest/contracts`; verify the file exists under `.changeset/`
- [ ] 7.3 Run `pnpm exec turbo run lint typecheck test build` across the workspace and verify it passes
