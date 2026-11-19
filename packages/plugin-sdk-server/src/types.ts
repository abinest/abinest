import { type AuthUser } from "@abinest/contracts";

export type PluginHttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type PluginRouteAuth = "session" | "public";

export interface PluginReqCtx {
  auth: { user: AuthUser | null };
  query: unknown;
  body: unknown;
}

export interface PluginRoute {
  method: PluginHttpMethod;
  path: string;
  auth?: PluginRouteAuth;
  handle: (req: PluginReqCtx) => unknown;
}

export interface PluginLogger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface PluginCommandCtx {
  name: string;
  args: string;
  roomId: string;
  messageId: string;
  userId: string;
}

export interface PluginCommand {
  name: string;
  /** Shown next to the command in the composer popover. */
  description?: string;
  handle: (cmd: PluginCommandCtx) => unknown;
}

export interface PluginDb {
  readonly url: string;
  readonly schema: string;
  readonly migrate: boolean;
}

export interface PluginAppCtx {
  readonly pluginId: string;
  readonly version: string;
  readonly root: string;
  readonly log: PluginLogger;
  readonly db: PluginDb;
  readonly routes: {
    register(route: PluginRoute): void;
  };
  readonly commands: {
    register(command: PluginCommand): void;
  };
  readonly messages: {
    send(input: { roomId: string; body: string }): unknown;
  };
}

export interface PluginDefinition {
  start(app: PluginAppCtx): unknown;
  stop?(): unknown;
}
