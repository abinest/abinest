import { z } from "zod";

import {
  PLUGIN_ID_PATTERN,
  PLUGIN_ROOM_TYPE_PATTERN,
  PLUGIN_VERSION_PATTERN,
  pluginManifestSchema,
} from "./manifest.schema";

export const pluginIdSchema = z.string().min(1).max(64).regex(PLUGIN_ID_PATTERN);
const pluginVersionSchema = z.string().regex(PLUGIN_VERSION_PATTERN);

/** Where a plugin came from. A `LOCAL` plugin can be uninstalled only once its folder is gone. */
export const pluginInstallSourceSchema = z.enum(["REGISTRY", "LOCAL"]);

export type PluginInstallSource = z.infer<typeof pluginInstallSourceSchema>;

/** Install state of a plugin that has a `plugin_installs` row. `version` is the on-disk manifest, not a DB column. */
export const pluginInstallStateSchema = z
  .object({
    enabled: z.boolean(),
    running: z.boolean(),
    version: z.string().nullable(),
    source: pluginInstallSourceSchema,
    present: z.boolean(),
  })
  .strict();

export type PluginInstallState = z.infer<typeof pluginInstallStateSchema>;

/** One registry release. `compatible` is decided by the host, never by the registry. */
export const pluginRegistryReleaseSchema = z
  .object({
    version: z.string().min(1),
    prerelease: z.boolean(),
    publishedAt: z.string().min(1),
    compatible: z.boolean(),
  })
  .strict();

export type PluginRegistryRelease = z.infer<typeof pluginRegistryReleaseSchema>;

/** A plugin as the registry index knows it. `releases` is newest first by semver. */
export const pluginRegistryEntrySchema = z
  .object({
    repository: z.string().min(1),
    latestVersion: z.string().nullable(),
    releases: z.array(pluginRegistryReleaseSchema),
  })
  .strict();

export type PluginRegistryEntry = z.infer<typeof pluginRegistryEntrySchema>;

export const pluginListingTextSchema = z
  .object({
    name: z.string().nullable(),
    description: z.string().nullable(),
    category: z.string().nullable(),
  })
  .strict();

export type PluginListingText = z.infer<typeof pluginListingTextSchema>;

export const pluginListingSchema = z
  .object({
    ...pluginListingTextSchema.shape,
    iconUrl: z.string().nullable(),
    screenshotUrls: z.array(z.string()),
    changelogUrl: z.string().nullable(),
  })
  .strict();

export type PluginListing = z.infer<typeof pluginListingSchema>;

const { name, description, category } = pluginManifestSchema.shape;
const manifestListingSchema = z.object({
  name: name.catch(undefined),
  description: description.catch(undefined),
  category: category.catch(undefined),
});

/**
 * Reads each field on its own, so a manifest this host cannot parse as a whole, such as one from a
 * later release, still yields its listing.
 */
export function readPluginListing(manifest: unknown): PluginListingText {
  const { data } = manifestListingSchema.safeParse(manifest);
  return {
    name: data?.name ?? null,
    description: data?.description ?? null,
    category: data?.category ?? null,
  };
}

/** `install` is null without a row; `registry` is null when the index lacks the id or cannot be read. */
export const pluginListItemSchema = z
  .object({
    pluginId: z.string().min(1).max(64),
    install: pluginInstallStateSchema.nullable(),
    registry: pluginRegistryEntrySchema.nullable(),
    listing: pluginListingSchema,
  })
  .strict();

export type PluginListItem = z.infer<typeof pluginListItemSchema>;

export const pluginListSchema = z
  .object({
    registry: z.object({ available: z.boolean() }).strict(),
    data: z.array(pluginListItemSchema),
  })
  .strict();

export type PluginList = z.infer<typeof pluginListSchema>;

/** Without `version` the host installs the newest compatible non-prerelease release. */
export const installPluginSchema = z
  .object({
    pluginId: pluginIdSchema,
    version: pluginVersionSchema.optional(),
  })
  .strict();

export type InstallPluginInput = z.infer<typeof installPluginSchema>;

export const updatePluginInstallSchema = z
  .object({
    enabled: z.boolean(),
  })
  .strict();

export type UpdatePluginInstallInput = z.infer<typeof updatePluginInstallSchema>;

/** Query of `DELETE /plugins/:pluginId`. Query strings are text, so only `"true"`/`"false"` are accepted. */
export const uninstallPluginQuerySchema = z
  .object({
    purgeData: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
  })
  .strict();

export type UninstallPluginQuery = z.output<typeof uninstallPluginQuerySchema>;

/** One running plugin that ships a panel entry. `script`/`style` are same-origin URLs that change with `version`. */
export const pluginUiEntrySchema = z
  .object({
    pluginId: z.string().min(1).max(64),
    version: z.string().min(1),
    script: z.string().min(1),
    style: z.string().min(1).nullable(),
  })
  .strict();

export type PluginUiEntry = z.infer<typeof pluginUiEntrySchema>;

export const pluginUiListSchema = z
  .object({
    data: z.array(pluginUiEntrySchema),
  })
  .strict();

export type PluginUiList = z.infer<typeof pluginUiListSchema>;

export const pluginRoomTypeNameSchema = z.string().regex(PLUGIN_ROOM_TYPE_PATTERN);

export const pluginRoomTypeSchema = z
  .object({
    pluginId: z.string().min(1).max(64),
    type: pluginRoomTypeNameSchema,
  })
  .strict();

export type PluginRoomType = z.infer<typeof pluginRoomTypeSchema>;

export const pluginRoomTypeListSchema = z
  .object({
    data: z.array(pluginRoomTypeSchema),
  })
  .strict();

export type PluginRoomTypeList = z.infer<typeof pluginRoomTypeListSchema>;
