import { z } from "zod";
/** `GET /system/public`. Readable without a session, so every field added here is public. */
export declare const publicSettingsSchema: z.ZodObject<{
    appName: z.ZodString;
    callsEnabled: z.ZodBoolean;
    uploadLimits: z.ZodObject<{
        maxByteSize: z.ZodNumber;
        allowedExtensions: z.ZodNullable<z.ZodArray<z.ZodString>>;
        maxAttachments: z.ZodNullable<z.ZodNumber>;
    }, z.core.$strict>;
    access: z.ZodObject<{
        registration: z.ZodEnum<{
            closed: "closed";
            open: "open";
            invitation: "invitation";
        }>;
        projectCreation: z.ZodEnum<{
            everyone: "everyone";
            admins: "admins";
        }>;
        maxJoinLinkDuration: z.ZodEnum<{
            unlimited: "unlimited";
            "30d": "30d";
            "7d": "7d";
            "1d": "1d";
            "1h": "1h";
        }>;
    }, z.core.$strict>;
    passwordPolicy: z.ZodObject<{
        minLength: z.ZodNumber;
        requireUppercase: z.ZodBoolean;
        requireLowercase: z.ZodBoolean;
        requireDigit: z.ZodBoolean;
        requireSymbol: z.ZodBoolean;
    }, z.core.$strict>;
    passwordResetEnabled: z.ZodBoolean;
}, z.core.$strict>;
export type PublicSettings = z.infer<typeof publicSettingsSchema>;
