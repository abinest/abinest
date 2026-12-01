import { z } from "zod";

/**
 * File metadata returned by upload and get.
 * Never includes `storageKey` or `uploadedById`. Access policy lives in wrappers.
 */
export const fileSchema = z.object({
  id: z.string(),
  originalName: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});

export type File = z.infer<typeof fileSchema>;
