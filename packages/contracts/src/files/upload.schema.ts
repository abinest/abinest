import { z } from "zod";

import { AVATAR_ALLOWED_MIME_TYPES, AVATAR_MAX_BYTE_SIZE } from "../auth/auth.schema";

export const UPLOAD_MIN_CONFIGURABLE_BYTE_SIZE = 1_048_576;

/** The API buffers an upload in memory, so admins cannot raise the limit past this. */
export const UPLOAD_BYTE_SIZE_CEILING = 52_428_800;

export const UPLOAD_DEFAULT_MAX_BYTE_SIZE = 10_485_760;

export const UPLOAD_MAX_ALLOWED_EXTENSIONS = 200;

export const allowedExtensionSchema = z.string().regex(/^[a-z0-9][a-z0-9_+-]{0,31}$/);

/** `null` means unrestricted, both for the extension list and the attachment count. */
export const uploadLimitsSchema = z
  .object({
    maxByteSize: z
      .number()
      .int()
      .min(UPLOAD_MIN_CONFIGURABLE_BYTE_SIZE)
      .max(UPLOAD_BYTE_SIZE_CEILING),
    allowedExtensions: z
      .array(allowedExtensionSchema)
      .min(1)
      .max(UPLOAD_MAX_ALLOWED_EXTENSIONS)
      .refine((entries) => new Set(entries).size === entries.length, {
        message: "extensions must be unique",
      })
      .nullable(),
    maxAttachments: z.number().int().min(1).nullable(),
  })
  .strict();

export type UploadLimits = z.infer<typeof uploadLimitsSchema>;

/** A preset replaces the admin limits on its route. It matches the declared MIME type. */
export const UPLOAD_PRESETS = {
  image: { maxByteSize: AVATAR_MAX_BYTE_SIZE, mimeTypes: AVATAR_ALLOWED_MIME_TYPES },
} as const;

export type UploadPreset = keyof typeof UPLOAD_PRESETS;

/** Anything else is served as a download: SVG and HTML could run script on the panel's origin. */
export const INLINE_MIME_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

/** Lowercased text after the last dot, or `null`. Pass the full name, before any truncation. */
export function fileExtensionOf(name: string): string | null {
  const dot = name.lastIndexOf(".");
  if (dot === -1 || dot === name.length - 1) {
    return null;
  }
  return name.slice(dot + 1).toLowerCase();
}
