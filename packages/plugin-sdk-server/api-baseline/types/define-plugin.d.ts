import { type PluginDefinition } from "./types.js";
/** Typed identity: validates the plugin object and returns it unchanged. */
export declare function definePlugin(definition: PluginDefinition): PluginDefinition;
export declare function parsePluginDefinition(value: unknown): PluginDefinition;
