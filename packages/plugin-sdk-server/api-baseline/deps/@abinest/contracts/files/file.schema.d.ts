import { z } from "zod";
/**
 * File metadata returned by upload and get.
 * Never includes `storageKey` or `uploadedById`. Access policy lives in wrappers.
 */
export declare const fileSchema: z.ZodObject<{
    id: z.ZodString;
    originalName: z.ZodString;
    mimeType: z.ZodString;
    byteSize: z.ZodNumber;
    createdAt: z.ZodString;
}, z.core.$strip>;
export type File = z.infer<typeof fileSchema>;
