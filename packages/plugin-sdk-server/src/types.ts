import { type AuthUser } from "@app/contracts";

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

export interface PluginAppCtx {
  readonly pluginId: string;
  readonly version: string;
  readonly log: PluginLogger;
  readonly routes: {
    register(route: PluginRoute): void;
  };
}

export interface PluginDefinition {
  start(app: PluginAppCtx): unknown;
  stop?(): unknown;
}

export interface RegisteredPluginRoute {
  pluginId: string;
  method: PluginHttpMethod;
  path: string;
  auth: PluginRouteAuth;
  handle: PluginRoute["handle"];
}
