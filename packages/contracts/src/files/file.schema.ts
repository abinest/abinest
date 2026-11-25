import { z } from "zod";

/** MIME types accepted by the file upload primitive. */
export const FILE_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export type FileAllowedMimeType = (typeof FILE_ALLOWED_MIME_TYPES)[number];

export const fileAllowedMimeTypeSchema = z.enum(FILE_ALLOWED_MIME_TYPES);

/** Max upload size in bytes (10 MiB). */
export const FILE_MAX_BYTE_SIZE = 10_485_760;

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
