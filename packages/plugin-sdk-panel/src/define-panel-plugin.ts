import type { PanelPluginDefinition } from "./types.js";

/** Typed identity: validates the entry object (only `setup` is allowed) and returns it unchanged. */
export function definePanelPlugin(definition: PanelPluginDefinition): PanelPluginDefinition {
  return parsePanelPluginDefinition(definition);
}

export function parsePanelPluginDefinition(value: unknown): PanelPluginDefinition {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("panel plugin must be an object");
  }
  const keys = Object.keys(value);
  const extra = keys.filter((key) => key !== "setup");
  if (extra.length > 0) {
    throw new TypeError(`panel plugin has unknown keys: ${extra.join(", ")}`);
  }
  if (typeof (value as { setup?: unknown }).setup !== "function") {
    throw new TypeError("setup must be a function");
  }
  return value as PanelPluginDefinition;
}
