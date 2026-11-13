import { z } from "zod";

/**
 * Wire contract between the API main thread (host) and a plugin worker.
 * Imported by both sides, so it must stay free of Nest, Prisma and config.
 */

export const pluginWorkerDataSchema = z.object({
  pluginId: z.string().min(1),
  version: z.string(),
  root: z.string().min(1),
  entry: z.string().min(1),
  db: z.object({
    url: z.string().min(1),
    schema: z.string().min(1),
    migrate: z.boolean(),
  }),
});

export type PluginWorkerData = z.infer<typeof pluginWorkerDataSchema>;

export const pluginRegistrationsSchema = z.object({
  routes: z.array(
    z.object({
      method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
      path: z.string(),
      auth: z.enum(["session", "public"]).optional(),
      handlerId: z.number().int().nonnegative(),
    }),
  ),
  commands: z.array(
    z.object({
      name: z.string(),
      handlerId: z.number().int().nonnegative(),
    }),
  ),
});

export type PluginRegistrations = z.infer<typeof pluginRegistrationsSchema>;

export type PluginLogLevel = "info" | "warn" | "error";

/** Functions the host exposes to a worker. */
export interface HostFns {
  /** Fire-and-forget: registered as an event so the worker never waits. */
  log(level: PluginLogLevel, message: string): void;
  sendMessage(input: { roomId: string; body: string }): Promise<unknown>;
}

/** Functions a worker exposes to the host. */
export interface WorkerFns {
  start(): Promise<PluginRegistrations>;
  stop(): Promise<void>;
  invoke(handlerId: number, payload: unknown): Promise<unknown>;
  ping(): "pong";
}

export const HOST_EVENT_NAMES: ["log"] = ["log"];

/**
 * birpc `onGeneralError` for both ends. It also fires on the *calling* side when the remote
 * replies with an error (no `functionName`); swallowing that would turn rejections into
 * `undefined`. Only reply-side failures (e.g. a result that cannot be cloned) are handled:
 * returning true makes birpc answer with the error instead of leaving the caller waiting.
 */
export function replyErrorHandler(
  log: (message: string) => void,
): (error: Error, functionName?: string) => boolean {
  return (error, functionName) => {
    if (functionName === undefined) {
      return false;
    }
    log(`reply to "${functionName}" failed: ${error.message}`);
    return true;
  };
}
