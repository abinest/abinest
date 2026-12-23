import type { PanelPluginRuntimeCtx } from "./types.js";
/**
 * `Symbol.for` lets the host and every plugin bundle (each carries its own copy of this SDK)
 * agree on the key without importing each other.
 */
export declare const PLUGIN_CONTEXT_KEY: unique symbol;
export declare function usePluginContext(): PanelPluginRuntimeCtx;
