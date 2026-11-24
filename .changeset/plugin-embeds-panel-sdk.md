---
"@abinest/plugin-sdk-panel": minor
---

Panel plugins can add composer actions, render embedded cards and ship their own translations. A plugin that uses these APIs declares `engines.sdk` `^0.2.0`.

- `ctx.composer.registerAction({ id, label, icon, roomKinds, dialog })` adds a toolbar button for `CHAT` and `GROUP` rooms that opens the plugin's dialog component. The dialog gets `roomId` and `roomKind` and emits `close`, or `insert(embedId)` to put a card into the member's draft.
- `ctx.embeds.registerRenderer({ kind, component })` draws a plugin card inside messages. The component gets `embedId`, `roomId`, `kind`, `embedRef` and `data` (null until the first live update).
- `ctx.i18n.register({ en, ... })` registers catalogs under the plugin's own namespace, and `usePluginI18n<typeof en>()` returns a typed `t` and the reactive `locale` inside plugin components.
- `PluginApiError` has a `pluginCode` for `PLUGIN_REJECTED` responses.
- New types: `PanelComposerAction`, `PanelComposerDialogProps`, `PanelComposerDialogEmits`, `PanelEmbedRenderer`, `PanelEmbedRendererProps`, `PluginCatalog`, `PluginCatalogs`, `PluginTranslate`, `PluginCatalogKey`, `PluginI18n`.
