---
"@abinest/plugin-sdk-panel": minor
---

Panel plugins can add composer actions, render embedded cards and ship their own translations. A plugin that uses these APIs declares `engines.sdk` `^0.2.0`.

- `ctx.composer.registerAction({ id, label, icon, roomKinds, onActivate })` adds a toolbar button for `CHAT` and `GROUP` rooms. `onActivate` receives the plugin context, `roomId`, `roomKind`, `insert(embedId)` to put a card into the member's draft, and an `AbortSignal` that aborts on a room switch. The plugin mounts its own modal; the host does not draw one.
- `ctx.embeds.registerRenderer({ kind, component })` draws a plugin card inside messages. The component gets `embedId`, `roomId`, `kind`, `embedRef` and `data` (null until the first live update).
- `ctx.i18n.register({ en, ... })` registers catalogs under the plugin's own namespace, and `usePluginI18n<typeof en>()` returns a typed `t` and the reactive `locale` inside plugin components.
- `PluginApiError` has a `pluginCode` for `PLUGIN_REJECTED` responses.
- New types: `PanelComposerAction`, `PanelComposerActivation`, `PanelEmbedRenderer`, `PanelEmbedRendererProps`, `PluginCatalog`, `PluginCatalogs`, `PluginTranslate`, `PluginCatalogKey`, `PluginI18n`.
