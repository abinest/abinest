import type { PanelPluginDefinition } from "./types.js";
/** Typed identity: validates the entry object (only `setup` is allowed) and returns it unchanged. */
export declare function definePanelPlugin(definition: PanelPluginDefinition): PanelPluginDefinition;
export declare function parsePanelPluginDefinition(value: unknown): PanelPluginDefinition;
