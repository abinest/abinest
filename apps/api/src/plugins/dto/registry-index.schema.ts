import { z } from "zod";

// The registry is owned by another repository and may add fields at any time, so every object
// passes unknown keys through. `manifest` stays unknown here: a release with a manifest this host
// cannot parse is still listed (as incompatible) instead of rejecting the whole index.

const registryAssetSchema = z.looseObject({
  name: z.string().min(1),
  url: z.string().min(1),
});

export const registryReleaseSchema = z.looseObject({
  version: z.string().min(1),
  prerelease: z.boolean(),
  publishedAt: z.string().min(1),
  manifest: z.unknown(),
  assets: z.looseObject({
    archive: registryAssetSchema,
    checksum: registryAssetSchema,
  }),
});

export type RegistryRelease = z.infer<typeof registryReleaseSchema>;

const registryPluginSchema = z.looseObject({
  repository: z.string().min(1),
  releases: z.array(registryReleaseSchema),
});

export const registryIndexSchema = z.looseObject({
  formatVersion: z.literal(1),
  plugins: z.record(z.string(), registryPluginSchema),
});

export type RegistryIndex = z.infer<typeof registryIndexSchema>;
