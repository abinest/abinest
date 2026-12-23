import {
  type PluginAppCtx,
  type PluginChannelDefinition,
  type PluginCommand,
  type PluginDb,
  type PluginLogger,
  type PluginRoomTypeDefinition,
  type PluginRoute,
} from "@abinest/plugin-sdk-server";
import { z } from "zod";

/**
 * Wire contract between the API main thread (host) and a plugin worker.
 * Imported by both sides, so it must stay free of Nest, Prisma and config.
 *
 * Shapes come from `@abinest/plugin-sdk-server`. The zod schemas only add runtime validation at
 * the worker boundary; the `Assert<Equal<...>>` aliases fail typecheck if a schema drifts from
 * the SDK type it validates.
 */

// `Required` makes a dropped optional key count; plain mutual assignability would ignore it.
type Equal<A, B> = [Required<A>] extends [Required<B>]
  ? [Required<B>] extends [Required<A>]
    ? true
    : false
  : false;
type Assert<T extends true> = T;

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

export interface PluginWorkerData {
  pluginId: string;
  version: string;
  root: string;
  entry: string;
  db: PluginDb;
}

type WorkerDataWire = z.infer<typeof pluginWorkerDataSchema>;
type _WorkerDataMatchesSdk = Assert<Equal<WorkerDataWire, PluginWorkerData>>;
type _WorkerDbMatchesSdk = Assert<Equal<WorkerDataWire["db"], PluginDb>>;

// Inlined so the worker bundle does not load contracts at runtime; the Asserts below catch drift.
const roomKindsSchema = z
  .array(z.enum(["ANNOUNCEMENT", "CHAT", "PRIVATE", "GROUP", "PLUGIN"]))
  .readonly()
  .optional();

export const pluginRegistrationsSchema = z.object({
  routes: z.array(
    z.object({
      method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
      path: z.string(),
      auth: z.enum(["session", "public"]).optional(),
      scope: z.enum(["room", "embed"]).optional(),
      roomKinds: roomKindsSchema,
      handlerId: z.number().int().nonnegative(),
    }),
  ),
  commands: z.array(
    z.object({
      name: z.string(),
      description: z.string().optional(),
      handlerId: z.number().int().nonnegative(),
    }),
  ),
  roomTypes: z
    // Same grammar as `PLUGIN_ROOM_TYPE_PATTERN`, inlined for the same reason as `roomKinds`.
    .array(z.object({ type: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/) }))
    .refine((items) => new Set(items.map((item) => item.type)).size === items.length, {
      message: "Duplicate plugin room type",
    }),
  channels: z
    .array(
      z.object({
        // Same grammar as `PLUGIN_CHANNEL_NAME_PATTERN`.
        name: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/),
        scope: z.literal("room").optional(),
        roomKinds: roomKindsSchema,
        authorizeHandlerId: z.number().int().nonnegative().optional(),
      }),
    )
    .refine((items) => new Set(items.map((item) => item.name)).size === items.length, {
      message: "Duplicate plugin channel",
    }),
});

interface HandlerRef {
  handlerId: number;
}

type RouteRegistration = Pick<PluginRoute, "method" | "path" | "auth" | "scope" | "roomKinds"> &
  HandlerRef;
type CommandRegistration = Pick<PluginCommand, "name" | "description"> & HandlerRef;
type ChannelRegistration = Pick<PluginChannelDefinition, "name" | "scope" | "roomKinds"> & {
  authorizeHandlerId?: number;
};

export interface PluginRegistrations {
  routes: RouteRegistration[];
  commands: CommandRegistration[];
  roomTypes: PluginRoomTypeDefinition[];
  channels: ChannelRegistration[];
}

type RegistrationsWire = z.infer<typeof pluginRegistrationsSchema>;
type _RoutesMatchSdk = Assert<Equal<RegistrationsWire["routes"][number], RouteRegistration>>;
type _CommandsMatchSdk = Assert<Equal<RegistrationsWire["commands"][number], CommandRegistration>>;
type _RoomTypesMatchSdk = Assert<
  Equal<RegistrationsWire["roomTypes"][number], PluginRoomTypeDefinition>
>;
type _ChannelsMatchSdk = Assert<Equal<RegistrationsWire["channels"][number], ChannelRegistration>>;

export type PluginLogLevel = keyof PluginLogger;

/** Functions the host exposes to a worker. */
export interface HostFns {
  /** Fire-and-forget: registered as an event so the worker never waits. */
  log(level: PluginLogLevel, message: string): void;
  /** Fire-and-forget, like `log`. */
  deprecatedCall(name: string, guidance: string): void;
  sendMessage(input: Parameters<PluginAppCtx["messages"]["send"]>[0]): Promise<unknown>;
  createEmbed(input: Parameters<PluginAppCtx["embeds"]["create"]>[0]): Promise<{ id: string }>;
  publishChannel: PluginAppCtx["realtime"]["publish"];
  kickChannel: PluginAppCtx["realtime"]["kick"];
  closeChannel: PluginAppCtx["realtime"]["close"];
  lookupUsers: PluginAppCtx["users"]["get"];
  searchUsers: PluginAppCtx["users"]["search"];
  getProject: PluginAppCtx["projects"]["get"];
  listProjectMembers: PluginAppCtx["projects"]["members"];
  getRoom: PluginAppCtx["rooms"]["get"];
  listRoomParticipants: PluginAppCtx["rooms"]["participants"];
}

/** Result a worker returns instead of rejecting when a handler throws a branded `PluginHttpError`. */
export interface PluginHttpErrorResult {
  pluginHttpError: { status: number; code: string; message: string };
}

const pluginHttpErrorResultSchema = z.object({
  pluginHttpError: z.object({
    // Same limits as `PluginHttpError`, so a plugin cannot reach 401 or 5xx through the result.
    status: z.union([
      z.literal(400),
      z.literal(403),
      z.literal(404),
      z.literal(409),
      z.literal(422),
    ]),
    code: z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/),
    message: z.string(),
  }),
});

/** The rejection a handler result carries, or `undefined` for any other result. */
export function readPluginHttpError(
  result: unknown,
): PluginHttpErrorResult["pluginHttpError"] | undefined {
  const parsed = pluginHttpErrorResultSchema.safeParse(result);
  return parsed.success ? parsed.data.pluginHttpError : undefined;
}

/** Functions a worker exposes to the host. */
export interface WorkerFns {
  start(): Promise<PluginRegistrations>;
  stop(): Promise<void>;
  invoke(handlerId: number, payload: unknown): Promise<unknown>;
  ping(): "pong";
}

export const HOST_EVENT_NAMES: ["log", "deprecatedCall"] = ["log", "deprecatedCall"];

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
