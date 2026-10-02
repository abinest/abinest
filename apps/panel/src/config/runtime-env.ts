import { z } from "zod";

/**
 * Public runtime config injected via `/env.js` (`window.__ENV__`).
 * Prefer a same-origin path (`/api/v1`) so Vite (dev) / nginx (Docker) can proxy
 * `/api` to the Nest API — absolute URLs remain supported when needed.
 */
const apiBaseUrlSchema = z
  .string()
  .min(1)
  .refine(
    (value) => value.startsWith("/") || URL.canParse(value),
    "API_BASE_URL must be an absolute URL or a path starting with /",
  );

const runtimeEnvSchema = z.object({
  API_BASE_URL: apiBaseUrlSchema,
  APP_ENV: z.enum(["development", "staging", "production"]).default("production"),
});

export type RuntimeEnv = z.infer<typeof runtimeEnvSchema>;

function resolveRawEnv(): Record<string, unknown> {
  const injected = window.__ENV__;
  return {
    API_BASE_URL: injected?.API_BASE_URL ?? import.meta.env.VITE_API_BASE_URL ?? "/api/v1",
    APP_ENV: injected?.APP_ENV ?? import.meta.env.MODE,
  };
}

/** Validated once at module load (after synchronous `/env.js` in index.html). */
export const runtimeEnv: RuntimeEnv = runtimeEnvSchema.parse(resolveRawEnv());
