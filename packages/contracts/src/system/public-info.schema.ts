import { z } from "zod";

import { SYSTEM_SETTINGS } from "./settings.schema";

/** `GET /system/public`. Readable without a session, so every field added here is public. */
export const publicInstanceInfoSchema = z
  .object({ appName: SYSTEM_SETTINGS.general.fields.shape.appName })
  .strict();

export type PublicInstanceInfo = z.infer<typeof publicInstanceInfoSchema>;
