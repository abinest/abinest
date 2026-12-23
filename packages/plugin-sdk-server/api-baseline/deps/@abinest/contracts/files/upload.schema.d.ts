import { z } from "zod";
export declare const UPLOAD_MIN_CONFIGURABLE_BYTE_SIZE = 1048576;
/** 2047 MiB, the last whole MiB that fits the 32-bit `File.byteSize` column. */
export declare const UPLOAD_BYTE_SIZE_CEILING = 2146435072;
export declare const UPLOAD_DEFAULT_MAX_BYTE_SIZE = 10485760;
export declare const UPLOAD_MAX_ALLOWED_EXTENSIONS = 200;
export declare const allowedExtensionSchema: z.ZodString;
/** `null` means unrestricted, both for the extension list and the attachment count. */
export declare const uploadLimitsSchema: z.ZodObject<{
    maxByteSize: z.ZodNumber;
    allowedExtensions: z.ZodNullable<z.ZodArray<z.ZodString>>;
    maxAttachments: z.ZodNullable<z.ZodNumber>;
}, z.core.$strict>;
export type UploadLimits = z.infer<typeof uploadLimitsSchema>;
/** A preset replaces the admin limits on its route. It matches the declared MIME type. */
export declare const UPLOAD_PRESETS: {
    readonly image: {
        readonly maxByteSize: 5242880;
        readonly mimeTypes: readonly ["image/jpeg", "image/png", "image/gif", "image/webp"];
    };
};
export type UploadPreset = keyof typeof UPLOAD_PRESETS;
/** Anything else is served as a download: SVG and HTML could run script on the panel's origin. */
export declare const INLINE_MIME_TYPES: readonly ["image/jpeg", "image/png", "image/gif", "image/webp"];
/** Lowercased text after the last dot, or `null`. Pass the full name, before any truncation. */
export declare function fileExtensionOf(name: string): string | null;
