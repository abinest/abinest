import { ErrorCode } from "@abinest/contracts";
import {
  type PluginHttpMethod,
  type PluginRoute,
  type PluginRouteAuth,
} from "@abinest/plugin-sdk-server";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";

const FORBIDDEN_PREFIX_SEGMENTS = new Set(["api", "v1", "ext"]);

export interface RegisteredPluginRoute {
  pluginId: string;
  method: PluginHttpMethod;
  path: string;
  auth: PluginRouteAuth;
  handle: PluginRoute["handle"];
}

export function assertPluginPath(path: string, pluginId: string): void {
  if (!pluginId) {
    throw new AppException(ErrorCode.VALIDATION_FAILED, { detail: "plugin id is required" });
  }
  if (!path.startsWith("/") || path === "/") {
    throw new AppException(ErrorCode.VALIDATION_FAILED, {
      detail: "path must be a non-root path starting with /",
    });
  }
  if (path.endsWith("/")) {
    throw new AppException(ErrorCode.VALIDATION_FAILED, {
      detail: "path must not have a trailing slash",
    });
  }
  if (path.includes("..")) {
    throw new AppException(ErrorCode.VALIDATION_FAILED, {
      detail: "path must not contain ..",
    });
  }
  if (path.includes(":")) {
    throw new AppException(ErrorCode.VALIDATION_FAILED, {
      detail: "path must not contain params",
    });
  }

  const segments = path.split("/").filter((segment) => segment.length > 0);
  const first = segments[0] ?? "";
  if (FORBIDDEN_PREFIX_SEGMENTS.has(first) || first === pluginId) {
    throw new AppException(ErrorCode.VALIDATION_FAILED, {
      detail: "path must not start with a reserved or plugin-id segment",
    });
  }
}

@Injectable()
export class PluginRouteRegistry {
  private readonly routes = new Map<string, RegisteredPluginRoute>();

  register(pluginId: string, route: PluginRoute): void {
    const method = route.method;
    const path = route.path;
    const auth = route.auth ?? "session";

    if (auth === "public" && method !== "GET") {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "public auth is only allowed on GET",
      });
    }

    assertPluginPath(path, pluginId);

    const key = routeKey(pluginId, method, path);
    if (this.routes.has(key)) {
      throw new AppException(ErrorCode.CONFLICT, {
        detail: `Duplicate plugin route ${method} ${path}`,
      });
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
