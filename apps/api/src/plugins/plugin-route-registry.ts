import { ErrorCode, roomKindSchema, type RoomKind } from "@abinest/contracts";
import { type PluginRoute, type PluginRouteScope } from "@abinest/plugin-sdk-server";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";

const FORBIDDEN_PREFIX_SEGMENTS = new Set(["api", "v1", "ext"]);

export interface RegisteredPluginRoute extends Required<Omit<PluginRoute, "scope" | "roomKinds">> {
  pluginId: string;
  scope?: PluginRouteScope;
  roomKinds?: readonly RoomKind[];
}

const ROUTE_SCOPES: readonly string[] = ["room", "embed"];

function assertRouteScope(route: PluginRoute, auth: string): void {
  const { scope, roomKinds } = route;
  if (scope === undefined) {
    if (roomKinds !== undefined) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "roomKinds requires a scope",
      });
    }
    return;
  }
  if (!ROUTE_SCOPES.includes(scope)) {
    throw new AppException(ErrorCode.VALIDATION_FAILED, {
      detail: `unknown route scope "${String(scope)}"`,
    });
  }
  if (auth !== "session") {
    throw new AppException(ErrorCode.VALIDATION_FAILED, {
      detail: "a scoped route requires session auth",
    });
  }
  if (roomKinds === undefined) {
    return;
  }
  const valid =
    Array.isArray(roomKinds) &&
    roomKinds.length > 0 &&
    new Set(roomKinds).size === roomKinds.length &&
    roomKinds.every((kind) => roomKindSchema.safeParse(kind).success);
  if (!valid) {
    throw new AppException(ErrorCode.VALIDATION_FAILED, {
      detail: "roomKinds must be a non-empty list of distinct room kinds",
    });
  }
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
    assertRouteScope(route, auth);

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
      scope: route.scope,
      roomKinds: route.roomKinds,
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
