import { usePluginContext } from "./plugin-context.js";

import type { PluginCatalog } from "./types.js";
import type { Ref } from "vue";

/** Dot-separated paths to the string leaves of a catalog; any string for an untyped catalog. */
export type PluginCatalogKey<C> = string extends keyof C
  ? string
  : {
      [K in keyof C & string]: C[K] extends string
        ? K
        : C[K] extends object
          ? `${K}.${PluginCatalogKey<C[K]>}`
          : never;
    }[keyof C & string];

export interface PluginI18n<Catalog extends PluginCatalog> {
  /** Translates a key of this plugin's catalog; named values replace `{name}`. */
  t: (key: PluginCatalogKey<Catalog>, values?: Readonly<Record<string, string | number>>) => string;
  /** The panel's active locale; reactive. */
  readonly locale: Readonly<Ref<string>>;
}

/**
 * Translation for components the host mounts for the plugin. Pass the plugin's `en` catalog type
 * (`usePluginI18n<typeof en>()`) so unknown keys fail typechecking. It reads the host's translator
 * from the plugin context, so the SDK needs no i18n library.
 */
export function usePluginI18n<
  Catalog extends PluginCatalog = PluginCatalog,
>(): PluginI18n<Catalog> {
  const { t, locale } = usePluginContext();
  return { t, locale };
}
