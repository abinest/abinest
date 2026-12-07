import validRange from "semver/ranges/valid";
import { z } from "zod";

export const PLUGIN_ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const PLUGIN_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
export const PLUGIN_ROOM_TYPE_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;

// semver.validRange maps "" to "*", which would turn an empty field into "any version" by accident.
const semverRangeSchema = z
  .string()
  .min(1)
  .refine((range) => validRange(range) !== null, { message: "Invalid semver range" });

export const pluginEnginesSchema = z
  .object({
    core: semverRangeSchema,
    sdk: semverRangeSchema,
  })
  .strict();

export const pluginManifestSchema = z
  .object({
    id: z.string().min(1).max(64).regex(PLUGIN_ID_PATTERN),
    version: z.string().regex(PLUGIN_VERSION_PATTERN),
    engines: pluginEnginesSchema,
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

export type PluginEngines = z.infer<typeof pluginEnginesSchema>;
export type PluginManifest = z.infer<typeof pluginManifestSchema>;

export const PLUGIN_ENTRY = "dist/index.js";
export const PLUGIN_UI_ENTRY = "dist/ui.js";
export const PLUGIN_UI_STYLE = "dist/ui.css";
