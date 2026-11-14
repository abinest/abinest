import { z } from "zod";

export const PLUGIN_ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const PLUGIN_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

export const pluginManifestSchema = z
  .object({
    id: z.string().min(1).max(64).regex(PLUGIN_ID_PATTERN),
    version: z.string().regex(PLUGIN_VERSION_PATTERN),
    persona: z
      .object({
        name: z.string().trim().min(1).max(120),
      })
      .strict()
      .optional(),
    storage: z.boolean().optional(),
    ui: z.boolean().optional(),
  })
  .strict();

export type PluginManifest = z.infer<typeof pluginManifestSchema>;

export const PLUGIN_ENTRY = "dist/index.js";
export const PLUGIN_UI_ENTRY = "dist/ui.js";
export const PLUGIN_UI_STYLE = "dist/ui.css";
