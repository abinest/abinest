import { z } from "zod";
export declare const pluginIdSchema: z.ZodString;
/** Where a plugin came from. A `LOCAL` plugin can be uninstalled only once its folder is gone. */
export declare const pluginInstallSourceSchema: z.ZodEnum<{
    REGISTRY: "REGISTRY";
    LOCAL: "LOCAL";
}>;
export type PluginInstallSource = z.infer<typeof pluginInstallSourceSchema>;
/** Install state of a plugin that has a `plugin_installs` row. `version` is the on-disk manifest, not a DB column. */
export declare const pluginInstallStateSchema: z.ZodObject<{
    enabled: z.ZodBoolean;
    running: z.ZodBoolean;
    version: z.ZodNullable<z.ZodString>;
    source: z.ZodEnum<{
        REGISTRY: "REGISTRY";
        LOCAL: "LOCAL";
    }>;
    present: z.ZodBoolean;
}, z.core.$strict>;
export type PluginInstallState = z.infer<typeof pluginInstallStateSchema>;
/** One registry release. `compatible` is decided by the host, never by the registry. */
export declare const pluginRegistryReleaseSchema: z.ZodObject<{
    version: z.ZodString;
    prerelease: z.ZodBoolean;
    publishedAt: z.ZodString;
    compatible: z.ZodBoolean;
}, z.core.$strict>;
export type PluginRegistryRelease = z.infer<typeof pluginRegistryReleaseSchema>;
/** A plugin as the registry index knows it. `releases` is newest first by semver. */
export declare const pluginRegistryEntrySchema: z.ZodObject<{
    repository: z.ZodString;
    latestVersion: z.ZodNullable<z.ZodString>;
    releases: z.ZodArray<z.ZodObject<{
        version: z.ZodString;
        prerelease: z.ZodBoolean;
        publishedAt: z.ZodString;
        compatible: z.ZodBoolean;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type PluginRegistryEntry = z.infer<typeof pluginRegistryEntrySchema>;
export declare const pluginListingTextSchema: z.ZodObject<{
    name: z.ZodNullable<z.ZodString>;
    description: z.ZodNullable<z.ZodString>;
    category: z.ZodNullable<z.ZodString>;
}, z.core.$strict>;
export type PluginListingText = z.infer<typeof pluginListingTextSchema>;
export declare const pluginListingSchema: z.ZodObject<{
    iconUrl: z.ZodNullable<z.ZodString>;
    screenshotUrls: z.ZodArray<z.ZodString>;
    changelogUrl: z.ZodNullable<z.ZodString>;
    name: z.ZodNullable<z.ZodString>;
    description: z.ZodNullable<z.ZodString>;
    category: z.ZodNullable<z.ZodString>;
}, z.core.$strict>;
export type PluginListing = z.infer<typeof pluginListingSchema>;
/**
 * Reads each field on its own, so a manifest this host cannot parse as a whole, such as one from a
 * later release, still yields its listing.
 */
export declare function readPluginListing(manifest: unknown): PluginListingText;
/** `install` is null without a row; `registry` is null when the index lacks the id or cannot be read. */
export declare const pluginListItemSchema: z.ZodObject<{
    pluginId: z.ZodString;
    install: z.ZodNullable<z.ZodObject<{
        enabled: z.ZodBoolean;
        running: z.ZodBoolean;
        version: z.ZodNullable<z.ZodString>;
        source: z.ZodEnum<{
            REGISTRY: "REGISTRY";
            LOCAL: "LOCAL";
        }>;
        present: z.ZodBoolean;
    }, z.core.$strict>>;
    registry: z.ZodNullable<z.ZodObject<{
        repository: z.ZodString;
        latestVersion: z.ZodNullable<z.ZodString>;
        releases: z.ZodArray<z.ZodObject<{
            version: z.ZodString;
            prerelease: z.ZodBoolean;
            publishedAt: z.ZodString;
            compatible: z.ZodBoolean;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    listing: z.ZodObject<{
        iconUrl: z.ZodNullable<z.ZodString>;
        screenshotUrls: z.ZodArray<z.ZodString>;
        changelogUrl: z.ZodNullable<z.ZodString>;
        name: z.ZodNullable<z.ZodString>;
        description: z.ZodNullable<z.ZodString>;
        category: z.ZodNullable<z.ZodString>;
    }, z.core.$strict>;
}, z.core.$strict>;
export type PluginListItem = z.infer<typeof pluginListItemSchema>;
export declare const pluginListSchema: z.ZodObject<{
    registry: z.ZodObject<{
        available: z.ZodBoolean;
    }, z.core.$strict>;
    data: z.ZodArray<z.ZodObject<{
        pluginId: z.ZodString;
        install: z.ZodNullable<z.ZodObject<{
            enabled: z.ZodBoolean;
            running: z.ZodBoolean;
            version: z.ZodNullable<z.ZodString>;
            source: z.ZodEnum<{
                REGISTRY: "REGISTRY";
                LOCAL: "LOCAL";
            }>;
            present: z.ZodBoolean;
        }, z.core.$strict>>;
        registry: z.ZodNullable<z.ZodObject<{
            repository: z.ZodString;
            latestVersion: z.ZodNullable<z.ZodString>;
            releases: z.ZodArray<z.ZodObject<{
                version: z.ZodString;
                prerelease: z.ZodBoolean;
                publishedAt: z.ZodString;
                compatible: z.ZodBoolean;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        listing: z.ZodObject<{
            iconUrl: z.ZodNullable<z.ZodString>;
            screenshotUrls: z.ZodArray<z.ZodString>;
            changelogUrl: z.ZodNullable<z.ZodString>;
            name: z.ZodNullable<z.ZodString>;
            description: z.ZodNullable<z.ZodString>;
            category: z.ZodNullable<z.ZodString>;
        }, z.core.$strict>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type PluginList = z.infer<typeof pluginListSchema>;
/** Without `version` the host installs the newest compatible non-prerelease release. */
export declare const installPluginSchema: z.ZodObject<{
    pluginId: z.ZodString;
    version: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type InstallPluginInput = z.infer<typeof installPluginSchema>;
export declare const updatePluginInstallSchema: z.ZodObject<{
    enabled: z.ZodBoolean;
}, z.core.$strict>;
export type UpdatePluginInstallInput = z.infer<typeof updatePluginInstallSchema>;
/** Query of `DELETE /plugins/:pluginId`. Query strings are text, so only `"true"`/`"false"` are accepted. */
export declare const uninstallPluginQuerySchema: z.ZodObject<{
    purgeData: z.ZodPipe<z.ZodDefault<z.ZodEnum<{
        true: "true";
        false: "false";
    }>>, z.ZodTransform<boolean, "true" | "false">>;
}, z.core.$strict>;
export type UninstallPluginQuery = z.output<typeof uninstallPluginQuerySchema>;
/** One running plugin that ships a panel entry. `script`/`style` are same-origin URLs that change with `version`. */
export declare const pluginUiEntrySchema: z.ZodObject<{
    pluginId: z.ZodString;
    version: z.ZodString;
    script: z.ZodString;
    style: z.ZodNullable<z.ZodString>;
}, z.core.$strict>;
export type PluginUiEntry = z.infer<typeof pluginUiEntrySchema>;
export declare const pluginUiListSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        pluginId: z.ZodString;
        version: z.ZodString;
        script: z.ZodString;
        style: z.ZodNullable<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type PluginUiList = z.infer<typeof pluginUiListSchema>;
export declare const pluginRoomTypeNameSchema: z.ZodString;
export declare const pluginRoomTypeSchema: z.ZodObject<{
    pluginId: z.ZodString;
    type: z.ZodString;
}, z.core.$strict>;
export type PluginRoomType = z.infer<typeof pluginRoomTypeSchema>;
export declare const pluginRoomTypeListSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        pluginId: z.ZodString;
        type: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type PluginRoomTypeList = z.infer<typeof pluginRoomTypeListSchema>;
