import { type PluginRoute, type RegisteredPluginRoute } from "./types.js";

const FORBIDDEN_PREFIX_SEGMENTS = new Set(["api", "v1", "ext"]);

export class DuplicatePluginRouteError extends Error {
  constructor(method: string, path: string) {
    super(`Duplicate plugin route ${method} ${path}`);
    this.name = "DuplicatePluginRouteError";
  }
}

export class InvalidPluginRouteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidPluginRouteError";
  }
}

export function assertPluginPath(path: string, pluginId: string): void {
  if (!pluginId) {
    throw new InvalidPluginRouteError("plugin id is required");
  }
  if (!path.startsWith("/") || path === "/") {
    throw new InvalidPluginRouteError("path must be a non-root path starting with /");
  }
  if (path.endsWith("/")) {
    throw new InvalidPluginRouteError("path must not have a trailing slash");
  }
  if (path.includes("..")) {
    throw new InvalidPluginRouteError("path must not contain ..");
  }
  if (path.includes(":")) {
    throw new InvalidPluginRouteError("path must not contain params");
  }

  const segments = path.split("/").filter((segment) => segment.length > 0);
  const first = segments[0];
  if (first !== undefined && (FORBIDDEN_PREFIX_SEGMENTS.has(first) || first === pluginId)) {
    throw new InvalidPluginRouteError("path must not start with a reserved or plugin-id segment");
  }
}

export class PluginRouteRegistry {
  private readonly routes = new Map<string, RegisteredPluginRoute>();

  register(pluginId: string, route: PluginRoute): void {
    const method = route.method;
    const path = route.path;
    const auth = route.auth ?? "session";

    if (auth === "public" && method !== "GET") {
      throw new InvalidPluginRouteError("public auth is only allowed on GET");
    }

    assertPluginPath(path, pluginId);

    const key = routeKey(pluginId, method, path);
    if (this.routes.has(key)) {
      throw new DuplicatePluginRouteError(method, path);
    }

    this.routes.set(key, {
      pluginId,
      method,
      path,
      auth,
      handle: route.handle,
    });
  }

  lookup(pluginId: string, method: string, path: string): RegisteredPluginRoute | undefined {
    return this.routes.get(routeKey(pluginId, method.toUpperCase(), path));
  }

  removeAll(pluginId: string): void {
    for (const [key, route] of this.routes) {
      if (route.pluginId === pluginId) {
        this.routes.delete(key);
      }
    }
  }
}

function routeKey(pluginId: string, method: string, path: string): string {
  return `${pluginId}\0${method}\0${path}`;
}
