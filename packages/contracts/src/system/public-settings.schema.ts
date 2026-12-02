import { z } from "zod";

import { passwordComplexitySchema } from "../auth/password-policy.schema";
import { uploadLimitsSchema } from "../files/upload.schema";

import { SYSTEM_SETTINGS } from "./settings.schema";

/** `GET /system/public`. Readable without a session, so every field added here is public. */
export const publicSettingsSchema = z
  .object({
    appName: SYSTEM_SETTINGS.general.fields.shape.appName,
    /** Effective value: LiveKit is configured and the `calls` setting is on. */
    callsEnabled: z.boolean(),
    uploadLimits: uploadLimitsSchema,
    access: SYSTEM_SETTINGS.access.fields
      .pick({ registration: true, projectCreation: true, maxJoinLinkDuration: true })
      .strict(),
    passwordPolicy: passwordComplexitySchema,
    /** Effective value: mail is enabled, so a reset code can be delivered. */
    passwordResetEnabled: z.boolean(),
  })
  .strict();

export type PublicSettings = z.infer<typeof publicSettingsSchema>;
