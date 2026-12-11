import validRange from "semver/ranges/valid";
import { z } from "zod";

export const PLUGIN_ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const PLUGIN_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
export const PLUGIN_ROOM_TYPE_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;

export const PLUGIN_CATEGORIES = [
  "communication",
  "meetings",
  "project-management",
  "time-tracking",
  "productivity",
  "knowledge",
  "developer-tools",
  "devops",
  "hr",
  "finance",
  "customer-support",
  "culture",
  "other",
] as const;

export type PluginCategory = (typeof PLUGIN_CATEGORIES)[number];

// The plugin registry enforces the same numbers on the files it copies.
export const PLUGIN_LISTING_LIMITS = {
  nameLength: 80,
  descriptionLength: 200,
  categoryLength: 32,
  iconBytes: 256 * 1024,
  screenshotBytes: 2 * 1024 * 1024,
  screenshots: 8,
  changelogBytes: 256 * 1024,
} as const;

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
    name: z.string().trim().min(1).max(PLUGIN_LISTING_LIMITS.nameLength).optional(),
    description: z.string().trim().min(1).max(PLUGIN_LISTING_LIMITS.descriptionLength).optional(),
    // Not limited to PLUGIN_CATEGORIES, so a later category stays loadable on this host.
    category: z
      .string()
      .max(PLUGIN_LISTING_LIMITS.categoryLength)
      .regex(/^[a-z]+(-[a-z]+)*$/)
      .optional(),
  })
  .strict();

export type PluginEngines = z.infer<typeof pluginEnginesSchema>;
export type PluginManifest = z.infer<typeof pluginManifestSchema>;

export const PLUGIN_ENTRY = "dist/index.js";
export const PLUGIN_UI_ENTRY = "dist/ui.js";
export const PLUGIN_UI_STYLE = "dist/ui.css";
