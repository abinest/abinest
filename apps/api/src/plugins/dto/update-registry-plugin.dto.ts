import { z } from "zod";

/**
 * Update always targets the registry's latest release, so the body is absent or `{}`. Express 5
 * leaves `req.body` undefined for a request without a body.
 */
export const updateRegistryPluginSchema = z.object({}).strict().optional();
