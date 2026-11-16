import { z } from "zod";

/** One installed plugin as returned to an admin. `version` is the on-disk manifest, not a DB column. */
export const pluginInstallItemSchema = z
  .object({
    pluginId: z.string().min(1).max(64),
    enabled: z.boolean(),
    running: z.boolean(),
    version: z.string().nullable(),
  })
  .strict();

export type PluginInstallItem = z.infer<typeof pluginInstallItemSchema>;

export const pluginInstallListSchema = z
  .object({
    data: z.array(pluginInstallItemSchema),
  })
  .strict();

export type PluginInstallList = z.infer<typeof pluginInstallListSchema>;

export const updatePluginInstallSchema = z
  .object({
    enabled: z.boolean(),
  })
  .strict();

export type UpdatePluginInstallInput = z.infer<typeof updatePluginInstallSchema>;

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
