import { z } from "zod";
export declare const PLUGIN_ID_PATTERN: RegExp;
export declare const PLUGIN_VERSION_PATTERN: RegExp;
export declare const PLUGIN_ROOM_TYPE_PATTERN: RegExp;
export declare const PLUGIN_CATEGORIES: readonly ["communication", "meetings", "project-management", "time-tracking", "productivity", "knowledge", "developer-tools", "devops", "hr", "finance", "customer-support", "culture", "other"];
export type PluginCategory = (typeof PLUGIN_CATEGORIES)[number];
export declare const PLUGIN_LISTING_LIMITS: {
    readonly nameLength: 80;
    readonly descriptionLength: 200;
    readonly categoryLength: 32;
    readonly iconBytes: number;
    readonly screenshotBytes: number;
    readonly screenshots: 8;
    readonly changelogBytes: number;
};
export declare const pluginEnginesSchema: z.ZodObject<{
    core: z.ZodString;
    sdk: z.ZodString;
}, z.core.$strict>;
export declare const pluginManifestSchema: z.ZodObject<{
    id: z.ZodString;
    version: z.ZodString;
    engines: z.ZodObject<{
        core: z.ZodString;
        sdk: z.ZodString;
    }, z.core.$strict>;
    persona: z.ZodOptional<z.ZodObject<{
        name: z.ZodString;
    }, z.core.$strict>>;
    storage: z.ZodOptional<z.ZodBoolean>;
    ui: z.ZodOptional<z.ZodBoolean>;
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    category: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type PluginEngines = z.infer<typeof pluginEnginesSchema>;
export type PluginManifest = z.infer<typeof pluginManifestSchema>;
export declare const PLUGIN_ENTRY = "dist/index.js";
export declare const PLUGIN_UI_ENTRY = "dist/ui.js";
export declare const PLUGIN_UI_STYLE = "dist/ui.css";
