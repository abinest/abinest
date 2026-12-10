import { pathToFileURL } from "node:url";
import { parentPort, workerData } from "node:worker_threads";

import {
  isPluginHttpError,
  parsePluginDefinition,
  type PluginAppCtx,
  type PluginChannelDefinition,
  type PluginCommand,
  type PluginDefinition,
  type PluginRoute,
} from "@abinest/plugin-sdk-server";
import { createBirpc } from "birpc";

import {
  HOST_EVENT_NAMES,
  pluginWorkerDataSchema,
  replyErrorHandler,
  type HostFns,
  type PluginLogLevel,
  type PluginRegistrations,
  type WorkerFns,
} from "./plugin-worker.protocol";

// Runs inside the plugin's worker thread. Keep imports minimal: no Nest, Prisma or config.

const port = parentPort;
if (!port) {
  throw new Error("plugin-worker.entry must run inside a worker thread");
}

const data = pluginWorkerDataSchema.parse(workerData);

type Handler = (payload: never) => unknown;

const handlers = new Map<number, Handler>();
const routes: PluginRegistrations["routes"] = [];
const commands: PluginRegistrations["commands"] = [];
const roomTypes: PluginRegistrations["roomTypes"] = [];
const channels: PluginRegistrations["channels"] = [];
let nextHandlerId = 0;
let allowRegister = true;
let definition: PluginDefinition | undefined;

const host = createBirpc<HostFns, WorkerFns>(
  {
    start: async () => {
      const loaded: unknown = await import(pathToFileURL(data.entry).href);
      definition = parsePluginDefinition(defaultExport(loaded));
      try {
        await definition.start(createCtx());
      } finally {
        allowRegister = false;
      }
      return { routes, commands, roomTypes, channels };
    },
    stop: async () => {
      allowRegister = false;
      await definition?.stop?.();
    },
    invoke: async (handlerId, payload) => {
      const handler = handlers.get(handlerId);
      if (!handler) {
        throw new Error(`unknown handler ${handlerId}`);
      }
      try {
        return await handler(payload as never);
      } catch (error) {
        // Class identity is lost across the worker boundary, so a deliberate rejection travels as data.
        if (isPluginHttpError(error)) {
          const { status, code, message } = error;
          return { pluginHttpError: { status, code, message } };
        }
        throw error;
      }
    },
    ping: () => "pong",
  },
  {
    post: (message) => {
      port.postMessage(message);
    },
    on: (listener) => {
      port.on("message", listener);
    },
    off: (listener) => {
      port.off("message", listener);
    },
    eventNames: HOST_EVENT_NAMES,
    timeout: -1,
    onGeneralError: replyErrorHandler((message) => {
      log("error", message);
    }),
  },
);

function log(level: PluginLogLevel, message: string): void {
  void host.log(level, message);
}

function assertCanRegister(): void {
  if (!allowRegister) {
    throw new Error("plugin is stopped");
  }
}

function register(handle: Handler): number {
  assertCanRegister();
  const id = nextHandlerId++;
  handlers.set(id, handle);
  return id;
}

function createCtx(): PluginAppCtx {
  return {
    pluginId: data.pluginId,
    version: data.version,
    root: data.root,
    db: data.db,
    log: {
      info: (message) => {
        log("info", message);
      },
      warn: (message) => {
        log("warn", message);
      },
      error: (message) => {
        log("error", message);
      },
    },
    routes: {
      register: (route: PluginRoute) => {
        const handlerId = register(route.handle);
        routes.push({
          method: route.method,
          path: route.path,
          auth: route.auth,
          scope: route.scope,
          roomKinds: route.roomKinds,
          handlerId,
        });
      },
    },
    embeds: {
      create: (input) => host.createEmbed(input),
    },
    realtime: {
      registerChannel: (channel: PluginChannelDefinition) => {
        assertCanRegister();
        channels.push({
          name: channel.name,
          scope: channel.scope,
          roomKinds: channel.roomKinds,
          authorizeHandlerId: channel.authorize ? register(channel.authorize) : undefined,
        });
      },
      publish: (input) => host.publishChannel(input),
      kick: (input) => host.kickChannel(input),
      close: (input) => host.closeChannel(input),
    },
    commands: {
      register: (command: PluginCommand) => {
        const handlerId = register(command.handle);
        commands.push({ name: command.name, description: command.description, handlerId });
      },
    },
    users: {
      get: (ids) => host.lookupUsers(ids),
      search: (query) => host.searchUsers(query),
    },
    projects: {
      get: (projectId) => host.getProject(projectId),
      members: (projectId, page) => host.listProjectMembers(projectId, page),
    },
    rooms: {
      registerType: (roomType) => {
        assertCanRegister();
        roomTypes.push({ type: roomType.type });
      },
      get: (roomId) => host.getRoom(roomId),
      participants: (roomId, page) => host.listRoomParticipants(roomId, page),
    },
    messages: {
      send: (input) => host.sendMessage(input),
    },
  };
}

function defaultExport(loaded: unknown): unknown {
  if (typeof loaded === "object" && loaded !== null && "default" in loaded) {
    return loaded.default;
  }
  return loaded;
}
