import { z } from "zod";

import { type PluginDefinition } from "./types.js";

const pluginDefinitionSchema: z.ZodType<PluginDefinition> = z
  .object({
    start: z.custom<PluginDefinition["start"]>((value) => typeof value === "function", {
      message: "start must be a function",
    }),
    stop: z
      .custom<NonNullable<PluginDefinition["stop"]>>((value) => typeof value === "function", {
        message: "stop must be a function",
      })
      .optional(),
  })
  .strict();

/** Typed identity: validates the plugin object and returns it unchanged. */
export function definePlugin(definition: PluginDefinition): PluginDefinition {
  return pluginDefinitionSchema.parse(definition);
}

export function parsePluginDefinition(value: unknown): PluginDefinition {
  return pluginDefinitionSchema.parse(value);
}
