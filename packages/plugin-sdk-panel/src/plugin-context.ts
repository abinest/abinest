import { inject } from "vue";

import type { PanelPluginRuntimeCtx } from "./types.js";

/**
 * `Symbol.for` lets the host and every plugin bundle (each carries its own copy of this SDK)
 * agree on the key without importing each other.
 */
export const PLUGIN_CONTEXT_KEY = Symbol.for("abinest.plugin-context");

export function usePluginContext(): PanelPluginRuntimeCtx {
  const ctx = inject<PanelPluginRuntimeCtx | undefined>(PLUGIN_CONTEXT_KEY, undefined);
  if (!ctx) {
    throw new Error(
      "usePluginContext() must be called inside a component rendered by a panel slot",
    );
  }
  return ctx;
}
